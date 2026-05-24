import { redis } from './redis';

/**
 * Idempotency Layer
 * 
 * WHY: Network retries, double-clicks, or flaky connections can cause
 * the same reservation request to be sent multiple times. Without
 * idempotency, each request creates a NEW reservation, potentially
 * overselling stock.
 * 
 * HOW IT WORKS:
 * 1. Client sends an `Idempotency-Key` header (e.g., a UUID)
 * 2. Before processing, we check Redis for this key
 * 3. If found → return the cached response (short-circuit)
 * 4. If not found → process normally, then cache the response with 24h TTL
 * 
 * INTERVIEW NOTE: This is a standard pattern used by Stripe, Square,
 * and other payment APIs. The key insight is that it's the CLIENT's
 * responsibility to generate and send the idempotency key.
 */

const IDEMPOTENCY_TTL = 86400; // 24 hours in seconds

/**
 * Check if a response is cached for this idempotency key.
 * Returns the cached response object, or null if not found.
 */
export async function checkIdempotency(key: string): Promise<object | null> {
  if (!redis) return null; // Redis not configured — skip

  try {
    const cached = await redis.get(`idempotency:${key}`);
    if (cached) {
      return JSON.parse(cached);
    }
    return null;
  } catch (error) {
    console.error('[Idempotency] Error checking cache:', error);
    return null; // Fail open — don't block the request
  }
}

/**
 * Cache a response for this idempotency key.
 * TTL: 24 hours (matching Stripe's convention).
 */
export async function cacheIdempotency(key: string, response: object): Promise<void> {
  if (!redis) return; // Redis not configured — skip

  try {
    await redis.set(
      `idempotency:${key}`,
      JSON.stringify(response),
      'EX',
      IDEMPOTENCY_TTL
    );
  } catch (error) {
    console.error('[Idempotency] Error caching response:', error);
    // Fail open — the response was already sent to the client
  }
}
