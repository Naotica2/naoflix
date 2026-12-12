export type GenreBucket = 'all' | 'popular' | 'action' | 'story' | 'other';

export interface GenreVisualMeta {
  icon: string;
  accent: string;
  tintLight: string;
  tintDark: string;
  bucket: Exclude<GenreBucket, 'all'>;
}

const DEFAULT_PALETTE: Omit<GenreVisualMeta, 'icon' | 'bucket'>[] = [
  { accent: '#3b82f6', tintLight: '#eff6ff', tintDark: 'rgba(59, 130, 246, 0.16)' },
  { accent: '#8b5cf6', tintLight: '#f5f3ff', tintDark: 'rgba(139, 92, 246, 0.16)' },
  { accent: '#ec4899', tintLight: '#fdf2f8', tintDark: 'rgba(236, 72, 153, 0.16)' },
  { accent: '#10b981', tintLight: '#ecfdf5', tintDark: 'rgba(16, 185, 129, 0.16)' },
  { accent: '#f59e0b', tintLight: '#fffbeb', tintDark: 'rgba(245, 158, 11, 0.16)' },
  { accent: '#06b6d4', tintLight: '#ecfeff', tintDark: 'rgba(6, 182, 212, 0.16)' },
  { accent: '#ef4444', tintLight: '#fef2f2', tintDark: 'rgba(239, 68, 68, 0.16)' },
];

const GENRE_RULES: Record<string, GenreVisualMeta> = {
  action: {
    icon: 'local-fire-department',
    accent: '#ef4444',
    tintLight: '#fef2f2',
    tintDark: 'rgba(239, 68, 68, 0.18)',
    bucket: 'popular',
  },
  adventure: {
    icon: 'explore',
    accent: '#0ea5e9',
    tintLight: '#f0f9ff',
    tintDark: 'rgba(14, 165, 233, 0.18)',
    bucket: 'action',
  },
  comedy: {
    icon: 'sentiment-very-satisfied',
    accent: '#f59e0b',
    tintLight: '#fffbeb',
    tintDark: 'rgba(245, 158, 11, 0.18)',
    bucket: 'popular',
  },
  fantasy: {
    icon: 'auto-awesome',
    accent: '#8b5cf6',
    tintLight: '#f5f3ff',
    tintDark: 'rgba(139, 92, 246, 0.18)',
    bucket: 'popular',
  },
  isekai: {
    icon: 'flight-takeoff',
    accent: '#6366f1',
    tintLight: '#eef2ff',
    tintDark: 'rgba(99, 102, 241, 0.18)',
    bucket: 'popular',
  },
  romance: {
    icon: 'favorite',
    accent: '#ec4899',
    tintLight: '#fdf2f8',
    tintDark: 'rgba(236, 72, 153, 0.18)',
    bucket: 'popular',
  },
  'slice-of-life': {
    icon: 'local-cafe',
    accent: '#10b981',
    tintLight: '#ecfdf5',
    tintDark: 'rgba(16, 185, 129, 0.18)',
    bucket: 'popular',
  },
  drama: {
    icon: 'theater-comedy',
    accent: '#f43f5e',
    tintLight: '#fff1f2',
    tintDark: 'rgba(244, 63, 94, 0.18)',
    bucket: 'story',
  },
  school: {
    icon: 'school',
    accent: '#3b82f6',
    tintLight: '#eff6ff',
    tintDark: 'rgba(59, 130, 246, 0.18)',
    bucket: 'story',
  },
  'school-life': {
    icon: 'school',
    accent: '#3b82f6',
    tintLight: '#eff6ff',
    tintDark: 'rgba(59, 130, 246, 0.18)',
    bucket: 'story',
  },
  'sci-fi': {
    icon: 'rocket-launch',
    accent: '#06b6d4',
    tintLight: '#ecfeff',
    tintDark: 'rgba(6, 182, 212, 0.18)',
    bucket: 'action',
  },
  mecha: {
    icon: 'smart-toy',
    accent: '#64748b',
    tintLight: '#f8fafc',
    tintDark: 'rgba(100, 116, 139, 0.22)',
    bucket: 'action',
  },
  'martial-arts': {
    icon: 'sports-martial-arts',
    accent: '#f97316',
    tintLight: '#fff7ed',
    tintDark: 'rgba(249, 115, 22, 0.18)',
    bucket: 'action',
  },
  cultivation: {
    icon: 'bolt',
    accent: '#eab308',
    tintLight: '#fefce8',
    tintDark: 'rgba(234, 179, 8, 0.18)',
    bucket: 'action',
  },
  reincarnation: {
    icon: 'auto-awesome',
    accent: '#a855f7',
    tintLight: '#faf5ff',
    tintDark: 'rgba(168, 85, 247, 0.18)',
    bucket: 'action',
  },
  magic: {
    icon: 'auto-awesome',
    accent: '#9333ea',
    tintLight: '#faf5ff',
    tintDark: 'rgba(147, 51, 234, 0.18)',
    bucket: 'action',
  },
  supernatural: {
    icon: 'nights-stay',
    accent: '#6366f1',
    tintLight: '#eef2ff',
    tintDark: 'rgba(99, 102, 241, 0.18)',
    bucket: 'action',
  },
  'super-power': {
    icon: 'bolt',
    accent: '#f59e0b',
    tintLight: '#fffbeb',
    tintDark: 'rgba(245, 158, 11, 0.18)',
    bucket: 'action',
  },
  demons: {
    icon: 'nights-stay',
    accent: '#dc2626',
    tintLight: '#fef2f2',
    tintDark: 'rgba(220, 38, 38, 0.18)',
    bucket: 'action',
  },
  military: {
    icon: 'military-tech',
    accent: '#22c55e',
    tintLight: '#f0fdf4',
    tintDark: 'rgba(34, 197, 94, 0.18)',
    bucket: 'action',
  },
  samurai: {
    icon: 'shield',
    accent: '#b91c1c',
    tintLight: '#fef2f2',
    tintDark: 'rgba(185, 28, 28, 0.18)',
    bucket: 'action',
  },
  horror: {
    icon: 'dark-mode',
    accent: '#e11d48',
    tintLight: '#fff1f2',
    tintDark: 'rgba(225, 29, 72, 0.18)',
    bucket: 'story',
  },
  mystery: {
    icon: 'visibility',
    accent: '#4f46e5',
    tintLight: '#eef2ff',
    tintDark: 'rgba(79, 70, 229, 0.18)',
    bucket: 'story',
  },
  psychological: {
    icon: 'psychology',
    accent: '#7c3aed',
    tintLight: '#f5f3ff',
    tintDark: 'rgba(124, 58, 237, 0.18)',
    bucket: 'story',
  },
  thriller: {
    icon: 'warning',
    accent: '#ea580c',
    tintLight: '#fff7ed',
    tintDark: 'rgba(234, 88, 12, 0.18)',
    bucket: 'story',
  },
  suspense: {
    icon: 'visibility',
    accent: '#f97316',
    tintLight: '#fff7ed',
    tintDark: 'rgba(249, 115, 22, 0.18)',
    bucket: 'story',
  },
  tragedy: {
    icon: 'bloodtype',
    accent: '#be123c',
    tintLight: '#fff1f2',
    tintDark: 'rgba(190, 18, 60, 0.18)',
    bucket: 'story',
  },
  historical: {
    icon: 'history-edu',
    accent: '#d97706',
    tintLight: '#fffbeb',
    tintDark: 'rgba(217, 119, 6, 0.18)',
    bucket: 'story',
  },
  music: {
    icon: 'music-note',
    accent: '#db2777',
    tintLight: '#fdf2f8',
    tintDark: 'rgba(219, 39, 119, 0.18)',
    bucket: 'story',
  },
  sports: {
    icon: 'sports-basketball',
    accent: '#16a34a',
    tintLight: '#f0fdf4',
    tintDark: 'rgba(22, 163, 74, 0.18)',
    bucket: 'other',
  },
  game: {
    icon: 'sports-esports',
    accent: '#2563eb',
    tintLight: '#eff6ff',
    tintDark: 'rgba(37, 99, 235, 0.18)',
    bucket: 'other',
  },
  space: {
    icon: 'public',
    accent: '#0284c7',
    tintLight: '#f0f9ff',
    tintDark: 'rgba(2, 132, 199, 0.18)',
    bucket: 'other',
  },
  gourmet: {
    icon: 'restaurant',
    accent: '#ea580c',
    tintLight: '#fff7ed',
    tintDark: 'rgba(234, 88, 12, 0.18)',
    bucket: 'other',
  },
  shounen: {
    icon: 'emoji-events',
    accent: '#2563eb',
    tintLight: '#eff6ff',
    tintDark: 'rgba(37, 99, 235, 0.18)',
    bucket: 'popular',
  },
  shoujo: {
    icon: 'sunny',
    accent: '#ec4899',
    tintLight: '#fdf2f8',
    tintDark: 'rgba(236, 72, 153, 0.18)',
    bucket: 'story',
  },
  seinen: {
    icon: 'shield',
    accent: '#475569',
    tintLight: '#f8fafc',
    tintDark: 'rgba(71, 85, 105, 0.22)',
    bucket: 'story',
  },
  josei: {
    icon: 'groups',
    accent: '#d946ef',
    tintLight: '#fdf4ff',
    tintDark: 'rgba(217, 70, 239, 0.18)',
    bucket: 'story',
  },
  vampire: {
    icon: 'bloodtype',
    accent: '#991b1b',
    tintLight: '#fef2f2',
    tintDark: 'rgba(153, 27, 27, 0.2)',
    bucket: 'other',
  },
  gore: {
    icon: 'warning',
    accent: '#b91c1c',
    tintLight: '#fef2f2',
    tintDark: 'rgba(185, 28, 28, 0.2)',
    bucket: 'other',
  },
  mythology: {
    icon: 'castle',
    accent: '#7c3aed',
    tintLight: '#f5f3ff',
    tintDark: 'rgba(124, 58, 237, 0.18)',
    bucket: 'action',
  },
  harem: {
    icon: 'groups',
    accent: '#e11d48',
    tintLight: '#fff1f2',
    tintDark: 'rgba(225, 29, 72, 0.16)',
    bucket: 'other',
  },
  ecchi: {
    icon: 'whatshot',
    accent: '#f43f5e',
    tintLight: '#fff1f2',
    tintDark: 'rgba(244, 63, 94, 0.16)',
    bucket: 'other',
  },
  'award-winning': {
    icon: 'star',
    accent: '#d97706',
    tintLight: '#fffbeb',
    tintDark: 'rgba(217, 119, 6, 0.18)',
    bucket: 'popular',
  },
};

const POPULAR_GENRE_FALLBACK = new Set([
  'action',
  'comedy',
  'fantasy',
  'isekai',
  'romance',
  'slice-of-life',
  'shounen',
  'adventure',
]);

function normalizeGenreKey(nameOrSlug: string): string {
  return String(nameOrSlug || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\s+/g, '-');
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) % 0x7fffffff;
  }
  return Math.abs(hash);
}

export function getGenreVisualMeta(name: string, slug: string): GenreVisualMeta {
  const slugKey = normalizeGenreKey(slug);
  const nameKey = normalizeGenreKey(name);

  const exact = GENRE_RULES[slugKey] || GENRE_RULES[nameKey];
  if (exact) return exact;

  const palette = DEFAULT_PALETTE[hashString(slugKey || nameKey) % DEFAULT_PALETTE.length];
  const bucket: Exclude<GenreBucket, 'all'> = POPULAR_GENRE_FALLBACK.has(slugKey)
    ? 'popular'
    : 'other';

  return {
    icon: 'category',
    accent: palette.accent,
    tintLight: palette.tintLight,
    tintDark: palette.tintDark,
    bucket,
  };
}
