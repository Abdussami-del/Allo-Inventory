import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/products — List all products with computed availability
 * 
 * LAZY CLEANUP ON READ (Interview Talking Point):
 * 
 * When calculating available stock, we use a HYBRID approach:
 * 
 * 1. LAZY READ: This endpoint dynamically computes availability by
 *    considering only NON-EXPIRED reservations. Even if the cron job
 *    hasn't run yet, users see accurate stock numbers because we
 *    subtract only valid (non-expired) reserved quantities.
 * 
 * 2. CRON JOB: A separate `/api/cron/release-expired` endpoint runs
 *    every 5 minutes to permanently update expired reservations to
 *    "released" and decrement the `reserved` count.
 * 
 * WHY HYBRID?
 * - Lazy-read alone would never clean up the database (reserved counts
 *   would grow indefinitely as expired reservations pile up)
 * - Cron alone has a window of up to 5 minutes where stock appears
 *   lower than it actually is
 * - Together: users ALWAYS see accurate numbers (lazy) AND the database
 *   stays clean (cron)
 */

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      include: {
        stocks: {
          include: {
            warehouse: true,
          },
        },
      },
    });

    // For each product, compute availability per warehouse
    // accounting for expired pending reservations (lazy cleanup)
    const enriched = await Promise.all(
      products.map(async (product) => {
        const stocksWithAvailability = await Promise.all(
          product.stocks.map(async (stock) => {
            // Count reserved quantity from only VALID (non-expired, pending) reservations
            const validReserved = await prisma.reservation.aggregate({
              where: {
                productId: product.id,
                warehouseId: stock.warehouseId,
                status: 'pending',
                expiresAt: { gt: new Date() }, // Only non-expired
              },
              _sum: { quantity: true },
            });

            // Also count confirmed reservations (permanently reserved)
            const confirmedReserved = await prisma.reservation.aggregate({
              where: {
                productId: product.id,
                warehouseId: stock.warehouseId,
                status: 'confirmed',
              },
              _sum: { quantity: true },
            });

            const validReservedQty = validReserved._sum.quantity ?? 0;
            const confirmedReservedQty = confirmedReserved._sum.quantity ?? 0;
            const totalEffectiveReserved = validReservedQty + confirmedReservedQty;
            const available = stock.onHand - totalEffectiveReserved;

            return {
              warehouseId: stock.warehouseId,
              warehouseName: stock.warehouse.name,
              warehouseLocation: stock.warehouse.location,
              onHand: stock.onHand,
              reserved: stock.reserved,
              available: Math.max(0, available), // Never show negative
            };
          })
        );

        // Aggregate total across all warehouses
        const totalOnHand = stocksWithAvailability.reduce((sum, s) => sum + s.onHand, 0);
        const totalAvailable = stocksWithAvailability.reduce((sum, s) => sum + s.available, 0);

        return {
          id: product.id,
          name: product.name,
          description: product.description,
          imageUrl: product.imageUrl,
          price: product.price,
          totalOnHand,
          totalAvailable,
          stocks: stocksWithAvailability,
        };
      })
    );

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('[Products] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
