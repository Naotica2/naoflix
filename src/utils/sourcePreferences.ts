import { DatabaseManager } from './DatabaseManager';

export type AnimeSourceId = 'otakudesu' | 'nimegami' | 'animelovers';
export type ComicSourceId =
  | 'komiku'
  | 'mynimeku'
  | 'bacakomik'
  | 'shinigami'
  | 'komikindo'
  | 'luvyaa'
  | 'komikcast';

export const ANIME_SOURCE_LABELS: Record<AnimeSourceId, string> = {
  otakudesu: 'Otakudesu',
  nimegami: 'Nimegami',
  animelovers: 'Anime Lovers v3',
};

export const COMIC_SOURCE_LABELS: Record<ComicSourceId, string> = {
  komiku: 'Komiku',
  mynimeku: 'MyNimeku',
  bacakomik: 'Bacakomik',
  shinigami: 'Shinigami',
  komikindo: 'Komikindo',
  luvyaa: 'Luvyaa',
  komikcast: 'Komikcast',
};

export interface SourcePreference {
  id: string;
  isActive: boolean;
}

const COMIC_SOURCE_IDS = [
  'komiku',
  'mynimeku',
  'bacakomik',
  'shinigami',
  'komikindo',
  'luvyaa',
  'komikcast',
];

const ANIME_SOURCE_IDS: AnimeSourceId[] = ['otakudesu', 'nimegami', 'animelovers'];

const DEFAULT_PREFS: SourcePreference[] = [
  { id: 'komiku', isActive: true },
  { id: 'mynimeku', isActive: false },
  { id: 'bacakomik', isActive: false },
  { id: 'shinigami', isActive: false },
  { id: 'komikindo', isActive: false },
  { id: 'luvyaa', isActive: false },
  { id: 'komikcast', isActive: false },
  { id: 'otakudesu', isActive: true },
  { id: 'nimegami', isActive: false },
  { id: 'animelovers', isActive: false },
  { id: 'lk21', isActive: true },
];

function enforceSingleActiveGroup(
  prefs: SourcePreference[],
  groupIds: readonly string[],
  fallbackId: string,
) {
  let activeFound = false;
  for (const pref of prefs) {
    if (!groupIds.includes(pref.id)) continue;
    if (pref.isActive) {
      if (activeFound) {
        pref.isActive = false;
      } else {
        activeFound = true;
      }
    }
  }
  if (!activeFound) {
    const idx = prefs.findIndex(p => p.id === fallbackId);
    if (idx >= 0) prefs[idx] = { ...prefs[idx], isActive: true };
  }
}

let cachedPrefs: SourcePreference[] | null = null;
let sourceVersion = 0;

export function getSourceVersion(): number {
  return sourceVersion;
}

export async function getSourcePreferences(): Promise<SourcePreference[]> {
  if (cachedPrefs) return cachedPrefs;

  const saved = await DatabaseManager.get('extensionPreferences');
  if (saved) {
    try {
      const parsed: SourcePreference[] = JSON.parse(saved);
      const merged = DEFAULT_PREFS.map(def => {
        if (def.id === 'lk21') return { ...def, isActive: true };
        const found = parsed.find(
          p => p.id === def.id || (def.id === 'komikcast' && p.id === 'voratoon'),
        );
        return found ? { ...def, isActive: found.isActive } : def;
      });

      // Strict enforcement: only 1 source can be active per category
      enforceSingleActiveGroup(merged, COMIC_SOURCE_IDS, 'komiku');
      enforceSingleActiveGroup(merged, ANIME_SOURCE_IDS, 'otakudesu');
      cachedPrefs = merged;
    } catch {
      cachedPrefs = DEFAULT_PREFS;
    }
  } else {
    cachedPrefs = DEFAULT_PREFS;
  }
  return cachedPrefs;
}

export function isSourceActive(prefs: SourcePreference[], sourceId: string): boolean {
  const found = prefs.find(p => p.id === sourceId);
  return found ? found.isActive : true;
}

export function invalidateSourceCache() {
  cachedPrefs = null;
  sourceVersion += 1;
}

export async function getActiveAnimeSource(): Promise<AnimeSourceId> {
  const prefs = await getSourcePreferences();
  for (const id of ANIME_SOURCE_IDS) {
    if (isSourceActive(prefs, id)) return id;
  }
  return 'otakudesu';
}

export async function getActiveFilmSource(): Promise<'lk21'> {
  return 'lk21';
}

export async function getActiveDonghuaSource(): Promise<'anichin'> {
  return 'anichin';
}

export async function isLuvyaaHideAdult(): Promise<boolean> {
  const val = await DatabaseManager.get('luvyaa_hide_adult');
  return val === 'true';
}

export function isLuvyaaHideAdultSync(): boolean {
  try {
    const val = DatabaseManager.getSync('luvyaa_hide_adult');
    return val === 'true';
  } catch {
    return false;
  }
}
