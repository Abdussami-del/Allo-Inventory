import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/cron/release-expired — Cron job to clean up expired reservations
 * 
 * EXPIRY MECHANISM (Interview Talking Point):
 * 
 * This endpoint is triggered by Vercel Cron every 5 minutes.
 * It finds all "pending" reservations where `expiresAt < now()`
 * and atomically:
 *   1. Updates their status to "released"
 *   2. Decrements the `reserved` count on the corresponding Stock row
 * 
 * WHY NOT JUST LAZY READ?
 * - Lazy read (in /api/products) ensures USERS see correct numbers
 * - But the database still has stale `reserved` counts on Stock rows
 * - Over time, this divergence between Stock.reserved and actual valid
 *   reservations could cause confusion and data integrity issues
 * - The cron job provides "eventual consistency" — the database catches
 *   up to reality within a 5-minute window
 * 
 * SECURITY: In production, this should be protected with a
 * CRON_SECRET header to prevent unauthorized access.
 */

export async function GET(req: Request) {
  try {
    // Optional: Verify cron secret in production
    const authHeader = req.headers.get('authorization');
    if (
      process.env.CRON_SECRET &&
      authHeader !== `Bearer ${process.env.CRON_SECRET}`
    ) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Find all expired pending reservations
    const expiredReservations = await prisma.reservation.findMany({
      where: {
        status: 'pending',
        expiresAt: { lt: new Date() },
      },
    });

    if (expiredReservations.length === 0) {
      return NextResponse.json({
        message: 'No expired reservations found.',
        releasedCount: 0,
      });
    }

    // Process each expired reservation in its own transaction
    // Each one is independent — if one fails, others still process
    let releasedCount = 0;
    const errors: string[] = [];

    for (const res of expiredReservations) {
      try {
        await prisma.$transaction([
          prisma.reservation.update({
            where: { id: res.id },
            data: { status: 'released' },
          }),
          prisma.stock.update({
            where: {
              productId_warehouseId: {
                productId: res.productId,
                warehouseId: res.warehouseId,
              },
            },
            data: { reserved: { decrement: res.quantity } },
          }),
        ]);
        releasedCount++;
      } catch (error) {
        console.error(`[Cron] Failed to release reservation ${res.id}:`, error);
        errors.push(res.id);
      }
    }

    console.log(`[Cron] Released ${releasedCount}/${expiredReservations.length} expired reservations`);

    return NextResponse.json({
      message: `Released ${releasedCount} expired reservations.`,
      releasedCount,
      totalExpired: expiredReservations.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error('[Cron] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
