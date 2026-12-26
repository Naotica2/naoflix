import cheerio from 'cheerio';
import he from 'he';
import deviceUserAgent from '../deviceUserAgent';

export const __ALIAS = 'komiku';
export const DOMAIN = 'komiku.to';
const BASE_URL = `https://${DOMAIN}`;

function normalizeUrl(url: string) {
  if (!url) return '';
  let u = url.trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (u.startsWith('/')) u = `${BASE_URL}${u}`;
  if (u.startsWith('http')) {
    return u.replace(/^https?:\/\/(?:www\.)?komiku\.(?:org|id|to)/i, BASE_URL).replace(/\/+$/, '');
  }
  return `${BASE_URL}/${u.replace(/^\/+/, '').replace(/\/+$/, '')}`;
}

const UA = deviceUserAgent || 'Mozilla/5.0 (Linux; Android 13; SM-S901B)';

async function fetchHtml(url: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
      Referer: `${BASE_URL}/`,
    },
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

async function fetchSvelteData(path: string, query = '', signal?: AbortSignal): Promise<any> {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const sep = query ? `?${query}` : '';
  const url = `${BASE_URL}${cleanPath === '/' ? '' : cleanPath}/__data.json${sep}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json,text/plain,*/*',
      Referer: `${BASE_URL}/`,
    },
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const nodes = Array.isArray(json?.nodes) ? json.nodes : [];
  let root: any = null;
  for (const node of nodes) {
    if (node?.type !== 'data' || !Array.isArray(node.data)) continue;
    root = resolveDevalue(node.data);
  }
  return root;
}

function resolveDevalue(data: any[]): any {
  const cache = new Map<number, any>();
  const resolve = (v: any, depth = 0): any => {
    if (depth > 40) return null;
    if (typeof v === 'number') {
      if (v < 0) return undefined;
      if (v >= data.length) return v;
      if (cache.has(v)) return cache.get(v);
      const val = data[v];
      if (Array.isArray(val)) {
        const arr: any[] = [];
        cache.set(v, arr);
        for (const x of val) arr.push(resolve(x, depth + 1));
        return arr;
      }
      if (val && typeof val === 'object') {
        const obj: any = {};
        cache.set(v, obj);
        for (const k of Object.keys(val)) {
          if (k.startsWith('$')) continue;
          obj[k] = resolve(val[k], depth + 1);
        }
        return obj;
      }
      cache.set(v, val);
      return val;
    }
    if (Array.isArray(v)) return v.map(x => resolve(x, depth + 1));
    if (v && typeof v === 'object') {
      const obj: any = {};
      for (const k of Object.keys(v)) {
        if (k.startsWith('$')) continue;
        obj[k] = resolve(v[k], depth + 1);
      }
      return obj;
    }
    return v;
  };
  return resolve(0);
}

export interface LatestKomikuRelease {
  title: string;
  thumbnailUrl: string;
  detailUrl: string;
  type: 'Manga' | 'Manhwa' | 'Manhua';
  latestChapter: string;
  concept: string;
  shortDescription: string;
  additionalInfo: string;
}

function mapComicItem(item: any): LatestKomikuRelease | null {
  if (!item || !item.slug || !item.title) return null;
  const thumb =
    item.thumbnail?.variants?.w640 ||
    item.thumbnail?.variants?.w600 ||
    item.thumbnail?.variants?.w400 ||
    item.thumbnail?.url ||
    item.thumbnail?.src ||
    '';
  const typeRaw = String(item?.type?.name || item?.type || '').toLowerCase();
  const type: LatestKomikuRelease['type'] = typeRaw.includes('manhwa')
    ? 'Manhwa'
    : typeRaw.includes('manhua')
      ? 'Manhua'
      : 'Manga';
  const last = item.latest_chapter;
  const latestChapter = last?.number ? `Chapter ${last.number}` : '';
  const genres = Array.isArray(item.genres)
    ? item.genres
        .map((g: any) => g?.name)
        .filter(Boolean)
        .join(', ')
    : '';
  return {
    title: String(item.title).trim(),
    thumbnailUrl: normalizeUrl(String(thumb)),
    detailUrl: `${BASE_URL}/manga/${item.slug}`,
    type,
    latestChapter,
    concept: genres,
    shortDescription: item.synopsis || '',
    additionalInfo: item.status?.name || '',
  };
}

function collectBlockItems(block: any): any[] {
  if (!block) return [];
  const items: any[] = [];
  if (Array.isArray(block.items)) items.push(...block.items);
  if (Array.isArray(block.tabs)) {
    for (const tab of block.tabs) {
      if (Array.isArray(tab?.items)) items.push(...tab.items);
    }
  }
  return items;
}

export async function getLatestKomikuReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  if (page > 1) {
    try {
      const root = await fetchSvelteData('/pustaka', `page=${page}`, signal);
      const items: any[] = root?.listing?.items || root?.items || [];
      return items.map(mapComicItem).filter((x): x is LatestKomikuRelease => Boolean(x));
    } catch {
      return [];
    }
  }
  const root = await fetchSvelteData('/', '', signal);
  const blocks = root?.home?.blocks || {};
  const block = blocks['latest-updates'] || blocks['new-comics'] || blocks.featured;
  const list = collectBlockItems(block)
    .map(mapComicItem)
    .filter((x): x is LatestKomikuRelease => Boolean(x));
  return list;
}

export async function getPopularKomikuReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  if (page > 1) return [];
  const root = await fetchSvelteData('/ranking', '', signal);
  const items: any[] = root?.ranking?.items || [];
  return items
    .map((entry: any) => mapComicItem(entry?.comic || entry))
    .filter((x): x is LatestKomikuRelease => Boolean(x));
}

export async function getManhwaKomikuReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  if (page > 1) return [];
  const root = await fetchSvelteData('/', '', signal);
  const blocks = root?.home?.blocks || {};
  const list = collectBlockItems(blocks['latest-updates'] || blocks['new-comics'])
    .map(mapComicItem)
    .filter((x): x is LatestKomikuRelease => Boolean(x));
  return list;
}

export async function getKomikuByGenre(
  genre: string,
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  try {
    const root = await fetchSvelteData(`/genre/${genre}`, `page=${page}`, signal);
    const items: any[] = root?.listing?.items || root?.items || [];
    return items.map(mapComicItem).filter((x): x is LatestKomikuRelease => Boolean(x));
  } catch {
    return [];
  }
}

export interface KomikuDetail {
  title: string;
  indonesianTitle: string;
  type: 'Manga' | 'Manhwa' | 'Manhua' | 'Data tidak tersedia';
  author: string;
  status: 'Ongoing' | 'End' | 'Data tidak tersedia';
  minAge: string;
  concept: string;
  readingDirection: string;
  headerImageUrl: string;
  thumbnailUrl: string;
  genres: string[];
  synopsis: string;
  chapters: {
    chapter: string;
    chapterUrl: string;
    releaseDate: string;
    views: string;
  }[];
}

export async function getKomikuDetailFromUrl(
  url: string,
  signal?: AbortSignal,
): Promise<KomikuDetail> {
  const normalized = normalizeUrl(url);
  const data = await fetchHtml(normalized, signal);
  const $ = cheerio.load(data);

  const titleRaw =
    $('#comic-title').text().trim() ||
    $('h1').first().text().trim() ||
    $('title').text().split(/[-|]/)[0].trim() ||
    'Data tidak tersedia';
  const title = he.decode(titleRaw.replace(/^Komik\s+/i, '').trim());
  const indonesianTitle =
    $('[data-alt-titles]').attr('data-alt-titles') || $('[data-alt-titles]').text().trim() || '';
  const thumbnailUrl =
    $('meta[property="og:image"]').attr('content') ||
    $('[data-comic-cover] img, .comic-cover img, .cover img').first().attr('src') ||
    '';
  const headerImageUrl =
    $('[data-comic-cover] img, .comic-cover img, .cover img').first().attr('src') || thumbnailUrl;
  const synopsis =
    $('[data-summary-text]').text().trim() ||
    $('#summary-title').parent().find('p').first().text().trim() ||
    $('meta[name="description"]').attr('content') ||
    '';
  const statusRaw = $('a[href^="/status/"]').first().text().trim();
  const status: KomikuDetail['status'] = /end|tamat|completed/i.test(statusRaw)
    ? 'End'
    : statusRaw
      ? 'Ongoing'
      : 'Data tidak tersedia';
  const genres: string[] = [];
  $('a[href^="/genre/"]').each((_i, el) => {
    const g = $(el).text().trim();
    if (g && !genres.includes(g)) genres.push(g);
  });
  const typeText =
    $('a[href^="/tipe/"], [data-comic-type]').first().text().trim().toLowerCase() || '';
  const type: KomikuDetail['type'] = typeText.includes('manhwa')
    ? 'Manhwa'
    : typeText.includes('manhua')
      ? 'Manhua'
      : typeText.includes('manga')
        ? 'Manga'
        : 'Data tidak tersedia';

  const chapters: KomikuDetail['chapters'] = [];
  const seen = new Set<string>();
  $('a[href*="/chapter-"]').each((_i, el) => {
    const href = $(el).attr('href') || '';
    if (!/\/manga\/[^/]+\/chapter-[^/?#]+/i.test(href)) return;
    const full = normalizeUrl(href);
    if (seen.has(full)) return;
    seen.add(full);
    const chapter =
      $(el).find('.visit, .chapternum').first().text().trim() ||
      $(el).text().replace(/\s+/g, ' ').trim() ||
      'Chapter';
    const timeEl = $(el).find('time').first();
    const releaseDate =
      timeEl.attr('title') || timeEl.attr('datetime') || timeEl.text().trim() || '';
    chapters.push({
      chapter: chapter.startsWith('Chapter') ? chapter : `Chapter ${chapter}`,
      chapterUrl: full,
      releaseDate,
      views: '',
    });
  });

  return {
    title,
    indonesianTitle,
    type,
    author: 'Data tidak tersedia',
    status,
    minAge:
      $('[data-age-rating]').attr('data-age-rating') ||
      ($('body').text().includes('18+') ? '18+' : ''),
    concept: genres.join(', '),
    readingDirection: type === 'Manga' ? 'Right to Left' : 'Top to Bottom',
    headerImageUrl: normalizeUrl(headerImageUrl),
    thumbnailUrl: normalizeUrl(thumbnailUrl),
    genres,
    synopsis,
    chapters,
  };
}

export interface KomikuReading {
  title: string;
  chapter: string;
  thumbnailUrl: string;
  releaseDate: string;
  comicImages: string[];
  nextChapter: string | undefined;
  prevChapter: string | undefined;
}

export async function getKomikuReading(url: string, signal?: AbortSignal): Promise<KomikuReading> {
  const normalized = normalizeUrl(url);
  const data = await fetchHtml(normalized, signal);
  const $ = cheerio.load(data);

  const rawTitle =
    $('meta[property="og:title"]').attr('content') ||
    $('h1').first().text().trim() ||
    $('title').text().trim();
  const titleMatch = rawTitle.match(/^(.*?)\s+(Chapter\s*\d+(?:\.\d+)?)\b/i);
  const title = (titleMatch?.[1] || rawTitle).replace(/\s*[-|]\s*Komiku.*$/i, '').trim();
  let chapter = titleMatch?.[2] || '';
  if (!chapter) {
    const slug = normalized.split('/').pop() || '';
    const m = slug.match(/chapter-(\d+(?:[.-]\d+)?)/i);
    chapter = m ? `Chapter ${m[1].replace('-', '.')}` : 'Chapter';
  }
  const thumbnailUrl = $('meta[property="og:image"]').attr('content') || '';

  const comicImages: string[] = [];
  const seen = new Set<string>();
  const addImage = (raw: string) => {
    let src = (raw || '').trim();
    if (!src) return;
    if (src.startsWith('//')) src = 'https:' + src;
    if (!src.startsWith('http')) return;
    if (!seen.has(src)) {
      seen.add(src);
      comicImages.push(src);
    }
  };

  // New Komiku (SvelteKit) menaruh daftar halaman di objek `pages:{...pages:[{src:"..."}]}`.
  const pagesUniq = data.match(/https?:\/\/img\.mangaku\.top\/[^"'\\\s]+/g) || [];
  for (const u of pagesUniq) addImage(u);
  if (comicImages.length === 0) {
    $('img').each((_i, el) => {
      const src = $(el).attr('data-src') || $(el).attr('src') || '';
      if (src.includes('img.mangaku.top') || src.includes('image.komiku.to')) addImage(src);
    });
  }

  // Prev/next chapter
  const chapterLinks: { num: number; url: string }[] = [];
  const linkRe = /href="(\/manga\/[^/]+\/chapter-(\d+(?:[.-]\d+)?))"/g;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(data))) {
    chapterLinks.push({
      num: Number(lm[2].replace('-', '.')),
      url: `${BASE_URL}${lm[1]}`,
    });
  }
  const currentNum = Number((chapter.match(/Chapter\s*(\d+(?:\.\d+)?)/i) || [])[1] || 0);
  const uniqLinks = Array.from(new Map(chapterLinks.map(x => [x.num, x])).values());
  let prevChapter: string | undefined;
  let nextChapter: string | undefined;
  if (Number.isFinite(currentNum) && currentNum > 0) {
    const prev = uniqLinks.filter(x => x.num < currentNum).sort((a, b) => b.num - a.num)[0];
    const next = uniqLinks.filter(x => x.num > currentNum).sort((a, b) => a.num - b.num)[0];
    prevChapter = prev?.url;
    nextChapter = next?.url;
  }

  return {
    title,
    chapter,
    thumbnailUrl: normalizeUrl(thumbnailUrl),
    releaseDate: $('time').attr('datetime') || $('time').first().text().trim() || '',
    comicImages,
    nextChapter,
    prevChapter,
  };
}

export interface KomikuSearch {
  title: string;
  thumbnailUrl: string;
  detailUrl: string;
  type: 'Manga' | 'Manhwa' | 'Manhua';
  latestChapter: string;
  concept: string;
  additionalInfo: string;
}

export async function komikuSearch(query: string, signal?: AbortSignal): Promise<KomikuSearch[]> {
  try {
    const root = await fetchSvelteData('/search', `q=${encodeURIComponent(query)}`, signal);
    const items: any[] = root?.result?.items || [];
    return items
      .map(mapComicItem)
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map(x => ({
        title: x.title,
        thumbnailUrl: x.thumbnailUrl,
        detailUrl: x.detailUrl,
        type: x.type,
        latestChapter: x.latestChapter,
        concept: x.concept,
        additionalInfo: x.additionalInfo,
      }));
  } catch {
    return [];
  }
}

export async function getKomikuDetailUrlFromChapter(
  url: string,
  _signal?: AbortSignal,
): Promise<string | null> {
  const normalized = normalizeUrl(url);
  const path = normalized.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0];
  const segs = path.split('/').filter(Boolean);
  if (segs[0] === 'manga' && segs[1]) {
    return `${BASE_URL}/manga/${segs[1]}`;
  }
  return normalized;
}
