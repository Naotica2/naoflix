export interface FilmStillsData {
  backdrop?: string;
  /** key = `${season}-${episode}`, contoh "1-3" */
  episodes: Record<string, string>;
  showId?: number;
  fetchedAt: number;
}

const TTL_MS = 12 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 10 * 60 * 1000;
const memoryCache = new Map<string, { data: FilmStillsData | null; expiresAt: number }>();
const inFlight = new Map<string, Promise<FilmStillsData | null>>();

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

export function normalizeFilmTitle(raw: string): string {
  return String(raw || '')
    .replace(/\s*S\d+\s*E\d+.*$/i, '')
    .replace(/\s*[-–]\s*Series\s*$/i, '')
    .replace(/\s*\(\d{4}\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cacheKey(title: string): string {
  return normalizeFilmTitle(title).toLowerCase();
}

async function fetchText(url: string, timeoutMs = 9000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCompare(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function resolveTmdbBackdrop(title: string, isTV: boolean): Promise<string | undefined> {
  try {
    const clean = normalizeFilmTitle(title);
    if (!clean) return undefined;
    const searchHtml = await fetchText(
      `https://www.themoviedb.org/search?query=${encodeURIComponent(clean)}`,
    );
    if (!searchHtml) return undefined;
    const wantKind = isTV ? 'tv' : 'movie';
    const hrefs: string[] = [];
    const re = /href="\/(movie|tv)\/(\d+)(?:-[^"]*)?"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(searchHtml))) {
      if (m[1] === wantKind) hrefs.push(`/${m[1]}/${m[2]}`);
    }
    const target = hrefs[0];
    if (!target) return undefined;
    const detailHtml = await fetchText(`https://www.themoviedb.org${target}`);
    if (!detailHtml) return undefined;
    const ogRegex = /<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/gi;
    const images: string[] = [];
    let og: RegExpExecArray | null;
    while ((og = ogRegex.exec(detailHtml))) {
      images.push(og[1]);
    }
    if (images.length === 0) {
      // fallback: cari URL backdrop w780 langsung di HTML
      const direct =
        detailHtml.match(/https?:\/\/[^"']+image[^"']*\/t\/p\/w(?:780|1280)\/[^"'\s]+/) ||
        detailHtml.match(/https?:\/\/media\.themoviedb\.org\/t\/p\/w(?:780|1280)\/[^"'\s]+/);
      return direct?.[0];
    }
    return images.find(u => /\/w(?:780|1280)\//.test(u)) || images[images.length - 1];
  } catch {
    return undefined;
  }
}

async function resolveTvMazeEpisodes(
  title: string,
): Promise<{ showId?: number; episodes: Record<string, string> }> {
  try {
    const clean = normalizeFilmTitle(title);
    if (!clean) return { episodes: {} };
    const jsonText = await fetchText(
      `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(clean)}`,
    );
    if (!jsonText) return { episodes: {} };
    const list = JSON.parse(jsonText) as any[];
    if (!Array.isArray(list) || list.length === 0) return { episodes: {} };
    const cleanKey = normalizeCompare(clean);
    const best = list.find(x => normalizeCompare(x?.show?.name || '') === cleanKey) || list[0];
    const showId = Number(best?.show?.id);
    if (!showId) return { episodes: {} };
    const epText = await fetchText(`https://api.tvmaze.com/shows/${showId}/episodes?specials=1`);
    if (!epText) return { showId, episodes: {} };
    const eps = JSON.parse(epText) as any[];
    const episodes: Record<string, string> = {};
    if (Array.isArray(eps)) {
      for (const ep of eps) {
        const season = Number(ep?.season);
        const number = Number(ep?.number);
        const img = ep?.image?.original || ep?.image?.medium;
        if (Number.isFinite(season) && Number.isFinite(number) && typeof img === 'string' && img) {
          episodes[`${season}-${number}`] = img;
        }
      }
    }
    return { showId, episodes };
  } catch {
    return { episodes: {} };
  }
}

export function loadFilmStills(title: string, isTV: boolean): Promise<FilmStillsData | null> {
  const key = `${cacheKey(title)}::${isTV ? 'tv' : 'movie'}`;
  if (!cacheKey(title)) return Promise.resolve(null);

  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.data);
  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = schedule(async () => {
    try {
      const [backdrop, tv] = await Promise.all([
        resolveTmdbBackdrop(title, isTV),
        isTV
          ? resolveTvMazeEpisodes(title)
          : Promise.resolve<{ showId?: number; episodes: Record<string, string> }>({
              episodes: {},
            }),
      ]);
      const data: FilmStillsData | null =
        backdrop || Object.keys(tv.episodes).length > 0
          ? {
              backdrop,
              episodes: tv.episodes,
              showId: tv.showId,
              fetchedAt: Date.now(),
            }
          : null;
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

export function getEpisodeFilmStill(
  data: FilmStillsData | null | undefined,
  season: number,
  episode: number,
): string | undefined {
  if (!data) return undefined;
  return data.episodes[`${season}-${episode}`] || data.episodes[`1-${episode}`];
}

export function parseFilmSeasonEpisode(
  episodeLabel?: string | null,
  link?: string | null,
): { season: number; episode: number } | null {
  const epMatch = String(episodeLabel || '').match(/S(\d+)\s*E(\d+)/i);
  if (epMatch) return { season: Number(epMatch[1]), episode: Number(epMatch[2]) };
  const linkMatch = String(link || '').match(/[?&]se=(\d+)&ep=(\d+)/i);
  if (linkMatch) return { season: Number(linkMatch[1]), episode: Number(linkMatch[2]) };
  return null;
}
