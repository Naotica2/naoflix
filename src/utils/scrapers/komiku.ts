import cheerio from 'cheerio';
import he from 'he';
import { ToastAndroid } from 'react-native';
import deviceUserAgent from '../deviceUserAgent';

export const __ALIAS = 'komiku';
export const DOMAIN = __ALIAS + '.org';
const BASE_URL = `https://${DOMAIN}`;
const API_URL = `https://api.${DOMAIN}`;

function normalizeUrl(url: string) {
  if (url === '') return url;
  return url.startsWith('http') ? url : `${BASE_URL}${url}`;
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
function parseBgeList($: ReturnType<typeof cheerio.load>): LatestKomikuRelease[] {
  const list = $('div.bge');
  return list
    .map((_i, el) => {
      const listItem = $(el);
      const title = listItem.find('div.kan h3').text().trim();
      const imgEl = listItem.find('img').first();
      const thumbnailUrl = imgEl.attr('data-src') || imgEl.attr('src') || '';
      const detailUrl = listItem.find('a').attr('href') || '';
      const type = (listItem.find('div.tpe1_inf b').text().trim() ||
        'Manga') as LatestKomikuRelease['type'];
      const latestChapter = listItem.find('div.new1').eq(1).find('span').eq(1).text().trim();
      const concept = listItem.find('div.tpe1_inf').clone().find('b').remove().end().text().trim();
      const shortDescription = listItem.find('div.kan p').text().trim();
      const additionalInfo = listItem.find('span.judul2').text().trim();
      return {
        title,
        thumbnailUrl: normalizeUrl(thumbnailUrl),
        detailUrl: normalizeUrl(detailUrl),
        type,
        latestChapter,
        concept,
        shortDescription,
        additionalInfo,
      };
    })
    .toArray()
    .filter(item => Boolean(item.title && item.detailUrl));
}

export async function getLatestKomikuReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  const response = await fetch(`${API_URL}/manga/page/${page}/`, {
    headers: { 'User-Agent': deviceUserAgent },
    signal,
  });
  const data = await response.text();
  const $ = cheerio.load(data);
  return parseBgeList($);
}

export async function getPopularKomikuReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  const response = await fetch(`${API_URL}/other/hot/page/${page}/`, {
    headers: { 'User-Agent': deviceUserAgent },
    signal,
  });
  const data = await response.text();
  const $ = cheerio.load(data);
  return parseBgeList($);
}

export async function getManhwaKomikuReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  const response = await fetch(`${API_URL}/manga/page/${page}/?tipe=manhwa`, {
    headers: { 'User-Agent': deviceUserAgent },
    signal,
  });
  const data = await response.text();
  const $ = cheerio.load(data);
  return parseBgeList($);
}

export async function getKomikuByGenre(
  genre: string,
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestKomikuRelease[]> {
  const response = await fetch(`${API_URL}/genre/${genre}/page/${page}/`, {
    headers: { 'User-Agent': deviceUserAgent },
    signal,
  });
  const data = await response.text();
  const $ = cheerio.load(data);
  return parseBgeList($);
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
  const response = await fetch(url, { signal, headers: { 'User-Agent': deviceUserAgent } });
  const data = await response.text();
  const $ = cheerio.load(data, {
    xmlMode: true,
    decodeEntities: false,
  });
  const tableInfo = $('table.inftable tr')
    .map((_i, el) => {
      const row = $(el).find('td');
      const key = row.eq(0).text().trim();
      const value = row.eq(1).text().trim();
      return { key, value };
    })
    .toArray();
  const titleRaw =
    tableInfo.find(item => item.key === 'Judul:' || item.key === 'Judul Komik')?.value ??
    'Data tidak tersedia';
  const title = he.decode(titleRaw);
  const indonesianTitleRaw =
    tableInfo.find(item => item.key === 'Judul Alternatif:' || item.key === 'Judul Indonesia')
      ?.value ?? 'Data tidak tersedia';
  const indonesianTitle = he.decode(indonesianTitleRaw);
  const type =
    (tableInfo.find(item => item.key === 'Tipe:' || item.key === 'Jenis Komik')
      ?.value as KomikuDetail['type']) ?? 'Data tidak tersedia';
  const author =
    tableInfo.find(item => item.key === 'Author:' || item.key === 'Pengarang')?.value ??
    'Data tidak tersedia';
  const status =
    (tableInfo.find(item => item.key === 'Status:' || item.key === 'Status')
      ?.value as KomikuDetail['status']) ?? 'Data tidak tersedia';
  const minAge =
    tableInfo.find(item => item.key === 'Rating:' || item.key === 'Umur Pembaca')?.value ??
    'Data tidak tersedia';
  const concept =
    tableInfo.find(item => item.key === 'Tema:' || item.key === 'Konsep Cerita')?.value ??
    'Data tidak tersedia';
  const readingDirection =
    tableInfo.find(item => item.key === 'Cara Baca:' || item.key === 'Cara Baca')?.value ??
    'Data tidak tersedia';
  const headerImageUrl = data.match(/url\((.*?)\)/)?.[1] ?? '';
  const thumbnailUrl = $('.ims > img').attr('src') ?? '';
  const genres = $('ul.genre > li')
    .map((_i, el) => $(el).text().trim())
    .toArray();
  const synopsis = $('section#Sinopsis > p').text().trim();
  const allChapterElements = $('table#Daftar_Chapter tr:has(td)').toArray();
  const batchSize = 150;
  const chapters = [];
  for (let i = 0; i < allChapterElements.length; i += batchSize) {
    if (signal?.aborted) break;
    const batch = allChapterElements.slice(i, i + batchSize);
    const batchResults = batch.map(el => {
      const td = $(el);
      const judulseries = td.find('.judulseries');
      const chapterUrl = judulseries.find('a').attr('href');
      return {
        chapter: judulseries.text().trim(),
        chapterUrl: normalizeUrl(chapterUrl ?? ''),
        releaseDate: td.find('.tanggalseries').text().trim(),
        views: td.find('.pembaca > i').text().trim(),
      };
    });
    chapters.push(...batchResults);
    await new Promise(resolve => setTimeout(resolve, 10));
  }

  if (signal?.aborted) throw new Error('canceled');

  return {
    title,
    indonesianTitle,
    type,
    author,
    status,
    minAge,
    concept,
    readingDirection,
    headerImageUrl,
    thumbnailUrl,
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
  const response = await fetch(url, { signal, headers: { 'User-Agent': deviceUserAgent } });
  const data = await response.text();
  const $ = cheerio.load(data, {
    xmlMode: true,
    decodeEntities: false,
  });
  const titleRaw = $('header > h1').text().trim() || 'Data tidak tersedia';
  const title = he.decode(titleRaw);
  let chapter = $('div[data-chapter-title]').attr('data-chapter-title')?.trim() || '';
  if (!chapter) {
    const chapFromTitle = title.match(/(?:Chapter|Ch\.?)\s*\d+(?:[.,]\d+)?/i);
    const chapFromUrl = url.match(/chapter[-/](\d+(?:[-.]\d+)?)/i);
    if (chapFromTitle) {
      chapter = chapFromTitle[0]
        .replace(/^ch\.?\s*/i, 'Chapter ')
        .replace(',', '.')
        .trim();
    } else if (chapFromUrl?.[1]) {
      chapter = `Chapter ${chapFromUrl[1].replace('-', '.')}`;
    } else {
      chapter = 'Data tidak tersedia';
    }
  }
  let thumbnailUrl = data.split("data[5] = '")[1]?.split("'")[0];
  if (!thumbnailUrl) {
    const coverUrl = data
      .split('const data = [')[1]
      ?.split('];')[0]
      ?.split(',')
      .filter(a => a.trim() !== '')
      .at(-1)
      ?.trim()
      ?.replace(new RegExp('\'|"', 'g'), '');
    if (!coverUrl) {
      thumbnailUrl = data
        .split('thumbnail: "')[1]
        ?.split('"')[0]
        ?.replace(new RegExp('\\\\', 'g'), '');
      if (!thumbnailUrl) {
        ToastAndroid.show('Gagal mendapatkan url thumbnail', ToastAndroid.SHORT);
        thumbnailUrl = '';
      }
    } else thumbnailUrl = coverUrl;
  }
  const releaseDate = $('time[property="datePublished"]').text().trim() || 'Data tidak tersedia';
  const comicImages = $('img.klazy, img.ww, div#Baca_Komik img')
    .map((_i, el) => {
      return $(el).attr('src');
    })
    .toArray();
  const nextChapter = normalizeUrl(
    $('a[aria-label="Next"]').attr('href') ??
      $('svg[data-icon="caret-right"]').parent().attr('href') ??
      $('svg.fa-caret-right').closest('a').attr('href') ??
      '',
  );
  const prevChapter = normalizeUrl(
    $('a[aria-label="Prev"]').attr('href') ??
      $('svg[data-icon="caret-left"]').parent().attr('href') ??
      $('svg.fa-caret-left').closest('a').attr('href') ??
      '',
  );

  return {
    title,
    chapter,
    thumbnailUrl,
    releaseDate,
    comicImages,
    nextChapter: nextChapter === '' ? undefined : nextChapter,
    prevChapter: prevChapter === '' ? undefined : prevChapter,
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
  const response = await fetch(`${API_URL}/?post_type=manga&s=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': deviceUserAgent },
    signal,
  });
  const data = await response.text();
  const $ = cheerio.load(data);
  const list = $('div.bge');
  return list
    .map((i, el) => {
      const listItem = $(el);
      const title = listItem.find('div.kan h3').text().trim();
      const thumbnailUrl = listItem.find('img').attr('src') || '';
      const detailUrl = listItem.find('a').attr('href') || '';
      const type = listItem.find('div.tpe1_inf b').text().trim() as KomikuSearch['type'];
      const latestChapter = listItem.find('div.new1').eq(1).find('span').eq(1).text().trim();
      const concept = listItem.find('div.tpe1_inf').clone().find('b').remove().end().text().trim();
      const additionalInfo = listItem.find('div.kan p').text().trim();
      return {
        title,
        thumbnailUrl: normalizeUrl(thumbnailUrl),
        detailUrl: normalizeUrl(detailUrl),
        type,
        latestChapter,
        concept,
        additionalInfo,
      };
    })
    .toArray();
}

export async function getKomikuDetailUrlFromChapter(
  url: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const initialPath = url.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0];
  const initialSegs = initialPath.split('/').filter(Boolean);
  if (
    initialSegs.length === 2 &&
    initialSegs[0].toLowerCase() === 'manga' &&
    !['page', 'hot', 'genre', 'genres', 'populer'].includes(initialSegs[1].toLowerCase())
  ) {
    return `${BASE_URL}/manga/${initialSegs[1]}/`;
  }
  const response = await fetch(normalizeUrl(url), {
    signal,
    headers: { 'User-Agent': deviceUserAgent },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  const $ = cheerio.load(html);
  const candidates: string[] = [];
  $(
    '.nxpr a[href*="/manga/"], #Breadcrumb a[href*="/manga/"], .breadcrumb a[href*="/manga/"], a[title*="Daftar Chapter"][href*="/manga/"], a[href*="/manga/"]',
  ).each((_i, el) => {
    const href = $(el).attr('href');
    if (href) candidates.push(href);
  });

  for (const href of candidates) {
    const path = href.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0];
    const segs = path.split('/').filter(Boolean);
    if (
      segs.length === 2 &&
      segs[0].toLowerCase() === 'manga' &&
      !['page', 'hot', 'genre', 'genres', 'populer'].includes(segs[1].toLowerCase())
    ) {
      return `${BASE_URL}/manga/${segs[1]}/`;
    }
  }
  return null;
}
