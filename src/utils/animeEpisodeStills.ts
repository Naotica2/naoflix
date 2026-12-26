import { DatabaseManager } from './DatabaseManager';

export interface AnimeStillsData {
  anilistId: number;
  fanart?: string;
  banner?: string;
  poster?: string;
  /** key = nomor episode (1,2,3,...) */
  episodes: Record<number, string>;
  fetchedAt: number;
}

const TTL_MS = 12 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 10 * 60 * 1000;

const memoryCache = new Map<string, { data: AnimeStillsData | null; expiresAt: number }>();
const inFlight = new Map<string, Promise<AnimeStillsData | null>>();

const MAX_PARALLEL = 2;
let active = 0;
const queue: Array<() => void> = [];

function schedule<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      active += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          active = Math.max(0, active - 1);
          const next = queue.shift();
          if (next) next();
        });
    };
    if (active < MAX_PARALLEL) run();
    else queue.push(run);
  });
}

export function normalizeAnimeTitle(raw: string): string {
  return String(raw || '')
    .replace(/Subtitle Indonesia|Sub Indo/gi, '')
    .replace(/\s*[-:]?\s*Episode\s*\d+.*/gi, '')
    .replace(/\s*\(\d{4}\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cacheKey(title: string): string {
  return normalizeAnimeTitle(title).toLowerCase();
}

function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function resolveAniListId(title: string): Promise<number | null> {
  const clean = normalizeAnimeTitle(title);
  if (!clean) return null;
  const dbKey = `anizip_anilist_id_${clean.toLowerCase()}` as any;
  try {
    const stored = DatabaseManager.getSync(dbKey);
    if (stored && Number(stored) > 0) return Number(stored);
  } catch {}

  try {
    const res = await fetchWithTimeout('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `query ($search: String) {
          Page(perPage: 5) {
            media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
              id
            }
          }
        }`,
        variables: { search: clean },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const media = json?.data?.Page?.media;
    const id = Array.isArray(media) && media[0]?.id ? Number(media[0].id) : null;
    if (id) {
      DatabaseManager.setSilent(dbKey, String(id)).catch(() => {});
    }
    return id;
  } catch {
    return null;
  }
}

async function fetchAniZipData(anilistId: number): Promise<AnimeStillsData | null> {
  try {
    const res = await fetchWithTimeout(
      `https://api.ani.zip/mappings?anilist_id=${anilistId}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'NaoFlix/2.2.2 (Android)',
        },
      },
      9000,
    );
    if (!res.ok) return null;
    const json = await res.json();

    const images: any[] = Array.isArray(json?.images) ? json.images : [];
    const pickImage = (type: string) =>
      images.find(img => String(img?.coverType || '').toLowerCase() === type.toLowerCase())?.url as
        string | undefined;

    const episodesRaw = json?.episodes;
    const episodes: Record<number, string> = {};
    if (episodesRaw && typeof episodesRaw === 'object') {
      for (const key of Object.keys(episodesRaw)) {
        const ep = episodesRaw[key];
        if (!ep) continue;
        const num = Number(ep.episode ?? key);
        const img = ep.image || ep.thumbnail;
        if (Number.isFinite(num) && num > 0 && typeof img === 'string' && img) {
          if (!episodes[num]) episodes[num] = img;
        }
      }
    }

    return {
      anilistId,
      fanart: pickImage('Fanart') || pickImage('Banner'),
      banner: pickImage('Banner'),
      poster: pickImage('Poster'),
      episodes,
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

/** Ambil data still episode (async, ada cache + queue biar tidak membanjiri API). */
export function loadAnimeStills(title: string): Promise<AnimeStillsData | null> {
  const key = cacheKey(title);
  if (!key) return Promise.resolve(null);

  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.data);
  }
  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = schedule(async () => {
    try {
      const id = await resolveAniListId(title);
      if (!id) {
        memoryCache.set(key, { data: null, expiresAt: Date.now() + NEGATIVE_TTL_MS });
        return null;
      }
      const data = await fetchAniZipData(id);
      memoryCache.set(key, {
        data,
        expiresAt: Date.now() + (data ? TTL_MS : NEGATIVE_TTL_MS),
      });
      return data;
    } catch {
      memoryCache.set(key, { data: null, expiresAt: Date.now() + NEGATIVE_TTL_MS });
      return null;
    } finally {
      inFlight.delete(key);
    }
  });

  inFlight.set(key, promise);
  return promise;
}

export function getCachedAnimeStills(title: string): AnimeStillsData | null {
  const key = cacheKey(title);
  if (!key) return null;
  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  return null;
}

export function getEpisodeNumberFromLabel(text?: string | null): number {
  if (!text) return 0;
  const m = String(text).match(/(?:episode|eps?\.?|ep)\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (m) return Number(m[1]);
  const plain = String(text).match(/\b([0-9]+)\b/);
  return plain ? Number(plain[1]) : 0;
}

export function getEpisodeStillUrl(title: string, episodeNumber: number): string | undefined {
  if (!title || !episodeNumber) return undefined;
  const data = getCachedAnimeStills(title);
  return data?.episodes?.[episodeNumber];
}

export function getAnimeFanartUrl(title: string): string | undefined {
  const data = getCachedAnimeStills(title);
  return data?.fanart || data?.banner;
}
