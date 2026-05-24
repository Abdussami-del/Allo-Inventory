import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { addMinutes } from 'date-fns';
import { checkIdempotency, cacheIdempotency } from '@/lib/idempotency';

/**
 * POST /api/reservations — Create a new stock reservation
 * 
 * CONCURRENCY STRATEGY (Interview Talking Points):
 * 
 * Problem: If two users try to reserve the last unit simultaneously,
 * both could read "available = 1" and both succeed → OVERSOLD.
 * 
 * Solution: PostgreSQL Row-Level Locking (`SELECT ... FOR UPDATE`)
 * inside a Prisma interactive transaction.
 * 
 * How it works:
 * 1. Transaction A starts, executes SELECT ... FOR UPDATE → LOCKS the row
 * 2. Transaction B starts, executes SELECT ... FOR UPDATE → BLOCKS (waits)
 * 3. Transaction A reads available=1, reserves it, COMMITs → releases lock
 * 4. Transaction B unblocks, reads the UPDATED row → available=0 → 409 Conflict
 * 
 * Why not optimistic locking?
 * - Optimistic locking (version fields) works well for LOW contention
 * - For inventory/flash sales with HIGH contention, pessimistic locking
 *   is more efficient because it avoids the retry overhead of optimistic
 *   conflicts. With optimistic, N concurrent requests all read, all try
 *   to write, N-1 fail and must retry. With pessimistic, they queue up
 *   and each one succeeds or fails definitively.
 * 
 * Why $queryRaw instead of Prisma's API?
 * - Prisma (as of v7.x) does not natively support `FOR UPDATE` in
 *   findUnique/findMany. $queryRaw with tagged template literals is the
 *   SQL-injection-safe way to execute raw SQL with parameters.
 */

// --- Request Validation ---
const reserveSchema = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  quantity: z.number().int().positive('Quantity must be a positive integer'),
});

// --- Retry Logic for Deadlocks ---
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 100;

async function withRetry<T>(fn: () => Promise<T>, retries = MAX_RETRIES): Promise<T> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      const isPrismaError = error instanceof Prisma.PrismaClientKnownRequestError;
      const isDeadlock = isPrismaError && error.code === 'P2034';

      if (isDeadlock && attempt < retries) {
        // Exponential backoff with jitter to prevent thundering herd
        const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 100;
        console.warn(`[Reservation] Deadlock detected, retry ${attempt + 1}/${retries} after ${Math.round(delay)}ms`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw new Error('Unreachable');
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { productId, warehouseId, quantity } = reserveSchema.parse(body);

    // --- Idempotency Check ---
    const idempotencyKey = req.headers.get('Idempotency-Key');
    if (idempotencyKey) {
      const cached = await checkIdempotency(idempotencyKey);
      if (cached) {
        return NextResponse.json(cached, { status: 201 });
      }
    }

    // --- Core Transaction with Row-Level Locking ---
    const reservation = await withRetry(() =>
      prisma.$transaction(
        async (tx) => {
          // Step 1: Lock the specific stock row
          // FOR UPDATE prevents any other transaction from reading/modifying
          // this row until we COMMIT or ROLLBACK.
          const stockQuery = await tx.$queryRaw<
            { onHand: number; reserved: number }[]
          >`
            SELECT "onHand", "reserved"
            FROM "Stock"
            WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}
            FOR UPDATE
          `;

          if (!stockQuery.length) {
            throw new Error('STOCK_NOT_FOUND');
          }

          const stock = stockQuery[0];
          const available = stock.onHand - stock.reserved;

          // Step 2: Validate availability
          if (available < quantity) {
            throw new Error('INSUFFICIENT_STOCK');
          }

          // Step 3: Increment reserved count (atomic update via Prisma)
          await tx.stock.update({
            where: {
              productId_warehouseId: { productId, warehouseId },
            },
            data: { reserved: { increment: quantity } },
          });

          // Step 4: Create the pending reservation
          return await tx.reservation.create({
            data: {
              productId,
              warehouseId,
              quantity,
              status: 'pending',
              expiresAt: addMinutes(new Date(), 10), // 10-minute hold
            },
          });
        },
        {
          maxWait: 15000, // Wait up to 15s to acquire a connection from the pool (essential for high concurrency under connection limits)
          timeout: 20000, // Allow up to 20s for the transaction to complete
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        }
      )
    );

    // --- Cache for Idempotency ---
    if (idempotencyKey) {
      await cacheIdempotency(idempotencyKey, reservation);
    }

    return NextResponse.json(reservation, { status: 201 });
  } catch (error: unknown) {
    // --- Error Handling ---
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.issues },
        { status: 400 }
      );
    }

    if (error instanceof Error) {
      if (error.message === 'STOCK_NOT_FOUND') {
        return NextResponse.json(
          { error: 'Stock record not found for this product-warehouse combination.' },
          { status: 404 }
        );
      }

      if (error.message === 'INSUFFICIENT_STOCK') {
        return NextResponse.json(
          { error: 'Not enough stock available.' },
          { status: 409 }
        );
      }
    }

    console.error('[Reservation] Unexpected error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/reservations — List all reservations
 * 
 * Returns reservations sorted by creation date (newest first).
 * Includes product and warehouse names for display.
 */
export async function GET() {
  try {
    const reservations = await prisma.reservation.findMany({
      orderBy: { createdAt: 'desc' },
    });

    // Enrich with product/warehouse names
    const enriched = await Promise.all(
      reservations.map(async (res) => {
        const [product, warehouse] = await Promise.all([
          prisma.product.findUnique({ where: { id: res.productId }, select: { name: true } }),
          prisma.warehouse.findUnique({ where: { id: res.warehouseId }, select: { name: true } }),
        ]);
        return {
          ...res,
          productName: product?.name ?? 'Unknown',
          warehouseName: warehouse?.name ?? 'Unknown',
        };
      })
    );

    return NextResponse.json(enriched);
  } catch (error) {
    console.error('[Reservations] List error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
