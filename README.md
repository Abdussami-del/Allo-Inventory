# Allo Inventory — Real-Time Stock Reservation System

A high-concurrency inventory reservation system built with **Next.js 16**, **PostgreSQL**, **Prisma 6**, and **Redis**. Solves the classic race condition problem where two users attempt to reserve the last unit simultaneously.

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Row_Level_Locking-336791?style=flat-square)
![Redis](https://img.shields.io/badge/Redis-Idempotency-DC382D?style=flat-square)

---

## Table of Contents

1. [Setup Instructions](#1-setup-instructions)
2. [Concurrency Strategy](#2-concurrency-strategy)
3. [Expiry Mechanism](#3-expiry-mechanism)
4. [Idempotency (Bonus)](#4-idempotency-bonus)
5. [Architecture](#5-architecture)
6. [API Reference](#6-api-reference)
7. [Trade-offs & Future Improvements](#7-trade-offs--future-improvements)

---

## 1. Setup Instructions

### Prerequisites

- Node.js 20+
- PostgreSQL database (Supabase, Neon, or local)
- Redis instance (Upstash — optional, for idempotency)

### Environment Variables

Create a `.env` file in the project root:

```env
# Required
DATABASE_URL="postgresql://user:password@host:5432/allo_inventory?schema=public"

# Optional (idempotency layer is skipped if not set)
REDIS_URL="redis://default:password@host:6379"

# Optional (protects cron endpoint in production)
CRON_SECRET="your-secret-here"
```

### Installation

```bash
# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Push schema to database (creates tables)
npx prisma db push

# Seed the database with sample data
npx prisma db seed

# Start development server
npm run dev
```

The app will be available at `http://localhost:3000`.

---

## 2. Concurrency Strategy

### The Problem

In any inventory system, a **race condition** occurs when two users simultaneously attempt to reserve the last available unit:

```
User A reads: available = 1  →  reserves 1  →  success ✓
User B reads: available = 1  →  reserves 1  →  success ✓  ← OVERSOLD!
```

Without concurrency control, both users see `available = 1` because their reads happen before either write commits.

### The Solution: PostgreSQL Row-Level Locking

I utilized **PostgreSQL Row-Level Locking** (`SELECT ... FOR UPDATE`) inside a **Prisma interactive transaction**. This guarantees that if multiple users attempt to reserve the last unit simultaneously, the database forces the requests to execute **sequentially**.

```
User A ──► BEGIN TX ──► SELECT ... FOR UPDATE (locks row) ──► available=1 ──► UPDATE ──► COMMIT ──► 201
User B ──► BEGIN TX ──► SELECT ... FOR UPDATE (WAITS) ─────────────────────────────────────────────► reads updated row ──► available=0 ──► 409
```

**How it works step-by-step:**

1. Transaction A begins and executes `SELECT ... FOR UPDATE` — this **acquires an exclusive lock** on the stock row.
2. Transaction B begins and executes the same query — the database **blocks it** until A releases the lock.
3. Transaction A reads `available = 1`, increments `reserved`, creates the reservation, and **commits** — releasing the lock.
4. Transaction B **unblocks**, re-reads the row, sees `available = 0`, and returns **409 Conflict**.

### Implementation Details

```typescript
const reservation = await prisma.$transaction(
  async (tx) => {
    // 1. Lock the row — other transactions WAIT here
    const stockQuery = await tx.$queryRaw<{ onHand: number; reserved: number }[]>`
      SELECT "onHand", "reserved"
      FROM "Stock"
      WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}
      FOR UPDATE
    `;

    const available = stockQuery[0].onHand - stockQuery[0].reserved;

    // 2. Check availability AFTER acquiring lock
    if (available < quantity) throw new Error("INSUFFICIENT_STOCK");

    // 3. Atomically update and create
    await tx.stock.update({ ... });
    return await tx.reservation.create({ ... });
  },
  {
    maxWait: 15000,   // Wait up to 15s for a DB connection
    timeout: 20000,   // Allow up to 20s for the transaction
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  }
);
```

### Why Pessimistic Over Optimistic Locking?

| Approach | Best For | Trade-off |
|----------|----------|-----------|
| **Pessimistic** (`FOR UPDATE`) | High contention (flash sales, limited stock) | Blocks concurrent reads — higher latency under load |
| **Optimistic** (version field) | Low contention (general CRUD) | No blocking, but retries on conflict — wasted work under high contention |

For inventory systems with limited stock, pessimistic locking is more efficient because it avoids the **retry overhead** of optimistic conflicts. With optimistic locking, N concurrent requests all read, all try to write, and N-1 fail and must retry. With pessimistic, they queue up sequentially.

### Why `$queryRaw` Instead of Prisma's API?

Prisma (as of v6/v7) does **not natively support** `SELECT ... FOR UPDATE` in its high-level API (`findUnique`, `findMany`). Using `$queryRaw` with **tagged template literals** is the safe, parameterized approach — Prisma automatically escapes interpolated values to prevent SQL injection.

### Retry Logic for Deadlocks

The API includes automatic retry with **exponential backoff + jitter** for Prisma error `P2034` (deadlocks). This handles transient conflicts where two transactions lock rows in different orders.

---

## 3. Expiry Mechanism

### The Problem

When a user reserves stock but never completes checkout, that stock is "held hostage" — it appears unavailable to other users but will never be fulfilled.

### The Solution: Hybrid Lazy Cleanup + Cron

I opted for a **hybrid approach** that combines two strategies:

#### Strategy 1: Lazy Cleanup on Read

The `/api/products` endpoint dynamically computes available stock by considering only **non-expired, valid reservations**:

```typescript
// Count only NON-EXPIRED pending reservations
const validReserved = await prisma.reservation.aggregate({
  where: {
    status: 'pending',
    expiresAt: { gt: new Date() }, // Only non-expired
  },
  _sum: { quantity: true },
});
```

This ensures users **always see accurate stock numbers** — even if the cron job hasn't run yet.

#### Strategy 2: Vercel Cron Job (Every 5 Minutes)

A background cron job (`/api/cron/release-expired`) sweeps the database for expired pending reservations and permanently updates their statuses:

```typescript
// Find all expired pending reservations
const expired = await prisma.reservation.findMany({
  where: { status: 'pending', expiresAt: { lt: new Date() } },
});

// For each: update status + decrement Stock.reserved
for (const res of expired) {
  await prisma.$transaction([
    prisma.reservation.update({ data: { status: 'released' } }),
    prisma.stock.update({ data: { reserved: { decrement: res.quantity } } }),
  ]);
}
```

#### Why Both?

| Strategy | Pros | Cons |
|----------|------|------|
| Lazy read only | Always accurate for users | Database accumulates stale data |
| Cron only | Cleans up database | Up to 5-min window of inaccurate stock |
| **Hybrid** | **Accurate AND clean** | Slightly more complex |

The hybrid approach gives us **read-time accuracy** (lazy) plus **eventual consistency** in the database (cron).

---

## 4. Idempotency (Bonus)

### The Problem

Network retries, double-clicks, or flaky connections can cause the same reservation request to be sent multiple times, creating duplicate reservations.

### The Solution: Redis-Based Idempotency

The system checks for an **`Idempotency-Key` header** on `POST /api/reservations`:

1. **Client generates** a UUID and sends it as the `Idempotency-Key` header
2. **Server checks** Redis: `GET idempotency:{key}`
3. **If found** → return the cached response (short-circuit, no processing)
4. **If not found** → process the transaction, then `SET idempotency:{key} {response} EX 86400`

```typescript
// Check cache
const cached = await redis.get(`idempotency:${key}`);
if (cached) return JSON.parse(cached); // Short-circuit!

// Process normally...
const reservation = await prisma.$transaction(...);

// Cache for 24 hours
await redis.set(`idempotency:${key}`, JSON.stringify(reservation), 'EX', 86400);
```

### Graceful Degradation

If `REDIS_URL` is not configured, the idempotency layer is **silently skipped** — the app still works, just without duplicate protection. This follows the **fail-open** pattern: if Redis is down, we'd rather process a potential duplicate than reject a legitimate request.

---

## 5. Architecture

### System Diagram

```
┌─────────────────┐     ┌──────────────────┐     ┌──────────────┐
│   Next.js App   │────▶│   PostgreSQL DB   │     │    Redis     │
│  (App Router)   │     │  (Row-Level Lock) │     │ (Upstash)    │
│                 │     │                   │     │              │
│  ┌───────────┐  │     │  ┌─────────────┐  │     │  Idempotency │
│  │ Products  │  │────▶│  │   Product    │  │     │  Key Cache   │
│  │   Page    │  │     │  │   Stock      │  │     │  (24h TTL)   │
│  └───────────┘  │     │  │   Warehouse  │  │     └──────────────┘
│                 │     │  │  Reservation │  │
│  ┌───────────┐  │     │  └─────────────┘  │     ┌──────────────┐
│  │ Checkout  │  │     │                   │     │ Vercel Cron  │
│  │   Page    │  │     │  SELECT...FOR     │     │  (5 min)     │
│  └───────────┘  │     │    UPDATE         │────▶│  Expiry      │
│                 │     │  (Row Lock)       │     │  Cleanup     │
│  ┌───────────┐  │     └──────────────────┘     └──────────────┘
│  │Reservations│ │
│  │   Page    │  │
│  └───────────┘  │
└─────────────────┘
```

### Data Model

```
Product ──1:N──▶ Stock ◀──N:1── Warehouse
                   │
            available = onHand - reserved
                   │
              Reservation
         (pending → confirmed → released)
```

### File Structure

```
allo-inventory/
├── app/
│   ├── api/
│   │   ├── products/route.ts           # GET with lazy cleanup
│   │   ├── warehouses/route.ts         # GET list warehouses
│   │   ├── reservations/
│   │   │   ├── route.ts                # POST (create) + GET (list)
│   │   │   └── [id]/
│   │   │       ├── confirm/route.ts    # POST confirm
│   │   │       └── release/route.ts    # POST release
│   │   └── cron/
│   │       └── release-expired/route.ts # Cron endpoint
│   ├── checkout/[id]/page.tsx          # Checkout with countdown
│   ├── reservations/page.tsx           # Reservations dashboard
│   ├── page.tsx                        # Product dashboard
│   ├── layout.tsx                      # Root layout
│   └── globals.css
├── components/
│   ├── ui/                             # shadcn/ui components
│   ├── countdown-timer.tsx
│   ├── navigation.tsx
│   ├── product-card.tsx
│   ├── reservation-card.tsx
│   ├── reserve-dialog.tsx
│   └── stock-badge.tsx
├── lib/
│   ├── prisma.ts                       # Prisma singleton
│   ├── redis.ts                        # Redis client (graceful fallback)
│   ├── idempotency.ts                  # Idempotency helpers
│   └── utils.ts                        # shadcn cn() utility
├── prisma/
│   ├── schema.prisma                   # Database schema
│   └── seed.ts                         # Seed data
└── vercel.json                         # Cron configuration
```

---

## 6. API Reference

| Method | Endpoint | Description | Status Codes |
|--------|----------|-------------|-------------|
| `GET` | `/api/products` | List products with computed availability | 200 |
| `GET` | `/api/warehouses` | List all warehouses | 200 |
| `POST` | `/api/reservations` | Create a reservation (with locking) | 201, 400, 404, 409, 500 |
| `GET` | `/api/reservations` | List all reservations | 200 |
| `POST` | `/api/reservations/[id]/confirm` | Confirm a pending reservation | 200, 404, 409, 410 |
| `POST` | `/api/reservations/[id]/release` | Release/cancel a reservation | 200, 404, 409 |
| `GET` | `/api/cron/release-expired` | Clean up expired reservations | 200, 401 |

### Key Response Codes

- **201 Created** — Reservation successfully created
- **409 Conflict** — Not enough stock available (someone else reserved it)
- **410 Gone** — Reservation has expired

---

## 7. Trade-offs & Future Improvements

### Trade-offs Made

| Decision | Rationale |
|----------|-----------|
| `$queryRaw` for locking | Prisma's native API doesn't support `FOR UPDATE` yet. Tagged template literals ensure SQL injection safety. |
| Polling instead of WebSockets | Simpler to implement and debug. 5-second polling is sufficient for this use case. |
| Individual cron releases | Each expired reservation is released in its own transaction. One failure doesn't block others, but it's slower than a batch update. |
| Fail-open idempotency | If Redis is down, we process normally rather than rejecting requests. Availability over consistency for this layer. |

### Future Improvements

1. **Message Queue**: Replace synchronous `/confirm` with an event published to **AWS SQS** or **Kafka** for downstream fulfillment processing.
2. **WebSocket/SSE**: Replace polling with server-sent events for real-time stock updates without the overhead of repeated HTTP requests.
3. **Distributed Locking**: For multi-region deployments, use **Redlock** (Redis-based distributed lock) to coordinate across database replicas.
4. **Batch Cron Updates**: Use a single `UPDATE ... WHERE` statement instead of iterating through individual expired reservations.
5. **Audit Log**: Track all reservation state changes for compliance and debugging.
6. **Rate Limiting**: Add per-IP rate limiting on the reservation endpoint to prevent abuse.
7. **Optimistic UI Updates**: Use SWR/React Query with optimistic mutations for instant UI feedback.
