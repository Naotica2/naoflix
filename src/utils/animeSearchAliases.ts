import { SearchAnimeList } from '../types/anime';

export type AniListMediaType = 'ANIME' | 'MANGA';

export interface AnimeAliasResolution {
  romaji?: string;
  english?: string;
  countryOfOrigin?: string;
  candidates: string[];
}

export interface BilingualSearchOptions<T extends { title: string }> {
  mediaType?: AniListMediaType;
  getItemKey?: (item: T) => string;
  maxFallbacks?: number;
}

interface AniListMediaItem {
  format?: string | null;
  popularity?: number | null;
  countryOfOrigin?: string | null;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  } | null;
  synonyms?: (string | null)[] | null;
}

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANILIST_TIMEOUT_MS = 4500;
const ALIAS_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_ALIAS_CACHE_ENTRIES = 100;
const STRONG_MATCH_SCORE = 2.4;
const NON_LATIN_SCRIPT_RE =
  /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f]/;
const PLACEHOLDER_SYMBOL_RE = /[●★☆◎]/;

const ALIAS_QUERY = `
query ($search: String, $type: MediaType) {
  Page(perPage: 8) {
    media(search: $search, type: $type, sort: POPULARITY_DESC) {
      format
      popularity
      countryOfOrigin
      title {
        romaji
        english
        native
      }
      synonyms
    }
  }
}`;

const aliasCache = new Map<string, { value: AnimeAliasResolution; createdAt: number }>();
const pendingLookups = new Map<string, Promise<AnimeAliasResolution>>();

/** Normalize curly punctuation, decorative brackets, and extra whitespace for search queries. */
export function normalizeSearchText(text: string): string {
  return String(text || '')
    .replace(/[\u2018\u2019\u02BC`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[[\]【】]/g, ' ')
    .replace(PLACEHOLDER_SYMBOL_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Canonical alphanumeric lowercase key (apostrophe-normalized) for deduplication and matching. */
export function normalizeCompareKey(text: string): string {
  return normalizeSearchText(text)
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(text: string): string[] {
  const key = normalizeCompareKey(text);
  return key ? key.split(' ').filter(Boolean) : [];
}

/** Check whether a title candidate uses readable Latin characters without junk placeholders. */
export function isLatinSearchCandidate(text: string): boolean {
  const cleaned = normalizeSearchText(text);
  if (cleaned.length < 2) return false;
  if (NON_LATIN_SCRIPT_RE.test(cleaned)) return false;
  if (/\?\?+/.test(cleaned)) return false;
  return /[a-zA-Z0-9]/.test(cleaned);
}

function cleanCandidateTitle(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = normalizeSearchText(raw).replace(/\.+$/, '').trim();
  if (!isLatinSearchCandidate(cleaned)) return undefined;
  return cleaned;
}

/** Extract concise core series title by trimming subtitles, seasons, or parenthetical tags. */
export function extractConciseTitle(title: string): string | undefined {
  const cleaned = normalizeSearchText(title).replace(/\.+$/, '').trim();
  if (!cleaned) return undefined;

  const beforeSub = cleaned.split(/:\s+|\s+[-–—]\s+|\s+[;(]/)[0]?.trim() || '';
  if (beforeSub.length >= 4 && beforeSub.toLowerCase() !== cleaned.toLowerCase()) {
    return beforeSub;
  }

  const withoutSeason = cleaned
    .replace(
      /\s+(?:season\s*\d+|part\s*\d+|\d+(?:st|nd|rd|th)\s+season|final\s+season|bd|sub\s+indo)$/i,
      '',
    )
    .trim();
  if (withoutSeason.length >= 4 && withoutSeason.toLowerCase() !== cleaned.toLowerCase()) {
    return withoutSeason;
  }

  const words = cleaned.split(/\s+/);
  if (words.length > 4) {
    return words.slice(0, 3).join(' ');
  }
  return undefined;
}

function computeTokenCoverage(queryText: string, candidateText: string): number {
  const qWords = tokenizeWords(queryText);
  const cWords = tokenizeWords(candidateText);
  if (qWords.length === 0 || cWords.length === 0) return 0;

  const cSet = new Set(cWords);
  let matched = 0;
  for (const w of qWords) {
    if (cSet.has(w)) matched += 1;
  }
  return matched / qWords.length;
}

function getFormatWeight(format?: string | null): number {
  if (format === 'TV' || format === 'MOVIE' || format === 'MANGA') return 20;
  if (format === 'ONA' || format === 'OVA' || format === 'ONE_SHOT') return 10;
  if (format === 'TV_SHORT') return 4;
  if (format === 'SPECIAL' || format === 'MUSIC' || format === 'NOVEL') return -18;
  return 0;
}

function scoreMediaForQuery(
  media: AniListMediaItem,
  queryKey: string,
  rawQueryNormalized: string = '',
): number {
  const romaji = cleanCandidateTitle(media.title?.romaji) || '';
  const english = cleanCandidateTitle(media.title?.english) || '';
  const latinSyns = (media.synonyms || [])
    .map(cleanCandidateTitle)
    .filter((s): s is string => Boolean(s));

  const pool = [romaji, english, ...latinSyns].filter(Boolean);
  if (pool.length === 0 && !media.title?.native) return -1000;

  let textMatchScore = 0;

  // Cocokkan judul asli (Jepang/Kanji/Korea) dan sinonim non-Latin.
  if (rawQueryNormalized) {
    const nativeCandidates = [media.title?.native, ...(media.synonyms || [])]
      .map(t => normalizeSearchText(t || '').toLowerCase())
      .filter(Boolean);
    for (const nativeTitle of nativeCandidates) {
      if (nativeTitle === rawQueryNormalized) {
        textMatchScore = Math.max(textMatchScore, 100);
      } else if (
        rawQueryNormalized.length >= 2 &&
        (nativeTitle.includes(rawQueryNormalized) || rawQueryNormalized.includes(nativeTitle))
      ) {
        textMatchScore = Math.max(textMatchScore, 82);
      }
    }
  }
  for (const title of pool) {
    const key = normalizeCompareKey(title);
    if (!key) continue;
    if (key === queryKey) {
      textMatchScore = Math.max(textMatchScore, 100);
    } else if (key.startsWith(`${queryKey} `) || queryKey.startsWith(`${key} `)) {
      textMatchScore = Math.max(textMatchScore, 78);
    } else {
      const cov = Math.max(
        computeTokenCoverage(queryKey, key),
        computeTokenCoverage(key, queryKey),
      );
      textMatchScore = Math.max(textMatchScore, Math.round(cov * 60));
    }
  }

  const hasJunk =
    (media.title?.romaji &&
      (PLACEHOLDER_SYMBOL_RE.test(media.title.romaji) || /\?\?/.test(media.title.romaji))) ||
    false;

  const popBoost = Math.log10((media.popularity || 0) + 10) * 18;
  return textMatchScore + popBoost + getFormatWeight(media.format) - (hasJunk ? 45 : 0);
}

function setAliasCache(key: string, value: AnimeAliasResolution): void {
  if (aliasCache.has(key)) {
    aliasCache.delete(key);
  } else if (aliasCache.size >= MAX_ALIAS_CACHE_ENTRIES) {
    const oldest = aliasCache.keys().next().value;
    if (oldest !== undefined) aliasCache.delete(oldest);
  }
  aliasCache.set(key, { value, createdAt: Date.now() });
}

function getAliasCache(key: string): AnimeAliasResolution | null {
  const entry = aliasCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > ALIAS_CACHE_TTL_MS) {
    aliasCache.delete(key);
    return null;
  }
  aliasCache.delete(key);
  aliasCache.set(key, entry);
  return entry.value;
}

function buildOrderedCandidates(
  rawQuery: string,
  mediaList: AniListMediaItem[],
  mediaType: AniListMediaType,
): AnimeAliasResolution {
  const queryKey = normalizeCompareKey(rawQuery);
  const rawQueryNormalized = normalizeSearchText(rawQuery).toLowerCase();
  const ranked = [...mediaList].sort(
    (a, b) =>
      scoreMediaForQuery(b, queryKey, rawQueryNormalized) -
      scoreMediaForQuery(a, queryKey, rawQueryNormalized),
  );

  const primary = ranked[0];
  const noApostropheQuery = rawQuery.includes("'")
    ? rawQuery.replace(/'/g, '').replace(/\s+/g, ' ').trim()
    : undefined;

  if (!primary) {
    return { candidates: noApostropheQuery ? [noApostropheQuery] : [] };
  }

  const romaji = cleanCandidateTitle(primary.title?.romaji);
  const english = cleanCandidateTitle(primary.title?.english);
  const country = primary.countryOfOrigin || undefined;
  const romajiMatch = romaji ? computeTokenCoverage(rawQuery, romaji) : 0;
  const englishMatch = english ? computeTokenCoverage(rawQuery, english) : 0;

  const orderedRaw: (string | undefined)[] = [];
  if (mediaType === 'MANGA' && (country === 'KR' || country === 'CN' || country === 'TW')) {
    // Indonesian comic catalogs predominantly store Manhwa/Manhua under English titles
    orderedRaw.push(
      noApostropheQuery,
      english,
      english ? extractConciseTitle(english) : undefined,
      romaji,
      romaji ? extractConciseTitle(romaji) : undefined,
    );
  } else if (english && englishMatch >= romajiMatch) {
    orderedRaw.push(
      romaji,
      romaji ? extractConciseTitle(romaji) : undefined,
      noApostropheQuery,
      english,
      extractConciseTitle(english),
    );
  } else {
    orderedRaw.push(
      english,
      english ? extractConciseTitle(english) : undefined,
      noApostropheQuery,
      romaji,
      romaji ? extractConciseTitle(romaji) : undefined,
    );
  }

  for (const syn of primary.synonyms || []) {
    const cleaned = cleanCandidateTitle(syn);
    if (cleaned && cleaned.length <= 60) {
      orderedRaw.push(cleaned);
    }
  }

  const secondary = ranked[1];
  if (secondary) {
    orderedRaw.push(
      cleanCandidateTitle(secondary.title?.romaji),
      cleanCandidateTitle(secondary.title?.english),
    );
  }

  const seenRaw = new Set<string>([rawQuery.trim().toLowerCase()]);
  const seenCompare = new Set<string>();
  const candidates: string[] = [];

  for (const cand of orderedRaw) {
    if (!cand) continue;
    const rawKey = cand.trim().toLowerCase();
    const cmpKey = normalizeCompareKey(cand);
    if (!rawKey || !cmpKey || seenRaw.has(rawKey)) continue;

    // Allow the apostrophe-stripped variant of rawQuery once, otherwise deduplicate by compare key
    const isStrippedQueryVariant = noApostropheQuery && rawKey === noApostropheQuery.toLowerCase();
    if (!isStrippedQueryVariant) {
      if (cmpKey === queryKey || seenCompare.has(cmpKey)) continue;
      seenCompare.add(cmpKey);
    }

    seenRaw.add(rawKey);
    candidates.push(cand);
    if (candidates.length >= 6) break;
  }

  return { romaji, english, countryOfOrigin: country, candidates };
}

function raceWithAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
  fallback: T,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(fallback);

  return new Promise<T>(resolve => {
    const onAbort = () => resolve(fallback);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      val => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      () => {
        signal.removeEventListener('abort', onAbort);
        resolve(fallback);
      },
    );
  });
}

/**
 * Resolve bilingual (Romaji/Korean <-> English) alternative titles from AniList with session cache.
 */
export async function getAnimeSearchAliases(
  query: string,
  signal?: AbortSignal,
  mediaType: AniListMediaType = 'ANIME',
): Promise<AnimeAliasResolution> {
  const cleaned = normalizeSearchText(query);
  const cmpKey = normalizeCompareKey(cleaned);
  if (!cmpKey) return { candidates: [] };

  const cacheKey = `${mediaType}::${cmpKey}`;
  const cached = getAliasCache(cacheKey);
  if (cached) return cached;

  let pending = pendingLookups.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ANILIST_TIMEOUT_MS);
      try {
        const res = await fetch(ANILIST_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: ALIAS_QUERY,
            variables: { search: cleaned, type: mediaType },
          }),
          signal: controller.signal,
        });
        if (!res.ok) return { candidates: [] };
        const json = await res.json();
        const mediaList: AniListMediaItem[] = Array.isArray(json?.data?.Page?.media)
          ? json.data.Page.media
          : [];
        const resolved = buildOrderedCandidates(cleaned, mediaList, mediaType);
        if (resolved.candidates.length > 0 || resolved.romaji || resolved.english) {
          setAliasCache(cacheKey, resolved);
        }
        return resolved;
      } catch {
        return { candidates: [] };
      } finally {
        clearTimeout(timer);
        pendingLookups.delete(cacheKey);
      }
    })();
    pendingLookups.set(cacheKey, pending);
  }

  return raceWithAbort(pending, signal, { candidates: [] });
}

function scoreResultRelevance(resultTitle: string, referenceTitles: string[]): number {
  const titleKey = normalizeCompareKey(resultTitle);
  if (!titleKey) return 0;
  const titleWords = titleKey.split(' ').filter(Boolean);

  let bestScore = 0;
  for (const ref of referenceTitles) {
    const refKey = normalizeCompareKey(ref);
    if (!refKey) continue;
    const refWords = refKey.split(' ').filter(Boolean);

    if (titleKey === refKey) {
      return 3.5;
    }
    if (titleKey.startsWith(`${refKey} `)) {
      bestScore = Math.max(bestScore, 3.0);
      continue;
    }
    const paddedTitle = ` ${titleKey} `;
    const paddedRef = ` ${refKey} `;
    if (paddedTitle.includes(paddedRef) || paddedRef.includes(paddedTitle)) {
      const ratio = titleWords.length > 0 ? refWords.length / titleWords.length : 0;
      bestScore = Math.max(bestScore, ratio >= 0.65 || paddedRef.includes(paddedTitle) ? 2.6 : 1.8);
      continue;
    }

    const cov = computeTokenCoverage(refKey, titleKey);
    const revCov = titleWords.length > 0 ? (cov * refWords.length) / titleWords.length : 0;
    if (cov >= 0.85 && revCov >= 0.45) {
      bestScore = Math.max(bestScore, 2.4 + cov * 0.2);
    } else if (cov >= 0.55) {
      bestScore = Math.max(bestScore, 1 + cov * 0.5);
    }
  }
  return bestScore;
}

function countStrongMatches<T extends { title: string }>(
  items: T[],
  referenceTitles: string[],
): number {
  let count = 0;
  for (const item of items) {
    if (scoreResultRelevance(item.title, referenceTitles) >= STRONG_MATCH_SCORE) {
      count += 1;
    }
  }
  return count;
}

function mergeAndRankResults<T extends { title: string }>(
  lists: T[][],
  referenceTitles: string[],
  getItemKey: (item: T) => string,
): T[] {
  const seenKeys = new Set<string>();
  const combined: { item: T; tier: number; idx: number }[] = [];
  let seq = 0;

  for (const list of lists) {
    for (const item of list) {
      const dedupeKey = (getItemKey(item) || item.title || '').trim().toLowerCase();
      if (!dedupeKey || seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const rel = scoreResultRelevance(item.title, referenceTitles);
      const tier = rel >= STRONG_MATCH_SCORE ? 3 : rel >= 1.5 ? 2 : rel >= 1 ? 1 : 0;
      combined.push({ item, tier, idx: seq++ });
    }
  }

  combined.sort((a, b) => (b.tier !== a.tier ? b.tier - a.tier : a.idx - b.idx));
  return combined.map(entry => entry.item);
}

function isBlockingChallengeOrAbort(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  if (e.name === 'AbortError' || e.message === 'canceled') return true;
  return typeof e.message === 'string' && e.message.toLowerCase().includes('captcha');
}

/**
 * Shared bilingual search orchestrator for both Anime and Comic sources:
 * 1) Runs the direct query first (zero extra calls if >= 2 strong direct hits).
 * 2) Otherwise resolves aliases via AniList and runs capped targeted fallbacks.
 * 3) Deduplicates and ranks relevant matches first while preserving server order within tiers.
 */
export async function runBilingualMediaSearch<T extends { title: string }>(
  query: string,
  fetchSource: (keyword: string, signal?: AbortSignal) => Promise<T[]>,
  signal?: AbortSignal,
  options: BilingualSearchOptions<T> = {},
): Promise<T[]> {
  const cleaned = normalizeSearchText(query);
  if (!cleaned) return [];

  const mediaType = options.mediaType ?? 'ANIME';
  const maxFallbacks = options.maxFallbacks ?? 2;
  const getItemKey = options.getItemKey ?? ((item: T) => item.title);

  let primaryList: T[] = [];
  try {
    primaryList = await fetchSource(cleaned, signal);
  } catch (err) {
    if (isBlockingChallengeOrAbort(err)) throw err;
    primaryList = [];
  }
  if (signal?.aborted) return [];

  if (countStrongMatches(primaryList, [cleaned]) >= 2) {
    return mergeAndRankResults([primaryList], [cleaned], getItemKey);
  }

  const aliasInfo = await getAnimeSearchAliases(cleaned, signal, mediaType);
  if (signal?.aborted) {
    return mergeAndRankResults([primaryList], [cleaned], getItemKey);
  }

  const referenceTitles = [cleaned, aliasInfo.romaji, aliasInfo.english].filter((t): t is string =>
    Boolean(t),
  );

  const initialStrong = countStrongMatches(primaryList, referenceTitles);
  if (initialStrong >= 2) {
    return mergeAndRankResults([primaryList], referenceTitles, getItemKey);
  }

  const collectedLists: T[][] = [primaryList];
  let strongCount = initialStrong;
  let attempts = 0;

  for (const cand of aliasInfo.candidates) {
    if (signal?.aborted || attempts >= maxFallbacks) break;
    attempts += 1;

    try {
      const altList = await fetchSource(cand, signal);
      if (altList.length > 0) {
        collectedLists.push(altList);
        strongCount += countStrongMatches(altList, referenceTitles);
        if (strongCount >= 2 || (strongCount >= 1 && altList.length >= 2)) {
          break;
        }
      }
    } catch (err) {
      if (isBlockingChallengeOrAbort(err)) break;
    }
  }

  return mergeAndRankResults(collectedLists, referenceTitles, getItemKey);
}

/** Convenience wrapper for Anime scrapers matching `SearchAnimeList`. */
export async function runBilingualAnimeSearch(
  query: string,
  fetchSource: (keyword: string, signal?: AbortSignal) => Promise<SearchAnimeList[]>,
  signal?: AbortSignal,
): Promise<SearchAnimeList[]> {
  return runBilingualMediaSearch<SearchAnimeList>(query, fetchSource, signal, {
    mediaType: 'ANIME',
    getItemKey: item => item.animeUrl || item.title,
  });
}
