import Redis from 'ioredis';

/**
 * Redis Client Singleton (for Idempotency Layer)
 * 
 * WHY: We use Redis to cache responses keyed by an `Idempotency-Key` header.
 * This prevents duplicate reservations caused by network retries or
 * double-clicks. If a client sends the same idempotency key twice,
 * we return the cached response instead of processing again.
 * 
 * GRACEFUL FALLBACK: If REDIS_URL is not configured, the client is null
 * and the idempotency layer is silently skipped. This lets the app run
 * locally without Redis for development/testing.
 */

let redis: Redis | null = null;

if (process.env.REDIS_URL) {
  redis = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  });

  redis.on('error', (err) => {
    console.error('[Redis] Connection error:', err.message);
  });

  redis.on('connect', () => {
    console.log('[Redis] Connected successfully');
  });
}

export { redis };
