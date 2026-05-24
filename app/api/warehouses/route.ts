import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/warehouses — List all warehouses
 *
 * Returns warehouse details including their associated stock records.
 * This endpoint is used by the frontend to display warehouse information
 * and supports the reserve dialog's warehouse picker.
 */

export async function GET() {
  try {
    const warehouses = await prisma.warehouse.findMany({
      include: {
        stocks: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json(warehouses);
  } catch (error) {
    console.error('[Warehouses] Error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
