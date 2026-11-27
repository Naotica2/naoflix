import deviceUserAgent from '../deviceUserAgent';
import cleanSynopsis from '../cleanSynopsis';

export const __ALIAS = 'komikcast';
export let DOMAIN = 'komikcast.info';
export const BASE = () => `https://${DOMAIN}`;
export const API_BASE = () => `https://${DOMAIN}/api/manga`;

export interface KomikcastListItem {
  title: string;
  link: string;
  img: string;
  chapter: string;
  type: 'Manga' | 'Manhwa' | 'Manhua';
}

export interface KomikcastChapterItem {
  title: string;
  link: string;
  time: string;
}

export interface KomikcastDetail {
  title: string;
  img: string;
  synopsis: string;
  chapters: KomikcastChapterItem[];
  genres: string[];
  metadata: Record<string, string>;
}

export interface KomikcastReading {
  images: string[];
  title: string;
  chapter: string;
  thumbnailUrl: string;
  nextChapter: string;
  prevChapter: string;
}

function normalizeImgUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  let url = rawUrl.trim();
  if (url.startsWith('//')) {
    return `https:${url}`;
  }
  if (url.startsWith('http://')) {
    return `https://${url.slice('http://'.length)}`;
  }
  if (url.startsWith('https://')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${BASE()}${url}`;
  }
  return url;
}

export function extractSlugAndChapter(link: string): { slug: string; chapter: string } {
  const clean = (link || '').trim();
  let slug = '';
  let chapter = '';

  // 1. komikcast://chapter/[slug]/[chapter]
  const mSchemeChapter = /^komikcast:\/\/chapter\/([^/?#]+)\/([^/?#]+)/i.exec(clean);
  if (mSchemeChapter) {
    slug = mSchemeChapter[1];
    chapter = mSchemeChapter[2].replace(/^(?:chapter|ch)[-_ ]*/i, '').trim();
    return { slug, chapter };
  }

  // 2. komikcast://detail/[slug]
  const mSchemeDetail = /^komikcast:\/\/detail\/([^/?#]+)/i.exec(clean);
  if (mSchemeDetail) {
    slug = mSchemeDetail[1];
    return { slug, chapter: '' };
  }

  // 3. /manga/[slug]/chapter/[chapter] or https://komikcast.info/manga/[slug]/chapter/[chapter]
  const mUrlChapter = /\/manga\/([^/?#]+)\/chapter\/([^/?#]+)/i.exec(clean);
  if (mUrlChapter) {
    slug = mUrlChapter[1];
    chapter = mUrlChapter[2].replace(/^(?:chapter|ch)[-_ ]*/i, '').trim();
    return { slug, chapter };
  }

  // 4. /manga/[slug] or https://komikcast.info/manga/[slug]
  const mUrlDetail = /\/manga\/([^/?#]+)/i.exec(clean);
  if (mUrlDetail) {
    slug = mUrlDetail[1];
    return { slug, chapter: '' };
  }

  // Fallback: strip schemes, prefixes, and trailing slashes
  const cleaned = clean
    .replace(/^komikcast:\/\/(?:detail\/)?/i, '')
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/?(?:manga\/)?/, '')
    .replace(/\/+$/, '');

  const parts = cleaned.split('/').filter(Boolean);
  slug = parts[0] || '';
  if (parts.length >= 2) {
    chapter = parts[1].replace(/^(?:chapter|ch)[-_ ]*/i, '').trim();
  }

  return { slug, chapter };
}

async function fetchJson(endpoint: string, signal?: AbortSignal): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  const onAbort = () => controller.abort();
  if (signal) signal.addEventListener('abort', onAbort);

  try {
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE()}${endpoint}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': deviceUserAgent,
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    return await res.json();
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

function mapApiItem(item: any): KomikcastListItem {
  const slug = item.slug || '';
  const rawChapter =
    item.latest_chapter?.chapter_number !== undefined &&
    item.latest_chapter?.chapter_number !== null
      ? `Chapter ${item.latest_chapter.chapter_number}`
      : item.latest_chapter?.title || '';

  const rawType = (item.type || 'Manga').toLowerCase();
  let type: 'Manga' | 'Manhwa' | 'Manhua' = 'Manga';
  if (rawType.includes('manhwa')) type = 'Manhwa';
  else if (rawType.includes('manhua')) type = 'Manhua';

  return {
    title: item.title || '',
    link: `/manga/${slug}`,
    img: normalizeImgUrl(item.cover_url || item.poster || ''),
    chapter: rawChapter,
    type,
  };
}

export async function getLatestComicsReleases(
  page = 1,
  signal?: AbortSignal,
): Promise<KomikcastListItem[]> {
  try {
    const json = await fetchJson(`/terbaru?page=${page}&limit=20`, signal);
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map(mapApiItem);
  } catch (e) {
    console.error('Komikcast latest error', e);
    return [];
  }
}

export async function getPopularComicsReleases(
  page = 1,
  signal?: AbortSignal,
): Promise<KomikcastListItem[]> {
  try {
    const json = await fetchJson(`/komik-populer?page=${page}&limit=20`, signal);
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map(mapApiItem);
  } catch (e) {
    console.error('Komikcast popular error', e);
    return [];
  }
}

export async function getManhwaComicsReleases(
  page = 1,
  signal?: AbortSignal,
): Promise<KomikcastListItem[]> {
  try {
    const json = await fetchJson(`/semua?type=Manhwa&page=${page}&limit=20`, signal);
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map(mapApiItem);
  } catch (e) {
    console.error('Komikcast manhwa error', e);
    return [];
  }
}

export async function getComicsSearch(
  keyword: string,
  page = 1,
  signal?: AbortSignal,
): Promise<KomikcastListItem[]> {
  const cleanKeyword = (keyword || '').trim();
  if (!cleanKeyword) return [];

  // 1. Try smart full-text search (/api/search?q=...)
  // Handles multi-word queries with or without commas and fuzzy matching
  try {
    const res = await fetch(`${BASE()}/api/search?q=${encodeURIComponent(cleanKeyword)}`, {
      signal,
      headers: {
        'User-Agent': deviceUserAgent,
        Accept: 'application/json',
        Referer: `${BASE()}/`,
      },
    });
    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item: any) => {
          const rawType = (item.type || 'Manga').toLowerCase();
          let type: 'Manga' | 'Manhwa' | 'Manhua' = 'Manga';
          if (rawType.includes('manhwa')) type = 'Manhwa';
          else if (rawType.includes('manhua')) type = 'Manhua';

          return {
            title: item.title || '',
            link: item.url || `/manga/${item.slug}`,
            img: normalizeImgUrl(item.poster || ''),
            chapter: '',
            type,
          };
        });
      }
    }
  } catch {}

  // 2. Fallback to official manga catalog search (/api/manga/search?q=...)
  try {
    const json = await fetchJson(
      `/search?q=${encodeURIComponent(cleanKeyword)}&page=${page}&limit=20`,
      signal,
    );
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map(mapApiItem);
  } catch (e) {
    console.error('Komikcast search error', e);
    return [];
  }
}

export async function getComicsSearchWithGenre(
  genre: string,
  page = 1,
  signal?: AbortSignal,
): Promise<KomikcastListItem[]> {
  try {
    const cleanGenre = genre.trim().toLowerCase();
    if (cleanGenre === 'manhwa') {
      return await getManhwaComicsReleases(page, signal);
    }
    const json = await fetchJson(
      `/semua?genre=${encodeURIComponent(cleanGenre)}&page=${page}&limit=20`,
      signal,
    );
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map(mapApiItem);
  } catch (e) {
    console.error('Komikcast genre error', e);
    return [];
  }
}

export async function getComicsDetail(
  link: string,
  signal?: AbortSignal,
): Promise<KomikcastDetail | null> {
  try {
    const { slug } = extractSlugAndChapter(link);
    if (!slug) throw new Error('Invalid slug');

    const json = await fetchJson(`/detail-komik/${slug}`, signal);
    const d = json?.data || json;
    if (!d || !d.title) throw new Error('Comic not found');

    const genres: string[] = Array.isArray(d.genres)
      ? d.genres.map((g: any) => (typeof g === 'object' && g ? g.name : String(g)))
      : [];

    const rawType = (d.type || 'Manga').toLowerCase();
    let type: 'Manga' | 'Manhwa' | 'Manhua' = 'Manga';
    if (rawType.includes('manhwa')) type = 'Manhwa';
    else if (rawType.includes('manhua')) type = 'Manhua';

    const rawStatus = (d.status || 'Ongoing').toLowerCase();
    const status =
      rawStatus.includes('tamat') || rawStatus.includes('complete') ? 'Completed' : 'Ongoing';

    const chapters = (Array.isArray(d.chapters) ? d.chapters : []).map((c: any) => {
      const chNum =
        c.chapter_number !== undefined && c.chapter_number !== null ? c.chapter_number : '';
      const chTitle = c.title || `Chapter ${chNum}`;
      let time = '';
      if (c.created_at) {
        try {
          const date = new Date(c.created_at);
          time = date.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });
        } catch {
          time = String(c.created_at);
        }
      }
      return {
        title: chTitle,
        link: `komikcast://chapter/${slug}/${chNum}`,
        time,
      };
    });

    const cover = normalizeImgUrl(d.cover_url || d.poster || '');

    return {
      title: d.title,
      img: cover,
      synopsis: cleanSynopsis(d.synopsis),
      chapters,
      genres,
      metadata: {
        Type: type,
        Author: d.author || '-',
        Status: status,
        Rating: d.rating ? String(d.rating) : '-',
        Released: d.release_year ? String(d.release_year) : '-',
        Views: d.views_count ? String(d.views_count) : '-',
      },
    };
  } catch (e) {
    console.error('Komikcast detail error', e);
    return null;
  }
}

export async function getComicsReading(
  link: string,
  signal?: AbortSignal,
): Promise<KomikcastReading | null> {
  try {
    let { slug, chapter } = extractSlugAndChapter(link);
    if (!slug) throw new Error('Invalid comic link');

    // If chapter is missing, fetch detail to get the latest chapter
    if (!chapter) {
      const detail = await getComicsDetail(link, signal);
      if (detail && detail.chapters.length > 0) {
        const firstChLink = detail.chapters[0].link;
        const extracted = extractSlugAndChapter(firstChLink);
        chapter = extracted.chapter;
      }
    }

    if (!chapter) throw new Error('Chapter number not found');

    const json = await fetchJson(`/baca-chapter/${slug}/${chapter}`, signal);
    const d = json?.data || json;
    if (!d) throw new Error('Chapter reading data not found');

    const images: string[] = (Array.isArray(d.images) ? d.images : []).map(normalizeImgUrl);

    const title = d.manga?.title || d.title || `Chapter ${chapter}`;
    const chapterName = `Chapter ${d.chapter_number || chapter}`;

    const mangaSlug = d.manga?.slug || slug;
    const nextChapter =
      d.next_chapter?.chapter_number !== undefined && d.next_chapter?.chapter_number !== null
        ? `komikcast://chapter/${mangaSlug}/${d.next_chapter.chapter_number}`
        : '';
    const prevChapter =
      d.previous_chapter?.chapter_number !== undefined &&
      d.previous_chapter?.chapter_number !== null
        ? `komikcast://chapter/${mangaSlug}/${d.previous_chapter.chapter_number}`
        : '';

    return {
      images,
      title,
      chapter: chapterName,
      thumbnailUrl: '',
      nextChapter,
      prevChapter,
    };
  } catch (e) {
    console.error('Komikcast reading error', e);
    return null;
  }
}

export async function getKomikcastDetailUrlFromChapter(
  link: string,
  _signal?: AbortSignal,
): Promise<string | null> {
  const { slug } = extractSlugAndChapter(link);
  if (slug) {
    return `komikcast://detail/${slug}`;
  }
  return null;
}
