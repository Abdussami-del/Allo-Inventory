/**
 * Concurrency Test Script
 * 
 * Fires N simultaneous reservation requests for a product with limited stock.
 * Verifies that exactly `available` requests succeed and the rest get 409.
 * 
 * Usage:
 *   npx tsx scripts/test-concurrency.ts
 * 
 * Prerequisites:
 *   - App running on localhost:3000
 *   - Database seeded with sample data
 * 
 * INTERVIEW NOTE: This is a practical demonstration of the race condition
 * fix. Without row-level locking, you'd see more than `available` successes.
 */

const BASE_URL = 'http://localhost:3000';
const CONCURRENT_REQUESTS = 10;

async function getFirstLowStockProduct(): Promise<{
  productId: string;
  warehouseId: string;
  available: number;
  productName: string;
  warehouseName: string;
} | null> {
  const res = await fetch(`${BASE_URL}/api/products`);
  const products = await res.json();

  for (const product of products) {
    for (const stock of product.stocks) {
      if (stock.available > 0 && stock.available <= 5) {
        return {
          productId: product.id,
          warehouseId: stock.warehouseId,
          available: stock.available,
          productName: product.name,
          warehouseName: stock.warehouseName,
        };
      }
    }
  }
  return null;
}

async function makeReservation(
  productId: string,
  warehouseId: string,
  quantity: number,
  index: number
): Promise<{ index: number; status: number; body: unknown }> {
  try {
    const res = await fetch(`${BASE_URL}/api/reservations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(), // Unique key per request
      },
      body: JSON.stringify({ productId, warehouseId, quantity }),
    });
    const body = await res.json();
    return { index, status: res.status, body };
  } catch (error) {
    return { index, status: 0, body: { error: String(error) } };
  }
}

async function main() {
  console.log('🧪 Concurrency Test — Allo Inventory');
  console.log('=====================================\n');

  // Step 1: Find a low-stock product
  console.log('📦 Finding a low-stock product...');
  const target = await getFirstLowStockProduct();

  if (!target) {
    console.error('❌ No low-stock products found. Run `npx prisma db seed` first.');
    process.exit(1);
  }

  console.log(`   Product: ${target.productName}`);
  console.log(`   Warehouse: ${target.warehouseName}`);
  console.log(`   Available: ${target.available} units`);
  console.log(`   Concurrent Requests: ${CONCURRENT_REQUESTS}`);
  console.log(`   Expected: ${target.available} succeed, ${CONCURRENT_REQUESTS - target.available} fail with 409\n`);

  // Step 2: Fire concurrent requests
  console.log('🚀 Firing concurrent requests...\n');

  const startTime = Date.now();
  const promises = Array.from({ length: CONCURRENT_REQUESTS }, (_, i) =>
    makeReservation(target.productId, target.warehouseId, 1, i)
  );

  const results = await Promise.all(promises);
  const elapsed = Date.now() - startTime;

  // Step 3: Analyze results
  const successes = results.filter((r) => r.status === 201);
  const conflicts = results.filter((r) => r.status === 409);
  const errors = results.filter((r) => r.status !== 201 && r.status !== 409);

  console.log('📊 Results:');
  console.log(`   ✅ Successes (201): ${successes.length}`);
  console.log(`   ❌ Conflicts (409): ${conflicts.length}`);
  if (errors.length > 0) {
    console.log(`   ⚠️  Other Errors:   ${errors.length}`);
    errors.forEach((e) => console.log(`      Request ${e.index}: ${e.status} — ${JSON.stringify(e.body)}`));
  }
  console.log(`   ⏱  Total Time: ${elapsed}ms\n`);

  // Step 4: Verify correctness
  const passed = successes.length === target.available;
  if (passed) {
    console.log(`✅ TEST PASSED — Exactly ${target.available} reservations created.`);
    console.log('   Row-level locking prevented overselling!');
  } else {
    console.log(`❌ TEST FAILED — Expected ${target.available} successes, got ${successes.length}.`);
    if (successes.length > target.available) {
      console.log('   ⚠️  OVERSOLD! The locking mechanism is not working correctly.');
    }
  }

  // Step 5: Cleanup — release all test reservations
  console.log('\n🧹 Cleaning up test reservations...');
  for (const s of successes) {
    const resBody = s.body as { id: string };
    await fetch(`${BASE_URL}/api/reservations/${resBody.id}/release`, {
      method: 'POST',
    });
  }
  console.log('   Done. Stock has been restored.\n');

  process.exit(passed ? 0 : 1);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
