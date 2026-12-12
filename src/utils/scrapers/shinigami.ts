export const __ALIAS = 'shinigami';

import {
  ComicsDetail,
  ComicsReading,
  ComicsSearch,
  LatestComicsRelease,
} from './comicsv2';

const SHINIGAMI_API = 'https://api.shinigami.io';
const SHINIGAMI_ORIGIN = 'https://s1.shinigami.mx';
const PAGE_LIMIT = 24;

interface ApiResponse {
  data: any;
  meta?: {
    has_next?: boolean;
    next_cursor?: string;
    limit?: number;
    offset?: number;
  };
}

async function apiRequest(path: string, signal?: AbortSignal): Promise<ApiResponse | null> {
  try {
    const res = await fetch(`${SHINIGAMI_API}${path}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        Accept: 'application/json',
        Origin: SHINIGAMI_ORIGIN,
        Referer: `${SHINIGAMI_ORIGIN}/`,
      },
      signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.retcode !== 0) throw new Error(json.message || 'API error');
    return { data: json.data || null, meta: json.meta };
  } catch (error) {
    console.error(`[Shinigami] Error fetching ${path}:`, error);
    return null;
  }
}

async function apiGet(path: string, signal?: AbortSignal): Promise<any> {
  const res = await apiRequest(path, signal);
  return res?.data ?? null;
}

function mapMangaItem(item: any): LatestComicsRelease {
  return {
    title: item.title || '',
    detailUrl: `shinigami://detail/${item.manga_id || ''}`,
    type: (item.taxonomy?.Format?.[0]?.name || 'Manhwa') as 'Manga' | 'Manhwa' | 'Manhua',
    latestChapter: item.latest_chapter_number?.toString() || '',
    thumbnailUrl: item.cover_portrait_url || item.cover_image_url || '',
    concept: '',
    shortDescription: item.description ? item.description.substring(0, 80) : '',
    additionalInfo: item.country_id || '',
  };
}

export async function getLatestComicsReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestComicsRelease[]> {
  const offset = Math.max(0, (page - 1) * PAGE_LIMIT);
  const data = await apiGet(
    `/v1/manga/list?type=project&limit=${PAGE_LIMIT}&offset=${offset}&is_update=true&sort=latest&sort_order=desc`,
    signal,
  );
  if (!Array.isArray(data)) return [];

  return data.map(mapMangaItem);
}

export async function getPopularComicsReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestComicsRelease[]> {
  const cursor = page > 1 ? `&cursor=${(page - 1) * PAGE_LIMIT}` : '';
  const data = await apiGet(
    `/v1/manga/top?filter=daily&limit=${PAGE_LIMIT}${cursor}`,
    signal,
  );
  if (!Array.isArray(data)) return [];

  return data.map(mapMangaItem);
}

export async function getManhwaComicsReleases(
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestComicsRelease[]> {
  const offset = Math.max(0, (page - 1) * PAGE_LIMIT);
  const data = await apiGet(
    `/v1/manga/list?format=manhwa&limit=${PAGE_LIMIT}&offset=${offset}&sort=latest&sort_order=desc`,
    signal,
  );
  if (!Array.isArray(data)) return [];

  return data.map(mapMangaItem);
}

export async function getComicsSearch(
  query: string,
  page: number = 1,
  signal?: AbortSignal,
): Promise<ComicsSearch[]> {
  const offset = Math.max(0, (page - 1) * PAGE_LIMIT);
  const data = await apiGet(
    `/v1/manga/list?q=${encodeURIComponent(query)}&limit=${PAGE_LIMIT}&offset=${offset}&sort=latest&sort_order=desc`,
    signal,
  );
  if (!Array.isArray(data)) return [];

  return data.map((item: any) => ({
    ...mapMangaItem(item),
    shortDescription: '',
    source: 'Shinigami',
  }));
}

export async function getComicsDetail(
  mangaIdRaw: string,
  signal?: AbortSignal,
): Promise<ComicsDetail> {
  const mangaId = mangaIdRaw.replace('shinigami://detail/', '');
  if (!mangaId) throw new Error('Invalid shinigami detail URL');

  const [detailData, chaptersData] = await Promise.all([
    apiGet(`/v1/manga/detail/${mangaId}`, signal),
    fetchAllChapters(mangaId, signal),
  ]);

  if (!detailData) throw new Error('Failed to fetch detail');

  const genres = detailData.taxonomy?.Genre?.map((g: any) => g.name) || [];

  return {
    title: detailData.title || '',
    indonesianTitle: detailData.alternative_title || '',
    type: (detailData.taxonomy?.Format?.[0]?.name || 'Manhwa') as 'Manga' | 'Manhwa' | 'Manhua' | 'Data tidak tersedia',
    author: detailData.taxonomy?.Author?.[0]?.name || 'Unknown',
    status: detailData.status === 1 ? 'Ongoing' : detailData.status === 2 ? 'End' : 'Data tidak tersedia',
    minAge: '',
    concept: '',
    readingDirection: '',
    headerImageUrl: detailData.cover_image_url || '',
    thumbnailUrl: detailData.cover_portrait_url || detailData.cover_image_url || '',
    genres,
    synopsis: detailData.description || '',
    chapters: chaptersData,
  };
}

async function fetchAllChapters(
  mangaId: string,
  signal?: AbortSignal,
): Promise<{ chapter: string; chapterUrl: string; releaseDate: string; views: string }[]> {
  const allChapters: any[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  while (true) {
    if (signal?.aborted) break;
    const cursorParam = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
    const res = await apiRequest(
      `/v1/chapter/${mangaId}/list?limit=2000&sort_by=chapter_number&sort_order=asc${cursorParam}`,
      signal,
    );
    const data = res?.data;
    if (!Array.isArray(data) || data.length === 0) break;
    allChapters.push(...data);

    const nextCursor = res?.meta?.has_next ? res?.meta?.next_cursor : undefined;
    if (!nextCursor || seenCursors.has(nextCursor)) break;
    seenCursors.add(nextCursor);
    cursor = nextCursor;
    await new Promise(resolve => setTimeout(resolve, 150));
  }

  return allChapters.reverse().map((ch: any) => ({
    chapter: `Chapter ${ch.chapter_number || ''}${ch.chapter_title ? ` - ${ch.chapter_title}` : ''}`,
    chapterUrl: `shinigami://chapter/${ch.chapter_id || ''}`,
    releaseDate: ch.release_date || '',
    views: ch.view_count?.toString() || '',
  }));
}

export async function getComicsByGenre(
  genre: string,
  page: number = 1,
  signal?: AbortSignal,
): Promise<LatestComicsRelease[]> {
  const genreSlug = genre.toLowerCase().replace(/\s+/g, '-');
  const offset = Math.max(0, (page - 1) * PAGE_LIMIT);
  const data = await apiGet(
    `/v1/manga/list?limit=${PAGE_LIMIT}&offset=${offset}&genre=${encodeURIComponent(genreSlug)}&sort=latest&sort_order=desc`,
    signal,
  );
  if (!Array.isArray(data)) return [];

  return data.map(mapMangaItem);
}

export async function getComicsReading(
  chapterIdRaw: string,
  signal?: AbortSignal,
): Promise<ComicsReading> {
  const chapterId = chapterIdRaw.replace('shinigami://chapter/', '');
  if (!chapterId) throw new Error('Invalid chapter URL');

  const data = await apiGet(`/v1/chapter/detail/${chapterId}`, signal);
  if (!data) throw new Error('Failed to fetch chapter images');

  const baseUrl = data.base_url || '';
  const chapterPath = data.chapter?.path || '';
  const imageFiles: string[] = data.chapter?.data || [];

  const comicImages = imageFiles.map((file: string) => `${baseUrl}${chapterPath}${file}`);

  let nextChapter: string | undefined;
  let prevChapter: string | undefined;
  const mangaId = data.manga_id;
  if (mangaId) {
    try {
      const chapters = await fetchAllChapters(String(mangaId), signal);
      const currentIdx = chapters.findIndex(
        ch => ch.chapterUrl === `shinigami://chapter/${chapterId}`,
      );
      if (currentIdx >= 0) {
        if (currentIdx > 0) {
          nextChapter = chapters[currentIdx - 1].chapterUrl;
        }
        if (currentIdx < chapters.length - 1) {
          prevChapter = chapters[currentIdx + 1].chapterUrl;
        }
      }
    } catch (e) {
    }
  }

  return {
    title: `Chapter ${data.chapter_number || ''}${data.chapter_title ? ` - ${data.chapter_title}` : ''}`,
    chapter: data.chapter_number?.toString() || '',
    thumbnailUrl: data.thumbnail_image_url || comicImages[0] || '',
    releaseDate: '',
    comicImages,
    nextChapter,
    prevChapter,
  };
}

export async function getShinigamiDetailUrlFromChapter(
  chapterIdRaw: string,
  signal?: AbortSignal,
): Promise<string | null> {
  if (chapterIdRaw.startsWith('shinigami://detail/')) {
    return chapterIdRaw;
  }
  const chapterId = chapterIdRaw.replace('shinigami://chapter/', '').trim();
  if (!chapterId) return null;

  const data = await apiGet(`/v1/chapter/detail/${chapterId}`, signal);
  if (data?.manga_id) {
    return `shinigami://detail/${data.manga_id}`;
  }
  return null;
}
