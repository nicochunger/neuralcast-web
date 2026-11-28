interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 128;
const valueCache = new Map<string, CacheEntry<unknown>>();
const inflightCache = new Map<string, Promise<unknown>>();

/**
 * Lightweight bounded in-memory TTL cache with in-flight request deduplication.
 * Errors are never cached; optional `shouldCache` lets callers skip caching degraded values.
 */
export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  shouldCache: (value: T) => boolean = () => true
): Promise<T> {
  const now = Date.now();
  const cached = valueCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const inflight = inflightCache.get(key);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const pending = loader()
    .then((result) => {
      if (shouldCache(result)) {
        if (valueCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = valueCache.keys().next().value;
          if (oldestKey !== undefined) {
            valueCache.delete(oldestKey);
          }
        }
        valueCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      }
      return result;
    })
    .finally(() => {
      inflightCache.delete(key);
    });

  inflightCache.set(key, pending);
  return pending;
}
