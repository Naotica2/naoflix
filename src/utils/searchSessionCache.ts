export interface CachedSearchEntry<T = any> {
  items: T[];
  createdAt: number;
}

export interface CachedGenreEntry<T = any> {
  items: T[];
  page: number;
  hasMore: boolean;
  createdAt: number;
}

const DEFAULT_MAX_ENTRIES = 36;
export const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
export const TRENDING_FILM_CACHE_TTL_MS = 10 * 60 * 1000;

class BoundedTtlCache<T extends { createdAt: number }> {
  private map = new Map<string, T>();

  constructor(private readonly maxEntries: number = DEFAULT_MAX_ENTRIES) {}

  get(key: string, ttlMs: number = SEARCH_CACHE_TTL_MS): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > ttlMs) {
      this.map.delete(key);
      return null;
    }
    // Refresh recency for LRU ordering
    this.map.delete(key);
    this.map.set(key, entry);
    return entry;
  }

  set(key: string, value: T): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
  }

  clear(): void {
    this.map.clear();
  }
}

export const browseSearchCache = new BoundedTtlCache<CachedSearchEntry>(DEFAULT_MAX_ENTRIES);
export const browseGenreCache = new BoundedTtlCache<CachedGenreEntry>(DEFAULT_MAX_ENTRIES);

let trendingFilmsSnapshot: CachedSearchEntry | null = null;

export function getCachedTrendingFilms(): any[] | null {
  if (!trendingFilmsSnapshot) return null;
  if (Date.now() - trendingFilmsSnapshot.createdAt > TRENDING_FILM_CACHE_TTL_MS) {
    trendingFilmsSnapshot = null;
    return null;
  }
  return trendingFilmsSnapshot.items;
}

export function setCachedTrendingFilms(items: any[]): void {
  trendingFilmsSnapshot = { items, createdAt: Date.now() };
}
