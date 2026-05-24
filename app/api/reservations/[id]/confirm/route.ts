import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/reservations/[id]/confirm — Confirm a pending reservation
 * 
 * BUSINESS LOGIC:
 * - Only "pending" reservations can be confirmed
 * - Must NOT be expired (expiresAt > now)
 * - On confirm: status → "confirmed"
 * - The `reserved` count stays the same because the stock is now
 *   permanently spoken for (it will be fulfilled/shipped)
 * 
 * ERROR RESPONSES:
 * - 404: Reservation not found
 * - 410 Gone: Reservation has expired (client should redirect to home)
 * - 409 Conflict: Reservation is not in "pending" status
 */

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Find the reservation
    const reservation = await prisma.reservation.findUnique({
      where: { id },
    });

    if (!reservation) {
      return NextResponse.json(
        { error: 'Reservation not found.' },
        { status: 404 }
      );
    }

    // Check status — only pending reservations can be confirmed
    if (reservation.status !== 'pending') {
      return NextResponse.json(
        { error: `Cannot confirm a reservation with status "${reservation.status}".` },
        { status: 409 }
      );
    }

    // Check expiry — if expired, return 410 Gone
    if (new Date() > reservation.expiresAt) {
      // Also release the reservation since it's expired
      await prisma.$transaction([
        prisma.reservation.update({
          where: { id },
          data: { status: 'released' },
        }),
        prisma.stock.update({
          where: {
            productId_warehouseId: {
              productId: reservation.productId,
              warehouseId: reservation.warehouseId,
            },
          },
          data: { reserved: { decrement: reservation.quantity } },
        }),
      ]);

      return NextResponse.json(
        { error: 'Reservation has expired. Stock has been released.' },
        { status: 410 }
      );
    }

    // Confirm the reservation
    const updated = await prisma.reservation.update({
      where: { id },
      data: { status: 'confirmed' },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('[Confirm] Error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
