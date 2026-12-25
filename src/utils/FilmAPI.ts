import { getActiveFilmSource } from './sourcePreferences';
import * as lk21 from './scrapers/lk21';
import { FilmSearchItem, FilmSeason, FilmStream } from '../types/film';
import { cachedRequest } from './requestCache';

export class FilmAPI {
  /** Search films by keyword on the active source. */
  static async search(
    keyword: string,
    page: number = 0,
    _signal?: AbortSignal,
  ): Promise<{ items: FilmSearchItem[]; totalCount: number; hasMore: boolean }> {
    const source = await getActiveFilmSource();
    const q = keyword.trim();
    if (source !== 'lk21' || !q) {
      return { items: [], totalCount: 0, hasMore: false };
    }
    return cachedRequest(`film:search:${source}:${q.toLowerCase()}:${page}`, 45_000, () =>
      lk21.searchFilm(q, page),
    );
  }

  /** Fetch trending films on the active source. */
  static async getTrending(page: number = 0, _signal?: AbortSignal): Promise<FilmSearchItem[]> {
    const source = await getActiveFilmSource();
    if (source !== 'lk21') return [];
    return cachedRequest(`film:trending:${source}:${page}`, 60_000, async () => {
      try {
        return await lk21.getTrending(page);
      } catch (err) {
        console.warn('FilmAPI: lk21 getTrending error', err);
        return [];
      }
    });
  }

  /** Fetch stream/iframe URLs; requires the item's origin `source`. */
  static async getPlayStreams(
    source: string,
    subjectId: string,
    detailPath: string,
    season?: number,
    episode?: number,
    signal?: AbortSignal,
  ): Promise<FilmStream[]> {
    if (source === 'lk21') {
      return lk21.getPlayStreams(subjectId, detailPath, season, episode, signal);
    }

    return [];
  }

  /** Fetch season metadata for TV series. */
  static async getSeasonInfo(
    source: string,
    subjectId: string,
    detailPath: string,
    signal?: AbortSignal,
  ): Promise<FilmSeason[]> {
    if (source !== 'lk21') return [];
    return cachedRequest(`film:season:${source}:${subjectId}:${detailPath}`, 5 * 60_000, () =>
      lk21.getSeasonInfo(subjectId, detailPath, signal),
    );
  }

  /** Fetch film details (e.g., synopsis when omitted from search). */
  static async getFilmDetails(
    source: string,
    subjectId: string,
    detailPath: string,
    _signal?: AbortSignal,
  ): Promise<{ description: string } | null> {
    if (source !== 'lk21') return null;
    return cachedRequest(`film:detail:${source}:${subjectId}:${detailPath}`, 10 * 60_000, () =>
      lk21.getFilmDetails(subjectId, detailPath),
    );
  }
}
