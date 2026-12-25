/**
 * LK21 Scraper for NaoFlix.
 * Base URLs can be overridden via Remote Config when LK21 changes domains.
 */

import { parse as parseHTML } from 'node-html-parser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRemoteConfig } from '../remoteConfig';
import { setWebViewOpen } from '../CFBypass';
import {
  extractConciseTitle,
  getAnimeSearchAliases,
  normalizeCompareKey,
  normalizeSearchText,
} from '../animeSearchAliases';

export const __ALIAS = 'lk21';

// Default URLs, overridden by Github Remote Config when available
let BASE = 'https://tv14.lk21official.cc';
let DRAMAMU = 'https://tv1.nontondrama.vip';
let SEARCH_API = 'https://gudangvape.com';
const COVER_PREFIX = 'https://poster.assetsy.de/wp-content/uploads/';

const BASE_FALLBACKS = [
  'https://tv14.lk21official.cc',
  'https://tv13.lk21official.cc',
  'https://lk21.de',
];
const DRAMAMU_FALLBACKS = ['https://tv1.nontondrama.vip', 'https://dramamu.lk21.de'];

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

function normalizeSearchApiUrl(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/search\.php\/?$/i, '')
    .replace(/\/+$/, '');
}

function extractOrigin(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

function isLegacyBrokenBase(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    /^https?:\/\/tv([1-9]|1[0-3])\.lk21official\.cc\/?$/.test(lower) ||
    lower.includes('lk21official.info')
  );
}

function isLegacyBrokenDramamu(url: string): boolean {
  return url.toLowerCase().includes('tv7.nontondrama.my');
}

function rewriteKnownRedirectUrl(rawUrl: string): string {
  if (isLegacyBrokenDramamu(rawUrl)) {
    return rawUrl.replace(/https?:\/\/tv7\.nontondrama\.my/i, DRAMAMU);
  }
  if (isLegacyBrokenBase(rawUrl)) {
    return rawUrl.replace(/https?:\/\/[^/]+/i, BASE);
  }
  return rawUrl;
}

async function fetchRemoteConfig() {
  const config = getRemoteConfig();
  if (config.lk21_base_url) {
    const cleanBase = normalizeBaseUrl(config.lk21_base_url);
    if (cleanBase && !isLegacyBrokenBase(cleanBase)) {
      BASE = cleanBase;
    }
  }
  if (config.lk21_dramamu_url) {
    const cleanDramamu = normalizeBaseUrl(config.lk21_dramamu_url);
    if (cleanDramamu && !isLegacyBrokenDramamu(cleanDramamu)) {
      DRAMAMU = cleanDramamu;
    }
  }
  if (config.lk21_search_api) {
    const cleanSearch = normalizeSearchApiUrl(config.lk21_search_api);
    if (cleanSearch) {
      SEARCH_API = cleanSearch;
    }
  }
}

const UA =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36';

function getHeaders(referer?: string) {
  return {
    'User-Agent': UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
    Referer: referer || `${BASE}/`,
  };
}

import { FilmSearchItem, FilmSeason, FilmStream, FilmCaption } from '../../types/film';

const SEASON_CACHE_PREFIX = 'lk21_seasons_v2_';
const SEASON_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const sessionSeasonCache = new Map<string, FilmSeason[]>();

export async function clearSeasonCache(subjectId?: string): Promise<void> {
  if (subjectId) {
    for (const key of sessionSeasonCache.keys()) {
      if (key.includes(subjectId)) sessionSeasonCache.delete(key);
    }
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const matching = allKeys.filter(
        k => k.startsWith(SEASON_CACHE_PREFIX) && k.includes(subjectId),
      );
      if (matching.length) await AsyncStorage.multiRemove(matching);
    } catch {}
  } else {
    sessionSeasonCache.clear();
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const matching = allKeys.filter(k => k.startsWith(SEASON_CACHE_PREFIX));
      if (matching.length) await AsyncStorage.multiRemove(matching);
    } catch {}
  }
}

async function fetchTextWithMeta(
  url: string,
  signal?: AbortSignal,
  referer?: string,
): Promise<{ text: string; finalUrl: string }> {
  const origin = extractOrigin(url);
  const res = await fetch(url, {
    headers: getHeaders(referer || (origin ? `${origin}/` : undefined)),
    signal,
  });
  if (res.status === 403 || res.status === 503) {
    setWebViewOpen.openWebViewCF(true, url);
    throw new Error('Silahkan selesaikan captcha');
  }
  const text = await res.text();
  // Cloudflare sometimes returns 200 with a challenge page
  if (text.includes('Just a moment') && text.includes('challenge-platform')) {
    setWebViewOpen.openWebViewCF(true, url);
    throw new Error('Silahkan selesaikan captcha');
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return { text, finalUrl: res.url || url };
}

async function fetchText(url: string, signal?: AbortSignal): Promise<string> {
  const { text } = await fetchTextWithMeta(url, signal);
  return text;
}

async function fetchSiteText(
  path: string,
  kind: 'base' | 'dramamu',
  signal?: AbortSignal,
): Promise<{ text: string; finalUrl: string }> {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const initialCandidates =
    kind === 'base' ? [BASE, ...BASE_FALLBACKS] : [DRAMAMU, ...DRAMAMU_FALLBACKS];
  const candidates = Array.from(new Set(initialCandidates.map(normalizeBaseUrl).filter(Boolean)));

  let lastError: any;
  for (const candidate of candidates) {
    try {
      const targetUrl = `${candidate}${cleanPath}`;
      const result = await fetchTextWithMeta(targetUrl, signal, `${candidate}/`);
      const finalOrigin = extractOrigin(result.finalUrl);
      if (finalOrigin) {
        if (kind === 'base' && !finalOrigin.includes('nontondrama')) {
          BASE = finalOrigin;
        } else if (kind === 'dramamu' && finalOrigin.includes('nontondrama')) {
          DRAMAMU = finalOrigin;
        }
      }
      return result;
    } catch (err: any) {
      if (err?.name === 'AbortError' || String(err?.message).includes('captcha')) {
        throw err;
      }
      lastError = err;
    }
  }
  throw lastError || new Error(`Failed to fetch ${cleanPath}`);
}

function extractSlugFromHref(href: string): string {
  const trimmed = href.trim();
  if (!trimmed) return '';
  const nontondramaMatch = trimmed.match(/nontondrama\?page=([^&#]+)/i);
  if (nontondramaMatch?.[1]) {
    return decodeURIComponent(nontondramaMatch[1]).replace(/^\/+|\/+$/g, '');
  }
  return trimmed.replace(/^https?:\/\/[^/]+/i, '').replace(/^\/+|\/+$/g, '');
}

function extractSynopsis(root: any): string {
  return (
    root.querySelector('.synopsis')?.text?.trim() ||
    root.querySelector('blockquote')?.text?.trim() ||
    root.querySelector('.content-post p')?.text?.trim() ||
    root.querySelector('[itemprop="description"]')?.text?.trim() ||
    root.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ||
    ''
  );
}

function parseArticle(el: any): FilmSearchItem {
  const aEl = el.querySelector('a[itemprop="url"], a');
  const imgEl = el.querySelector('img');
  const sourceEl = el.querySelector('picture source[type="image/jpeg"], picture source');
  const rawPoster =
    imgEl?.getAttribute('src') ||
    imgEl?.getAttribute('data-src') ||
    sourceEl?.getAttribute('srcset')?.split(',')[0]?.trim().split(' ')[0] ||
    '';
  const poster = rawPoster.startsWith('http')
    ? rawPoster
    : rawPoster
      ? COVER_PREFIX + rawPoster.replace(/^\/+/, '')
      : '';

  const href = aEl?.getAttribute('href') || '';
  const slug = extractSlugFromHref(href);
  const episodeText = el.querySelector('.episode strong')?.text?.trim() || '';
  const seasonText = (el.querySelector('.duration:not([itemprop])')?.text?.trim() || '').replace(
    'S.',
    '',
  );
  const isNontondramaHref = href.toLowerCase().includes('nontondrama');

  return {
    id: slug,
    title: el.querySelector('.poster-title')?.text?.trim() || '',
    poster: poster,
    type: episodeText || seasonText || isNontondramaHref ? 'TV' : 'Movie',
    quality: el.querySelector('.quality, .label')?.text?.trim() || '',
    rating:
      el.querySelector('.poster .rating [itemprop="ratingValue"]')?.text?.trim() ||
      (el.querySelector('.poster .rating')?.text?.match(/\d+(\.\d+)?/) || [''])[0] ||
      '',
    year: el.querySelector('.year')?.text?.trim() || '',
    genres: (el.querySelector('meta[itemprop="genre"]')?.getAttribute('content') || '')
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean),
    source: 'lk21',
  };
}

function normaliseSearchPoster(raw: string | undefined): string {
  if (!raw) return '';
  if (raw.startsWith('http')) return raw;
  return COVER_PREFIX + raw;
}

const FILM_SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_FILM_SEARCH_CACHE = 24;
const filmSearchCache = new Map<
  string,
  { value: { items: FilmSearchItem[]; totalCount: number; hasMore: boolean }; createdAt: number }
>();

const LK21_LOW_PRIORITY_RE =
  /\b(live on stage|behind the scenes|making of|the phenomenon|recap)\b/i;

function parseLk21TitleParts(rawTitle: string): { mainTitle: string; parenAliases: string[] } {
  const withoutTrailingMeta = rawTitle
    .replace(/\s*-\s*Series\s*$/i, '')
    .replace(/\s*\(\d{4}\)\s*$/g, '')
    .trim();

  const parenAliases: string[] = [];
  const matches = withoutTrailingMeta.match(/\(([^)]+)\)/g) || [];
  for (const m of matches) {
    const inner = m.slice(1, -1).trim();
    if (!inner || /^\d{4}$/.test(inner)) continue;
    parenAliases.push(inner);
  }

  const mainTitle = withoutTrailingMeta
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { mainTitle, parenAliases };
}

function scoreLk21Title(rawTitle: string, referenceQueries: string[]): number {
  const { mainTitle, parenAliases } = parseLk21TitleParts(rawTitle);
  const mainKey = normalizeCompareKey(mainTitle);
  const mainCompact = mainKey.replace(/\s+/g, '');
  const mainWords = mainKey ? mainKey.split(' ') : [];
  const fullKey = normalizeCompareKey([mainTitle, ...parenAliases].join(' '));
  const fullWordsSet = new Set(fullKey ? fullKey.split(' ') : []);

  let best = 0;
  for (const ref of referenceQueries) {
    const refKey = normalizeCompareKey(ref);
    if (!refKey) continue;
    const refCompact = refKey.replace(/\s+/g, '');
    const refWords = refKey.split(' ').filter(Boolean);

    if (mainKey === refKey || (refCompact.length >= 4 && mainCompact === refCompact)) {
      best = Math.max(best, 120);
      continue;
    }

    let matchedParen = false;
    for (const alias of parenAliases) {
      const aKey = normalizeCompareKey(alias);
      if (!aKey) continue;
      if (aKey === refKey) {
        best = Math.max(best, 105);
        matchedParen = true;
      } else if (aKey.startsWith(`${refKey} `)) {
        best = Math.max(best, 65);
        matchedParen = true;
      }
    }
    if (matchedParen && best >= 105) continue;

    if (mainKey.startsWith(`${refKey} `)) {
      const extraPenalty = Math.min(18, Math.max(0, mainWords.length - refWords.length) * 3);
      best = Math.max(best, 82 - extraPenalty);
      continue;
    }

    if (mainKey.includes(refKey)) {
      const extraPenalty = Math.min(18, Math.max(0, mainWords.length - refWords.length) * 3);
      best = Math.max(best, 52 - extraPenalty);
      continue;
    }

    if (refWords.length > 0 && fullWordsSet.size > 0) {
      let hits = 0;
      for (const w of refWords) {
        if (fullWordsSet.has(w)) hits += 1;
      }
      const cov = hits / refWords.length;
      if (cov > 0) {
        best = Math.max(best, Math.round(cov * 40));
      }
    }
  }

  const userAskedLowPri = referenceQueries.some(r => LK21_LOW_PRIORITY_RE.test(r));
  if (!userAskedLowPri && LK21_LOW_PRIORITY_RE.test(rawTitle)) {
    best -= 22;
  }

  return best;
}

function rankLk21Items(
  items: FilmSearchItem[],
  referenceQueries: string[],
): { ranked: FilmSearchItem[]; topScore: number } {
  if (items.length === 0) return { ranked: [], topScore: 0 };

  const scored = items.map((item, idx) => ({
    item,
    score: scoreLk21Title(item.title, referenceQueries),
    idx,
  }));
  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
  return {
    ranked: scored.map(s => s.item),
    topScore: scored[0]?.score ?? 0,
  };
}

async function fetchLk21SearchRaw(
  keyword: string,
  page: number,
  signal?: AbortSignal,
): Promise<{ items: FilmSearchItem[]; hasMore: boolean }> {
  const url = `${SEARCH_API}/search.php?s=${encodeURIComponent(keyword)}&page=${page}`;
  const res = await fetch(url, { headers: getHeaders(), signal });
  if (!res.ok) throw new Error(`lk21 search returned ${res.status}`);
  const json = await res.json();

  const items: FilmSearchItem[] = [];
  const dataList = json.data || json.items || [];

  for (const item of dataList) {
    if (!item.title) continue;
    items.push({
      id: item.slug || item.id,
      title: item.title,
      poster: normaliseSearchPoster(item.poster),
      type: item.type === 'series' || item.season ? 'TV' : 'Movie',
      quality: item.quality || '',
      rating: String(item.rating || ''),
      year: String(item.year || ''),
      genres: [], // JSON doesn't provide genres in search
      source: 'lk21',
    });
  }

  const totalPages = Number(json.totalPages || json.total_pages || 1);
  return { items, hasMore: page < totalPages };
}

/**
 * Search films/series on LK21 with client-side exact-title re-ranking and targeted fallback.
 */
export async function searchFilm(
  keyword: string,
  page: number = 1,
  signal?: AbortSignal,
): Promise<{ items: FilmSearchItem[]; totalCount: number; hasMore: boolean }> {
  const cleaned = normalizeSearchText(keyword);
  if (!cleaned) return { items: [], totalCount: 0, hasMore: false };

  // FilmAPI/SearchScreen bisa memanggil dengan page=0; API LK21 memakai halaman mulai 1.
  const safePage = page > 1 ? page : 1;
  const cacheKey = safePage === 1 ? `p1::${cleaned.toLowerCase()}` : '';
  if (cacheKey) {
    const cached = filmSearchCache.get(cacheKey);
    if (cached) {
      if (Date.now() - cached.createdAt <= FILM_SEARCH_CACHE_TTL_MS) {
        filmSearchCache.delete(cacheKey);
        filmSearchCache.set(cacheKey, cached);
        return cached.value;
      }
      filmSearchCache.delete(cacheKey);
    }
  }

  await fetchRemoteConfig();

  try {
    const primary = await fetchLk21SearchRaw(cleaned, safePage, signal);
    let combinedItems = primary.items;
    let hasMore = primary.hasMore;
    const referenceQueries = [cleaned];

    let { ranked, topScore } = rankLk21Items(combinedItems, referenceQueries);

    // Pencarian LK21 mengurutkan hasil berdasarkan popularitas/terbaru, bukan exact match.
    // Judul lama seperti "Dark (2017) - Series" bisa berada di halaman 2-4 dari API.
    // Scan beberapa halaman lanjutan saat belum ada exact match (dibatasi agar hemat request).
    if (safePage === 1 && !signal?.aborted && topScore < 120 && hasMore) {
      const MAX_DEEP_SEARCH_PAGES = 6;
      let nextPage = 2;
      let deepTotalPages = Number.MAX_SAFE_INTEGER;
      while (
        nextPage <= MAX_DEEP_SEARCH_PAGES &&
        nextPage <= deepTotalPages &&
        !signal?.aborted &&
        topScore < 120
      ) {
        try {
          const more = await fetchLk21SearchRaw(cleaned, nextPage, signal);
          if (more.items.length === 0) break;
          combinedItems = [...combinedItems, ...more.items];
          hasMore = hasMore || more.hasMore;
          const res = rankLk21Items(combinedItems, referenceQueries);
          ranked = res.ranked;
          topScore = res.topScore;
          if (!more.hasMore) break;
        } catch {
          break;
        }
        nextPage += 1;
      }
    }

    if (safePage === 1 && !signal?.aborted && (ranked.length === 0 || topScore < 80)) {
      const tried = new Set<string>([cleaned.toLowerCase()]);
      const stripped = cleaned.replace(/'/g, '').replace(/\s+/g, ' ').trim();
      const concise = extractConciseTitle(cleaned);
      const withoutKind = cleaned.replace(/\s+(-\s*)?(series|movie|film|tv\s*series)$/i, '').trim();

      for (const localCand of [stripped, concise, withoutKind]) {
        if (!localCand || signal?.aborted) break;
        if (tried.has(localCand.toLowerCase())) continue;
        tried.add(localCand.toLowerCase());

        const alt = await fetchLk21SearchRaw(localCand, 1, signal).catch(() => ({
          items: [] as FilmSearchItem[],
          hasMore: false,
        }));
        if (alt.items.length > 0) {
          referenceQueries.push(localCand);
          combinedItems = [...combinedItems, ...alt.items];
          hasMore = hasMore || alt.hasMore;
          ({ ranked, topScore } = rankLk21Items(combinedItems, referenceQueries));
          if (topScore >= 80) break;
        }
      }

      if (!signal?.aborted && (ranked.length === 0 || topScore < 50)) {
        const aliasInfo = await getAnimeSearchAliases(cleaned, signal, 'ANIME');
        const aliasRef = [aliasInfo.romaji, aliasInfo.english].filter((t): t is string =>
          Boolean(t),
        );
        for (const cand of aliasInfo.candidates) {
          if (signal?.aborted || tried.has(cand.toLowerCase())) continue;
          tried.add(cand.toLowerCase());
          const alt = await fetchLk21SearchRaw(cand, 1, signal).catch(() => ({
            items: [] as FilmSearchItem[],
            hasMore: false,
          }));
          if (alt.items.length > 0) {
            referenceQueries.push(cand, ...aliasRef);
            combinedItems = [...combinedItems, ...alt.items];
            ({ ranked, topScore } = rankLk21Items(combinedItems, referenceQueries));
          }
          break; // Cap external film alias lookup at 1 LK21 call
        }
      }
    }

    // Deduplicate preserving highest-ranked occurrence
    const seenIds = new Set<string>();
    const deduped: FilmSearchItem[] = [];
    for (const item of ranked) {
      const key = `${item.id}::${item.title}`.toLowerCase();
      if (seenIds.has(key)) continue;
      seenIds.add(key);
      deduped.push(item);
    }

    const result = {
      items: deduped,
      totalCount: deduped.length,
      hasMore,
    };

    if (cacheKey && deduped.length > 0 && !signal?.aborted) {
      if (filmSearchCache.has(cacheKey)) {
        filmSearchCache.delete(cacheKey);
      } else if (filmSearchCache.size >= MAX_FILM_SEARCH_CACHE) {
        const oldest = filmSearchCache.keys().next().value;
        if (oldest !== undefined) filmSearchCache.delete(oldest);
      }
      filmSearchCache.set(cacheKey, { value: result, createdAt: Date.now() });
    }

    return result;
  } catch (e) {
    console.error('lk21 search error:', e);
    return { items: [], totalCount: 0, hasMore: false };
  }
}

/**
 * Get trending/latest films from LK21 homepage.
 */
export async function getTrending(
  page: number = 0,
  signal?: AbortSignal,
): Promise<FilmSearchItem[]> {
  await fetchRemoteConfig();
  const path = page <= 0 ? '/' : `/latest/page/${page + 1}`;
  const { text: html } = await fetchSiteText(path, 'base', signal);
  const root = parseHTML(html);

  const items: FilmSearchItem[] = [];
  const articles = root.querySelectorAll('#post-container article, .gallery-grid article');
  for (const el of articles) {
    items.push(parseArticle(el));
  }

  if (page <= 0) {
    const sliders = root.querySelectorAll('.widget[data-type] li.slider');
    for (const el of sliders) {
      const item = parseArticle(el);
      if (item.title && !items.some(i => i.id === item.id)) {
        items.push(item);
      }
    }
  }

  return items;
}

/**
 * Search suggest — LK21 doesn't have this, returns empty.
 */
export async function searchSuggest(_keyword: string, _signal?: AbortSignal): Promise<string[]> {
  return [];
}

/**
 * Get streaming player URLs for a film/episode.
 * Returns iframe URLs from videonode as "streams".
 */
export async function getPlayStreams(
  subjectId: string,
  detailPath: string,
  season?: number,
  episode?: number,
  signal?: AbortSignal,
): Promise<FilmStream[]> {
  await fetchRemoteConfig();
  const cleanPath = extractSlugFromHref(detailPath) || detailPath.replace(/^\/+/, '');

  if (season != null && episode != null) {
    let { text: detailHtml, finalUrl: seriesUrl } = await fetchSiteText(
      `/${cleanPath}`,
      'dramamu',
      signal,
    );
    let detailRoot = parseHTML(detailHtml);

    // Fallback to main BASE -> #openNow if dramamu direct URL redirected or missed #season-data
    if (!detailRoot.querySelector('#season-data')) {
      const baseRes = await fetchSiteText(`/${cleanPath}`, 'base', signal);
      const baseRoot = parseHTML(baseRes.text);
      const openNow = baseRoot.querySelector('#openNow');
      const redirectUrl = openNow?.getAttribute('href') || '';
      if (redirectUrl) {
        const target = rewriteKnownRedirectUrl(redirectUrl);
        const redirectRes = await fetchTextWithMeta(target, signal, baseRes.finalUrl);
        detailHtml = redirectRes.text;
        seriesUrl = redirectRes.finalUrl;
        detailRoot = parseHTML(detailHtml);
      }
    }

    const seasonDataEl = detailRoot.querySelector('#season-data');
    if (seasonDataEl) {
      try {
        const seasonData = JSON.parse(seasonDataEl.text);
        const seasonKey = String(season);
        const episodes = seasonData[seasonKey] || [];
        const targetEp = episodes.find(
          (e: any) => e.episode_no === episode || e.episode_no === String(episode),
        );
        if (targetEp?.slug) {
          const epPath = String(targetEp.slug).replace(/^\/+/, '');
          const seriesOrigin = extractOrigin(seriesUrl);
          if (seriesOrigin && !isLegacyBrokenDramamu(seriesOrigin)) {
            const epUrl = `${seriesOrigin}/${epPath}`;
            const epRes = await fetchTextWithMeta(epUrl, signal, seriesUrl);
            return await parsePlayerUrls(epRes.text, epRes.finalUrl, signal);
          }
          const epRes = await fetchSiteText(`/${epPath}`, 'dramamu', signal);
          return await parsePlayerUrls(epRes.text, epRes.finalUrl, signal);
        }
      } catch {}
    }

    return await parsePlayerUrls(detailHtml, seriesUrl, signal);
  }

  const { text: html, finalUrl: url } = await fetchSiteText(`/${cleanPath}`, 'base', signal);

  // Check if this is a redirect page (series redirects to dramamu)
  const root = parseHTML(html);
  const openNow = root.querySelector('#openNow');
  if (openNow) {
    const redirectUrl = openNow.getAttribute('href') || '';
    if (redirectUrl) {
      const target = rewriteKnownRedirectUrl(redirectUrl);
      const redirectRes = await fetchTextWithMeta(target, signal, url);
      return await parsePlayerUrls(redirectRes.text, redirectRes.finalUrl, signal);
    }
  }

  return await parsePlayerUrls(html, url, signal);
}

function normalizeEmbedUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/&amp;/g, '&');
  if (cleaned.startsWith('//')) return `https:${cleaned}`;
  return cleaned;
}

async function postVideonodeApi(
  origin: string,
  host: string,
  id: string,
  refererUrl: string,
  signal?: AbortSignal,
): Promise<string | null> {
  try {
    const res = await fetch(`${origin}/api.php`, {
      method: 'POST',
      headers: {
        ...getHeaders(refererUrl),
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: origin,
        Referer: refererUrl,
      },
      body: `host=${encodeURIComponent(host)}&id=${encodeURIComponent(id)}`,
      signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.embedUrl && typeof json.embedUrl === 'string') {
      return normalizeEmbedUrl(json.embedUrl);
    }
  } catch {}
  return null;
}

/**
 * Resolve a videonode.de wrapper URL to its real inner player URL.
 * New videonode pages leave `<iframe id="video-iframe" src="">` empty and load `embedUrl` via POST /api.php.
 */
async function resolveVideonodeUrl(videonodeUrl: string, signal?: AbortSignal): Promise<string> {
  const origin = extractOrigin(videonodeUrl) || 'https://videonode.de';

  const pathMatch = videonodeUrl.match(/\/iframe\d*\/([^/]+)\/([^/?#]+)/i);
  if (pathMatch?.[1] && pathMatch?.[2]) {
    const directEmbed = await postVideonodeApi(
      origin,
      pathMatch[1],
      pathMatch[2],
      videonodeUrl,
      signal,
    );
    if (directEmbed) return directEmbed;
  }

  try {
    const html = await fetchText(videonodeUrl, signal);
    const iframeMatch = html.match(
      /class=["']embed-container["'][^>]*>\s*<iframe[^>]+src=["']([^"']+)["']/i,
    );
    if (iframeMatch?.[1] && iframeMatch[1].trim() !== '') {
      return normalizeEmbedUrl(iframeMatch[1]);
    }
    const hostMatch = html.match(/var\s+host\s*=\s*["']([^"']+)["']/);
    const idMatch = html.match(/var\s+id\s*=\s*["']([^"']+)["']/);
    if (hostMatch?.[1] && idMatch?.[1]) {
      const apiEmbed = await postVideonodeApi(
        origin,
        hostMatch[1],
        idMatch[1],
        videonodeUrl,
        signal,
      );
      if (apiEmbed) return apiEmbed;
    }
  } catch {}
  return videonodeUrl;
}

async function parsePlayerUrls(
  html: string,
  sourceUrl: string,
  signal?: AbortSignal,
): Promise<FilmStream[]> {
  const root = parseHTML(html);
  const streams: FilmStream[] = [];
  const resolvePromises: { stream: FilmStream; videonodeUrl: string }[] = [];
  const sourceOrigin = extractOrigin(sourceUrl) || BASE;
  const defaultReferer = `${sourceOrigin}/`;

  const mainPlayer = root.querySelector('#main-player');
  const src = mainPlayer?.getAttribute('src');
  if (src) {
    const stream: FilmStream = {
      id: 'server-0',
      url: src,
      headers: { Referer: defaultReferer },
      resolutions: 'Default',
      codecName: 'Default',
    };
    streams.push(stream);
    if (src.includes('videonode')) {
      resolvePromises.push({ stream, videonodeUrl: src });
    }
  }

  const playerLinks = root.querySelectorAll('#player-list a[data-url]');
  for (const a of playerLinks) {
    const server = a.getAttribute('data-server') || a.text?.trim().toLowerCase() || 'unknown';
    const playerUrl = a.getAttribute('data-url') || '';
    if (playerUrl && playerUrl !== '#' && playerUrl !== src) {
      if (playerUrl.includes('embed') || !playerUrl.includes('lk21')) {
        const stream: FilmStream = {
          id: `${server}-${streams.length}`,
          url: playerUrl,
          headers: { Referer: defaultReferer },
          resolutions: server,
          codecName: server,
        };
        streams.push(stream);
        if (playerUrl.includes('videonode')) {
          resolvePromises.push({ stream, videonodeUrl: playerUrl });
        }
      }
    }
  }

  // Resolve videonode wrapper URLs to real player URLs in parallel
  if (resolvePromises.length > 0) {
    const resolved = await Promise.allSettled(
      resolvePromises.map(({ videonodeUrl }) => resolveVideonodeUrl(videonodeUrl, signal)),
    );
    for (let i = 0; i < resolvePromises.length; i++) {
      const result = resolved[i];
      if (result.status === 'fulfilled' && result.value !== resolvePromises[i].videonodeUrl) {
        const wrapperOrigin =
          extractOrigin(resolvePromises[i].videonodeUrl) || 'https://videonode.de';
        resolvePromises[i].stream.url = result.value;
        resolvePromises[i].stream.headers = { Referer: `${wrapperOrigin}/` };
      }
    }
  }

  return streams;
}

/**
 * Get season/episode info for a TV series.
 */
export async function getSeasonInfo(
  subjectId: string,
  detailPath: string,
  signal?: AbortSignal,
): Promise<FilmSeason[]> {
  await fetchRemoteConfig();
  const cacheKey = `${SEASON_CACHE_PREFIX}${subjectId}`;

  if (sessionSeasonCache.has(cacheKey)) {
    return sessionSeasonCache.get(cacheKey)!;
  }

  try {
    const stored = await AsyncStorage.getItem(cacheKey);
    if (stored) {
      const { data, ts } = JSON.parse(stored);
      if (Date.now() - ts < SEASON_CACHE_TTL_MS && Array.isArray(data) && data.length > 0) {
        sessionSeasonCache.set(cacheKey, data);
        return data as FilmSeason[];
      }
    }
  } catch {}

  const cleanPath = extractSlugFromHref(detailPath) || detailPath.replace(/^\/+/, '');
  let { text: html, finalUrl } = await fetchSiteText(`/${cleanPath}`, 'base', signal);
  let root = parseHTML(html);

  // Series on main domain redirect to dramamu/nontondrama via #openNow
  const openNow = root.querySelector('#openNow');
  if (openNow) {
    const redirectUrl = openNow.getAttribute('href') || '';
    if (redirectUrl) {
      const target = rewriteKnownRedirectUrl(redirectUrl);
      const redirectRes = await fetchTextWithMeta(target, signal, finalUrl);
      html = redirectRes.text;
      root = parseHTML(html);
    }
  }

  // Fallback directly to DRAMAMU if BASE didn't carry #season-data
  if (!root.querySelector('#season-data')) {
    try {
      const dramamuRes = await fetchSiteText(`/${cleanPath}`, 'dramamu', signal);
      root = parseHTML(dramamuRes.text);
    } catch {}
  }

  const seasons: FilmSeason[] = [];

  const seasonDataEl = root.querySelector('#season-data');
  if (seasonDataEl) {
    try {
      const parsed = JSON.parse(seasonDataEl.text);
      for (const [seasonKey, eps] of Object.entries(parsed)) {
        const epArray = eps as any[];
        const seasonNum = parseInt(seasonKey, 10) || 1;
        seasons.push({
          seasonNumber: seasonNum,
          episodes: Array.from({ length: epArray.length }, (_, i) => i + 1),
          se: seasonNum,
          maxEp: epArray.length,
        });
      }
    } catch {}
  }

  // If no season data found, check if movie-action links indicate a single season
  if (seasons.length === 0) {
    const epLinks = root.querySelectorAll('.movie-action a');
    if (epLinks.length > 0) {
      seasons.push({ seasonNumber: 1, episodes: [1], se: 1, maxEp: 1 });
    }
  }

  if (seasons.length > 0) {
    sessionSeasonCache.set(cacheKey, seasons);
    try {
      await AsyncStorage.setItem(cacheKey, JSON.stringify({ data: seasons, ts: Date.now() }));
    } catch {}
  }

  return seasons;
}

export async function getFilmDetails(
  subjectId: string,
  detailPath: string,
  signal?: AbortSignal,
): Promise<{ description: string }> {
  await fetchRemoteConfig();
  const cleanPath = extractSlugFromHref(detailPath) || detailPath.replace(/^\/+/, '');
  try {
    const { text: html, finalUrl } = await fetchSiteText(`/${cleanPath}`, 'base', signal);
    const root = parseHTML(html);

    const openNow = root.querySelector('#openNow');
    if (openNow) {
      const redirectUrl = openNow.getAttribute('href') || '';
      if (redirectUrl) {
        const target = rewriteKnownRedirectUrl(redirectUrl);
        const redirectRes = await fetchTextWithMeta(target, signal, finalUrl);
        const redirectRoot = parseHTML(redirectRes.text);
        return { description: extractSynopsis(redirectRoot) };
      }
    }

    return { description: extractSynopsis(root) };
  } catch {
    return { description: '' };
  }
}

/**
 * Get captions — LK21 doesn't have a separate subtitle API.
 * Returns empty array.
 */
export async function getCaptions(
  _streamId: string,
  _subjectId: string,
  _detailPath: string,
  _signal?: AbortSignal,
): Promise<FilmCaption[]> {
  return [];
}

/**
 * LK21 content is always Indonesian, so this always returns true.
 */
export function hasIndonesian(_item: FilmSearchItem): boolean {
  return true;
}

/**
 * Returns the detailPath as-is (no Indonesian-specific path for LK21).
 */
export function getIndonesianDetailPath(item: FilmSearchItem): string {
  return item.id;
}

/**
 * Language options — LK21 only has one language per film.
 */
export function getLanguageOptions(
  item: FilmSearchItem,
): { label: string; detailPath: string; isIndonesian: boolean }[] {
  return [{ label: 'Original', detailPath: item.id, isIndonesian: true }];
}
