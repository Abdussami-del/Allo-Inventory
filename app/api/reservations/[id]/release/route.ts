import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/reservations/[id]/release — Release/cancel a reservation
 * 
 * BUSINESS LOGIC:
 * - Both "pending" and "confirmed" reservations can be released
 * - Wrapped in a transaction because TWO tables must update atomically:
 *   1. Reservation status → "released"
 *   2. Stock.reserved → decremented by reservation.quantity
 * 
 * WHY A TRANSACTION?
 * If we update the reservation status but crash before decrementing stock,
 * the reserved count would be permanently inflated (phantom reservation).
 * The transaction ensures both updates succeed or both fail.
 * 
 * INTERVIEW NOTE: This is a good example of using Prisma's batch
 * transaction ($transaction with an array) vs interactive transaction.
 * We don't need locking here because:
 * - The reservation ID is unique, so no contention on the reservation row
 * - The stock decrement is an atomic operation (not a read-then-write)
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

    // Only pending or confirmed can be released
    if (reservation.status === 'released') {
      return NextResponse.json(
        { error: 'Reservation is already released.' },
        { status: 409 }
      );
    }

    // Atomic batch transaction: update reservation + decrement stock
    const [updated] = await prisma.$transaction([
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

    return NextResponse.json(updated);
  } catch (error) {
    console.error('[Release] Error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
