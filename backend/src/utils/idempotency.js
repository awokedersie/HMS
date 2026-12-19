/**
 * Lightweight in-memory idempotency guard for preventing rapid double submissions
 * (e.g., double-clicking Save/Register/Check-in or network retries).
 * Works alongside PostgreSQL row/advisory locks that guard cross-user concurrency.
 */
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const store = new Map();

function pruneExpired(now = Date.now()) {
  if (store.size < 200) return;
  for (const [k, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
}

function buildCompositeKey(scope, userId, key) {
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return null;
  return `${scope}:${userId ?? 'anon'}:${cleanKey}`;
}

function claimIdempotencyKey(scope, userId, key, ttlMs = DEFAULT_TTL_MS) {
  const composite = buildCompositeKey(scope, userId, key);
  if (!composite) return { conflict: false, compositeKey: null };

  const now = Date.now();
  pruneExpired(now);

  const existing = store.get(composite);
  if (existing && existing.expiresAt > now) {
    return {
      conflict: true,
      reason: existing.status,
      data: existing.data || null,
      compositeKey: composite
    };
  }

  store.set(composite, {
    status: 'in_progress',
    data: null,
    expiresAt: now + ttlMs
  });

  return { conflict: false, compositeKey: composite };
}

function completeIdempotencyKey(compositeKey, data = null, ttlMs = DEFAULT_TTL_MS) {
  if (!compositeKey) return;
  store.set(compositeKey, {
    status: 'completed',
    data,
    expiresAt: Date.now() + ttlMs
  });
}

function releaseIdempotencyKey(compositeKey) {
  if (!compositeKey) return;
  store.delete(compositeKey);
}

module.exports = {
  claimIdempotencyKey,
  completeIdempotencyKey,
  releaseIdempotencyKey
};
