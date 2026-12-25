/**
 * Request cache, in-flight dedupe, dan antrean per sumber untuk scraper NaoFlix.
 *
 * Tujuan:
 *  - Mengurangi request ganda saat beberapa layar meminta data yang sama.
 *  - Cache TTL pendek agar data tetap segar tapi sumber tidak dibebani.
 *  - Dedupe in-flight: panggilan bersamaan dengan key sama = 1 request.
 *  - Antrean per kategori sumber (anime/film/comics/novel) + batas konkurensi
 *    supaya tidak burst request yang bisa memicu rate-limit/blokir.
 *
 * Catatan: hanya untuk data read-only (list, pencarian, detail).
 * Jangan pakai untuk stream URL / media yang bisa kedaluwarsa.
 */

type CacheEntry = { data: unknown; expiresAt: number };

const MAX_ENTRIES = 250;
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

const GROUP_LIMITS: Record<string, number> = {
  anime: 2,
  comics: 2,
  film: 2,
  novel: 1,
};
const DEFAULT_GROUP_LIMIT = 2;
const groupActive = new Map<string, number>();
const groupQueue = new Map<string, Array<() => void>>();

function pruneIfNeeded() {
  if (cache.size <= MAX_ENTRIES) return;
  const oldestKey = cache.keys().next().value;
  if (oldestKey !== undefined) cache.delete(oldestKey);
}

function groupOf(key: string): string {
  return key.split(':')[0] || 'default';
}

function pumpGroup(group: string) {
  const active = groupActive.get(group) || 0;
  const limit = GROUP_LIMITS[group] ?? DEFAULT_GROUP_LIMIT;
  if (active >= limit) return;
  const queue = groupQueue.get(group);
  if (!queue || queue.length === 0) return;
  const run = queue.shift()!;
  groupActive.set(group, active + 1);
  run();
}

function scheduleGroup<T>(key: string, task: () => Promise<T>): Promise<T> {
  const group = groupOf(key);
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      Promise.resolve()
        .then(task)
        .then(resolve, reject)
        .finally(() => {
          const active = Math.max(0, (groupActive.get(group) || 1) - 1);
          groupActive.set(group, active);
          pumpGroup(group);
        });
    };
    const queue = groupQueue.get(group) || [];
    queue.push(run);
    groupQueue.set(group, queue);
    pumpGroup(group);
  });
}

/**
 * Ambil data dari cache (bila valid) atau jalankan loader dengan antrean per sumber.
 * `loader` sengaja tidak menerima AbortSignal agar promise bersama tetap selesai
 * dan bisa dipakai pemanggil lain; komponen tetap boleh mengabaikan hasilnya.
 */
export function cachedRequest<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) {
    // refresh urutan LRU sederhana
    cache.delete(key);
    cache.set(key, hit);
    return Promise.resolve(hit.data as T);
  }
  if (hit) cache.delete(key);

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = scheduleGroup(key, loader)
    .then(data => {
      cache.set(key, { data, expiresAt: Date.now() + ttlMs });
      pruneIfNeeded();
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise as Promise<unknown>);
  return promise;
}

export function getCachedRequest<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.data as T;
}

export function setCachedRequest<T>(key: string, data: T, ttlMs: number): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
  pruneIfNeeded();
}

export function invalidateRequestCache(prefix?: string): void {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

/** Untuk pengujian / debug saja. */
export function requestCacheStats() {
  return {
    entries: cache.size,
    inflight: inflight.size,
    active: Object.fromEntries(groupActive),
    queued: Object.fromEntries(Array.from(groupQueue.entries()).map(([k, q]) => [k, q.length])),
  };
}
