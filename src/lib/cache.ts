interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  updatedAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export async function getCachedOrFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cached: boolean; stale: boolean; updatedAt: number }> {
  const now = Date.now();
  const existing = store.get(key) as CacheEntry<T> | undefined;

  if (existing && existing.expiresAt > now) {
    return {
      data: existing.data,
      cached: true,
      stale: false,
      updatedAt: existing.updatedAt,
    };
  }

  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) {
    try {
      const data = await running;
      const entry = store.get(key) as CacheEntry<T> | undefined;
      return {
        data,
        cached: false,
        stale: false,
        updatedAt: entry?.updatedAt ?? Date.now(),
      };
    } catch (err) {
      if (existing) {
        return {
          data: existing.data,
          cached: true,
          stale: true,
          updatedAt: existing.updatedAt,
        };
      }
      throw err;
    }
  }

  const promise = fetcher()
    .then((data) => {
      const ts = Date.now();
      store.set(key, {
        data,
        expiresAt: ts + ttlMs,
        updatedAt: ts,
      });
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);

  try {
    const data = await promise;
    const entry = store.get(key) as CacheEntry<T> | undefined;
    return {
      data,
      cached: false,
      stale: false,
      updatedAt: entry?.updatedAt ?? Date.now(),
    };
  } catch (err) {
    if (existing) {
      return {
        data: existing.data,
        cached: true,
        stale: true,
        updatedAt: existing.updatedAt,
      };
    }
    throw err;
  }
}
