import CryptoJS from 'crypto-js';
import {
  AniDetail,
  AniDetailEpsList,
  AniStreaming,
  AnimeSchedule,
  CarouselItem,
  EpisodeBaruHome,
  NewAnimeList,
  SearchAnime,
  SearchAnimeList,
  listAnimeTypeList,
} from '../../types/anime';
import cleanSynopsis from '../cleanSynopsis';
import { runBilingualAnimeSearch } from '../animeSearchAliases';
import deviceUserAgent from '../deviceUserAgent';

export const __ALIAS = 'animelovers';
export const BASE_URL = 'https://api.animeverse.id/api/v1';
export const LEGACY_BASE_URL = 'https://apps.animekita.org/api/v1.2.5';

const V2_PASSPHRASE = 'TIR9cVnmr1rxOqtGIztdGy2UX704PbZ2EHoJAhyeojolU3IZxZ4YEaPQcawSXvLq';
const HKDF_INFO = 'anilovers-enc-session-v3';
const CACHE_TTL_SHORT = 5 * 60 * 1000;
const CACHE_TTL_LONG = 60 * 60 * 1000;

interface EncSession {
  sessionId: string;
  passphrase: string;
  expiresAt: number;
}

let activeSession: EncSession | null = null;
let sessionPromise: Promise<EncSession> | null = null;

const memoryCache = new Map<string, { data: any; expiry: number }>();

interface CachedSeriesMeta {
  seriesId: string;
  slug: string;
  title: string;
  thumbnailUrl: string;
  episodeList: AniDetailEpsList[];
  expiry: number;
}

const seriesMetaCache = new Map<string, CachedSeriesMeta>();
const seriesEpisodesCache = new Map<string, { items: any[]; expiry: number }>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiry) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache<T>(key: string, data: T, ttl: number = CACHE_TTL_SHORT): void {
  memoryCache.set(key, { data, expiry: Date.now() + ttl });
}

// ============================================================================
// Pure-JS X25519 + HKDF-SHA256 + OpenSSL Salted__ AES-256-CBC (Hermes-safe)
// ============================================================================
/* eslint-disable no-bitwise */

const CURVE_P = (1n << 255n) - 19n;
const CURVE_A24 = 121665n;

let prngState0 = BigInt(Date.now()) ^ 0x9e3779b97f4a7c15n || 1n;
let prngState1 = (BigInt(Math.floor(Math.random() * 0xffffffff)) << 32n) ^ 0xbf58476d1ce4e5b9n;

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  const gCrypto = (globalThis as any)?.crypto;
  if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
    gCrypto.getRandomValues(out);
    return out;
  }
  prngState0 ^= BigInt(Date.now());
  for (let i = 0; i < length; i++) {
    let s1 = prngState0;
    const s0 = prngState1;
    prngState0 = s0;
    s1 ^= (s1 << 23n) & ((1n << 64n) - 1n);
    s1 ^= s1 >> 17n;
    s1 ^= s0;
    s1 ^= s0 >> 26n;
    prngState1 = s1;
    const mixed = Number((prngState0 + prngState1) & 0xffn) ^ Math.floor(Math.random() * 256);
    out[i] = mixed & 0xff;
  }
  return out;
}

function modP(a: bigint): bigint {
  const r = a % CURVE_P;
  return r >= 0n ? r : r + CURVE_P;
}

function powP(base: bigint, exp: bigint): bigint {
  let res = 1n;
  let b = modP(base);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) res = (res * b) % CURVE_P;
    b = (b * b) % CURVE_P;
    e >>= 1n;
  }
  return res;
}

function decodeLittleEndian(bytes: Uint8Array): bigint {
  let res = 0n;
  for (let i = 31; i >= 0; i--) {
    res = (res << 8n) | BigInt(bytes[i]);
  }
  return res;
}

function encodeLittleEndian(n: bigint): Uint8Array {
  const out = new Uint8Array(32);
  let v = modP(n);
  for (let i = 0; i < 32; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function clampScalar(kBytes: Uint8Array): Uint8Array {
  const k = new Uint8Array(kBytes);
  k[0] &= 248;
  k[31] &= 127;
  k[31] |= 64;
  return k;
}

function x25519(scalarBytes: Uint8Array, uCoordBytes: Uint8Array): Uint8Array {
  const k = decodeLittleEndian(clampScalar(scalarBytes));
  const uMasked = new Uint8Array(uCoordBytes);
  uMasked[31] &= 127;
  const u = decodeLittleEndian(uMasked);

  let x1 = u;
  let x2 = 1n;
  let z2 = 0n;
  let x3 = u;
  let z3 = 1n;
  let swap = 0n;

  for (let t = 254n; t >= 0n; t--) {
    const kt = (k >> t) & 1n;
    swap ^= kt;
    if (swap) {
      [x2, x3] = [x3, x2];
      [z2, z3] = [z3, z2];
    }
    swap = kt;

    const A = modP(x2 + z2);
    const AA = modP(A * A);
    const B = modP(x2 - z2);
    const BB = modP(B * B);
    const E = modP(AA - BB);
    const C = modP(x3 + z3);
    const D = modP(x3 - z3);
    const DA = modP(D * A);
    const CB = modP(C * B);
    const x3p = modP(DA + CB);
    x3 = modP(x3p * x3p);
    const z3p = modP(DA - CB);
    z3 = modP(x1 * modP(z3p * z3p));
    x2 = modP(AA * BB);
    z2 = modP(E * modP(AA + modP(CURVE_A24 * E)));
  }

  if (swap) {
    [x2, x3] = [x3, x2];
    [z2, z3] = [z3, z2];
  }

  return encodeLittleEndian(modP(x2 * powP(z2, CURVE_P - 2n)));
}

function x25519Base(privBytes: Uint8Array): Uint8Array {
  const u9 = new Uint8Array(32);
  u9[0] = 9;
  return x25519(privBytes, u9);
}

function bytesToWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  const words: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    words[i >>> 2] = (words[i >>> 2] || 0) | (bytes[i] << (24 - (i % 4) * 8));
  }
  return CryptoJS.lib.WordArray.create(words, bytes.length);
}

function wordArrayToBytes(wa: CryptoJS.lib.WordArray): Uint8Array {
  const len = wa.sigBytes;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = (wa.words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff;
  }
  return out;
}

function hkdfSha256(
  ikmBytes: Uint8Array,
  saltBytes: Uint8Array,
  infoStr: string,
  length: number = 32,
): Uint8Array {
  const ikmWa = bytesToWordArray(ikmBytes);
  const saltWa = bytesToWordArray(saltBytes);
  const prk = CryptoJS.HmacSHA256(ikmWa, saltWa);
  const infoBytes = wordArrayToBytes(CryptoJS.enc.Utf8.parse(infoStr));
  const blocks = Math.ceil(length / 32);
  const okm = new Uint8Array(blocks * 32);
  let prev: Uint8Array = new Uint8Array(0);

  for (let i = 1; i <= blocks; i++) {
    const input = new Uint8Array(prev.length + infoBytes.length + 1);
    input.set(prev, 0);
    input.set(infoBytes, prev.length);
    input[prev.length + infoBytes.length] = i;
    const t = wordArrayToBytes(CryptoJS.HmacSHA256(bytesToWordArray(input), prk));
    okm.set(t, (i - 1) * 32);
    prev = t;
  }
  return okm.subarray(0, length);
}
/* eslint-enable no-bitwise */

function evpKeyIv(
  passphrase: string,
  saltWa: CryptoJS.lib.WordArray,
): { key: CryptoJS.lib.WordArray; iv: CryptoJS.lib.WordArray } {
  const passWa = CryptoJS.enc.Utf8.parse(passphrase);
  let acc = CryptoJS.lib.WordArray.create();
  let prev = CryptoJS.lib.WordArray.create();
  while (acc.sigBytes < 48) {
    const chunkInput = prev.clone().concat(passWa).concat(saltWa);
    prev = CryptoJS.MD5(chunkInput);
    acc = acc.concat(prev);
  }
  const bytes = wordArrayToBytes(acc);
  return {
    key: bytesToWordArray(bytes.subarray(0, 32)),
    iv: bytesToWordArray(bytes.subarray(32, 48)),
  };
}

function encryptPayload(passphrase: string, plaintext: string): string {
  const saltBytes = randomBytes(8);
  const saltWa = bytesToWordArray(saltBytes);
  const { key, iv } = evpKeyIv(passphrase, saltWa);
  const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(plaintext), key, { iv });
  const header = CryptoJS.enc.Latin1.parse('Salted__');
  return header.concat(saltWa).concat(encrypted.ciphertext).toString(CryptoJS.enc.Base64);
}

function decryptPayload(passphrase: string, payload: string): string | null {
  try {
    const rawWa = CryptoJS.enc.Base64.parse(String(payload).trim());
    const rawBytes = wordArrayToBytes(rawWa);
    if (rawBytes.length < 32) return null;
    const magic = String.fromCharCode(...rawBytes.subarray(0, 8));
    if (magic !== 'Salted__') return null;

    const saltWa = bytesToWordArray(rawBytes.subarray(8, 16));
    const ctWa = bytesToWordArray(rawBytes.subarray(16));
    const { key, iv } = evpKeyIv(passphrase, saltWa);
    const decrypted = CryptoJS.AES.decrypt({ ciphertext: ctWa } as any, key, { iv });
    const text = decrypted.toString(CryptoJS.enc.Utf8);
    return text || null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs?: number; externalSignal?: AbortSignal },
): Promise<Response> {
  const { timeoutMs = 15000, externalSignal, ...init } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new Error('canceled');
    }
    externalSignal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError' || String(err?.message || '').includes('Aborted')) {
      throw new Error('canceled');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

async function createSession(signal?: AbortSignal): Promise<EncSession> {
  const privBytes = randomBytes(32);
  const clientPub = x25519Base(privBytes);
  const clientPubB64 = CryptoJS.enc.Base64.stringify(bytesToWordArray(clientPub));

  const res = await fetchWithTimeout(`${BASE_URL}/auth/handshake`, {
    method: 'POST',
    headers: {
      'User-Agent': deviceUserAgent,
      'X-Enc-Ver': '2',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: encryptPayload(V2_PASSPHRASE, JSON.stringify({ client_public_key: clientPubB64 })),
    timeoutMs: 15000,
    externalSignal: signal,
  });

  const text = await res.text();
  const plain = decryptPayload(V2_PASSPHRASE, text);
  let handshake: any = null;
  try {
    handshake = JSON.parse(plain ?? text);
  } catch {
    throw new Error(`Handshake Anime Lovers gagal (HTTP ${res.status}).`);
  }

  if (!handshake?.success || !handshake?.data?.session_id || !handshake?.data?.server_public_key) {
    throw new Error(
      handshake?.error?.message || handshake?.message || 'Handshake Anime Lovers gagal.',
    );
  }

  const { session_id, server_public_key, expires_at } = handshake.data;
  const serverPub = wordArrayToBytes(CryptoJS.enc.Base64.parse(server_public_key));
  const shared = x25519(privBytes, serverPub);
  const fullSalt = new Uint8Array(clientPub.length + serverPub.length);
  fullSalt.set(clientPub, 0);
  fullSalt.set(serverPub, clientPub.length);
  const derivedKey = hkdfSha256(shared, fullSalt, HKDF_INFO, 32);

  return {
    sessionId: String(session_id),
    passphrase: CryptoJS.enc.Base64.stringify(bytesToWordArray(derivedKey)),
    expiresAt: (Number(expires_at) || Math.floor(Date.now() / 1000) + 86400) * 1000,
  };
}

async function getSession(force: boolean = false, signal?: AbortSignal): Promise<EncSession> {
  if (!force && activeSession && activeSession.expiresAt - Date.now() > 120000) {
    return activeSession;
  }
  if (!force && sessionPromise) {
    return sessionPromise;
  }
  sessionPromise = (async () => {
    try {
      const sess = await createSession(signal);
      activeSession = sess;
      return sess;
    } finally {
      sessionPromise = null;
    }
  })();
  return sessionPromise;
}

async function requestEncrypted<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: any; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const { method = 'GET', body, timeoutMs = 15000, signal } = options;

  const execOnce = async (sess: EncSession) => {
    const headers: Record<string, string> = {
      'User-Agent': deviceUserAgent,
      Accept: 'application/json',
      'X-Enc-Ver': '3',
      'X-Enc-Session': sess.sessionId,
    };
    let encBody: string | undefined;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      encBody = encryptPayload(sess.passphrase, JSON.stringify(body));
    }
    const res = await fetchWithTimeout(`${BASE_URL}${path}`, {
      method,
      headers,
      body: encBody,
      timeoutMs,
      externalSignal: signal,
    });
    const text = await res.text();
    const plain = decryptPayload(sess.passphrase, text);
    let parsed: any = null;
    try {
      parsed = JSON.parse(plain ?? text);
    } catch {
      parsed = null;
    }
    return { status: res.status, parsed };
  };

  let sess = await getSession(false, signal);
  let { status, parsed } = await execOnce(sess);

  if (status === 428 || parsed?.error?.code === 'ENC_SESSION_REQUIRED') {
    activeSession = null;
    sess = await getSession(true, signal);
    ({ status, parsed } = await execOnce(sess));
  }

  if (!parsed) {
    throw new Error(`Respons Anime Lovers tidak valid (HTTP ${status}).`);
  }
  if (parsed.success === false) {
    throw new Error(parsed?.error?.message || parsed?.message || `API Error ${status}`);
  }
  return parsed.data as T;
}

// ============================================================================
// Normalization & Mapping Helpers
// ============================================================================

function normalizeSlug(slugOrUrl: string): string {
  let clean = (slugOrUrl || '').trim();
  if (clean.startsWith('animelovers://detail/')) {
    clean = clean.slice('animelovers://detail/'.length);
  } else if (clean.startsWith('animelovers://ep/')) {
    clean = clean.slice('animelovers://ep/'.length).split('/')[0];
  } else if (clean.startsWith('al-detail-')) {
    clean = clean.slice('al-detail-'.length);
  } else if (clean.startsWith('al-stream::')) {
    clean = clean.split('::')[2] || '';
  } else if (/^https?:\/\//i.test(clean)) {
    clean = clean.replace(/^https?:\/\/[^/]+\//i, '');
  }
  return clean
    .replace(/^\/+|\/+$/g, '')
    .split('?')[0]
    .split('#')[0];
}

function formatEpisodeTitle(rawCh: string): string {
  const ch = String(rawCh || '').trim();
  if (!ch) return 'Episode 1';
  if (/^(?:episode|ep|ova|ona|movie|film|sp)/i.test(ch)) {
    return ch.replace(/^ep\.?\s+/i, 'Episode ');
  }
  return `Episode ${ch}`;
}

function extractNumericOrder(chStr: string): number {
  const m = String(chStr || '').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : Number.MAX_SAFE_INTEGER;
}

function formatUnixWibTime(updatedSec?: number): string | undefined {
  if (!updatedSec || typeof updatedSec !== 'number') return undefined;
  const wib = new Date(updatedSec * 1000 + 7 * 3600 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatEpisodeDate(rawTimeUpdate?: string | number): string {
  if (!rawTimeUpdate) return '';
  const str = String(rawTimeUpdate).trim();
  if (/^\d{9,13}$/.test(str)) {
    const ts = str.length > 10 ? Number(str) : Number(str) * 1000;
    if (!Number.isNaN(ts) && ts > 0) {
      return new Date(ts).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return str;
}

function resolveProviderName(provideId: number, url: string): string {
  if (provideId === 871 || /animekita\.org|animeverse\.id/i.test(url)) {
    return 'AnimeKita Official CDN';
  }
  if (provideId === 11 || provideId === 99 || /pixeldrain\.com/i.test(url)) {
    return 'Pixeldrain Mirror';
  }
  return `Server #${provideId}`;
}

function getProviderPriority(provideId: number, url: string): number {
  if (provideId === 871 || /animekita\.org|animeverse\.id/i.test(url)) return 1;
  if (provideId === 11 || provideId === 99 || /pixeldrain\.com/i.test(url)) return 2;
  return 10;
}

const RES_ORDER: Record<string, number> = {
  '360p': 1,
  '480p': 2,
  '720p': 3,
  '1080p': 4,
  HD: 5,
};

export const ANIMELOVERS_GENRES: { name: string; slug: string }[] = [
  { name: 'Action', slug: 'action' },
  { name: 'Adult Cast', slug: 'adult-cast' },
  { name: 'Adventure', slug: 'adventure' },
  { name: 'Avant Garde', slug: 'avant-garde' },
  { name: 'Award Winning', slug: 'award-winning' },
  { name: 'Boys Love', slug: 'boys-love' },
  { name: 'Comedy', slug: 'comedy' },
  { name: 'Cultivation', slug: 'cultivation' },
  { name: 'Demons', slug: 'demons' },
  { name: 'Drama', slug: 'drama' },
  { name: 'Ecchi', slug: 'ecchi' },
  { name: 'Erotica', slug: 'erotica' },
  { name: 'Fantasy', slug: 'fantasy' },
  { name: 'Game', slug: 'game' },
  { name: 'Girls Love', slug: 'girls-love' },
  { name: 'Gore', slug: 'gore' },
  { name: 'Gourmet', slug: 'gourmet' },
  { name: 'Harem', slug: 'harem' },
  { name: 'Historical', slug: 'historical' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Isekai', slug: 'isekai' },
  { name: 'Josei', slug: 'josei' },
  { name: 'Magic', slug: 'magic' },
  { name: 'Martial Arts', slug: 'martial-arts' },
  { name: 'Mecha', slug: 'mecha' },
  { name: 'Military', slug: 'military' },
  { name: 'Music', slug: 'music' },
  { name: 'Mystery', slug: 'mystery' },
  { name: 'Mythology', slug: 'mythology' },
  { name: 'Parody', slug: 'parody' },
  { name: 'Psychological', slug: 'psychological' },
  { name: 'Reincarnation', slug: 'reincarnation' },
  { name: 'Romance', slug: 'romance' },
  { name: 'Samurai', slug: 'samurai' },
  { name: 'School', slug: 'school' },
  { name: 'Sci-Fi', slug: 'sci-fi' },
  { name: 'Seinen', slug: 'seinen' },
  { name: 'Shoujo', slug: 'shoujo' },
  { name: 'Shoujo Ai', slug: 'shoujo-ai' },
  { name: 'Shounen', slug: 'shounen' },
  { name: 'Slice of Life', slug: 'slice-of-life' },
  { name: 'Space', slug: 'space' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Super Power', slug: 'super-power' },
  { name: 'Supernatural', slug: 'supernatural' },
  { name: 'Suspense', slug: 'suspense' },
  { name: 'Thriller', slug: 'thriller' },
  { name: 'Vampire', slug: 'vampire' },
];

const GENRE_SLUG_MAP = new Map<string, string>(
  ANIMELOVERS_GENRES.flatMap(g => [
    [g.name.toLowerCase(), g.name],
    [g.slug.toLowerCase(), g.name],
  ]),
);

function normalizeGenreParam(genre: string): string {
  const raw = (genre || '').replace(/^\/+|\/+$/g, '').trim();
  return GENRE_SLUG_MAP.get(raw.toLowerCase()) || raw.replace(/-/g, ' ');
}

function mapSeriesToNewAnime(item: any): NewAnimeList {
  const slug = item?.url || String(item?.id || '');
  return {
    title: item?.judul || '',
    episode: formatEpisodeTitle(item?.last_ch || item?.status || 'Ongoing'),
    thumbnailUrl: item?.cover || '',
    streamingLink: `animelovers://detail/${slug}`,
    releaseDate: item?.last_up || item?.rilis || '',
    releaseDay: '',
  };
}

function mapSeriesToSearchItem(item: any): SearchAnimeList {
  const slug = item?.url || String(item?.id || '');
  return {
    title: item?.judul || '',
    genres: Array.isArray(item?.genre) ? item.genre : [],
    status: item?.status || 'Unknown',
    animeUrl: `animelovers://detail/${slug}`,
    thumbnailUrl: item?.cover || '',
    rating: item?.score ? String(item.score) : 'N/A',
  };
}

// ============================================================================
// Public Scraper Endpoints (AnimeAPI Contract)
// ============================================================================

export async function jadwalAnime(signal?: AbortSignal): Promise<Record<string, AnimeSchedule[]>> {
  const cacheKey = 'al_jadwal_raw';
  const cached = getCached<Record<string, AnimeSchedule[]>>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetchWithTimeout(`${LEGACY_BASE_URL}/jadwal.php`, {
      method: 'POST',
      headers: {
        'User-Agent': 'Dart/3.9 (dart:io)',
        Accept: 'application/json',
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: '{}',
      timeoutMs: 12000,
      externalSignal: signal,
    });
    const json = await res.json();
    const days = Array.isArray(json?.data) ? json.data : [];
    const byDay: Record<string, AnimeSchedule[]> = {};

    for (const dayItem of days) {
      const dayName = dayItem?.day;
      if (!dayName || !Array.isArray(dayItem.animeList)) continue;
      byDay[dayName] = dayItem.animeList.map((a: any) => ({
        title: a.anime_name || '',
        link: `animelovers://detail/${a.link || ''}`,
        thumbnailUrl: a.cover || '',
        estimatedTime: formatUnixWibTime(Number(a.updated) || 0),
      }));
    }

    if (Object.keys(byDay).length > 0) {
      setCache(cacheKey, byDay, CACHE_TTL_SHORT);
    }
    return byDay;
  } catch {
    return {};
  }
}

export async function home(signal?: AbortSignal): Promise<EpisodeBaruHome> {
  const cacheKey = 'al_v1_home';
  const cached = getCached<EpisodeBaruHome>(cacheKey);
  if (cached) return cached;

  const [ongoingList, trendingList, jadwalData] = await Promise.all([
    requestEncrypted<any[]>('/series/ongoing?page=1&limit=18', { signal }).catch(() => []),
    requestEncrypted<any[]>('/series/trending?page=1&limit=5', { signal }).catch(() => []),
    jadwalAnime(signal).catch(() => ({})),
  ]);

  const newAnime = (Array.isArray(ongoingList) ? ongoingList : []).map(mapSeriesToNewAnime);

  const carouselSource =
    Array.isArray(trendingList) && trendingList.length > 0 ? trendingList : ongoingList;
  const carousel: CarouselItem[] = (Array.isArray(carouselSource) ? carouselSource : [])
    .slice(0, 5)
    .map((item: any) => ({
      title: item?.judul || '',
      thumbnailUrl: item?.cover || '',
      streamingLink: `animelovers://detail/${item?.url || item?.id || ''}`,
    }));

  const payload: EpisodeBaruHome = {
    newAnime,
    jadwalAnime: jadwalData,
    carousel: carousel.length > 0 ? carousel : undefined,
  };

  if (newAnime.length > 0) {
    setCache(cacheKey, payload, CACHE_TTL_SHORT);
  }
  return payload;
}

export async function latestAnime(page: number = 1, signal?: AbortSignal): Promise<NewAnimeList[]> {
  const p = Math.max(1, Number(page) || 1);
  const cacheKey = `al_v1_ongoing_${p}`;
  const cached = getCached<NewAnimeList[]>(cacheKey);
  if (cached) return cached;

  const list = await requestEncrypted<any[]>(`/series/ongoing?page=${p}&limit=18`, {
    signal,
  }).catch(() => []);
  const mapped = (Array.isArray(list) ? list : []).map(mapSeriesToNewAnime);
  if (mapped.length > 0) {
    setCache(cacheKey, mapped, CACHE_TTL_SHORT);
  }
  return mapped;
}

export async function search(query: string, signal?: AbortSignal): Promise<SearchAnime> {
  const q = query.trim();
  if (!q) return { result: [] };

  const cacheKey = `al_v1_search_${q.toLowerCase()}`;
  const cached = getCached<SearchAnime>(cacheKey);
  if (cached) return cached;

  const result = await runBilingualAnimeSearch(
    q,
    async (kw, sig) => {
      const res = await requestEncrypted<any[]>(
        `/series?search=${encodeURIComponent(kw)}&limit=30`,
        { signal: sig },
      ).catch(() => []);
      return Array.isArray(res) ? res.map(mapSeriesToSearchItem) : [];
    },
    signal,
  );

  const payload: SearchAnime = { result };
  if (result.length > 0) {
    setCache(cacheKey, payload, CACHE_TTL_SHORT);
  }
  return payload;
}

export async function searchMovies(page: number = 1, signal?: AbortSignal): Promise<SearchAnime> {
  const p = Math.max(1, Number(page) || 1);
  const cacheKey = `al_v1_movies_${p}`;
  const cached = getCached<SearchAnime>(cacheKey);
  if (cached) return cached;

  const list = await requestEncrypted<any[]>(`/series/movie?page=${p}&limit=20`, { signal });
  const mapped = (Array.isArray(list) ? list : []).map(item => ({
    ...mapSeriesToSearchItem(item),
    genres: Array.isArray(item?.genre) && item.genre.length > 0 ? item.genre : ['Movie'],
  }));

  const payload: SearchAnime = { result: mapped };
  if (mapped.length > 0) {
    setCache(cacheKey, payload, CACHE_TTL_SHORT);
  }
  return payload;
}

export async function detail(slugOrUrl: string, signal?: AbortSignal): Promise<AniDetail> {
  const slugOrId = normalizeSlug(slugOrUrl);
  if (!slugOrId) {
    throw new Error('Slug anime Anime Lovers tidak valid.');
  }

  const cacheKey = `al_v1_detail_${slugOrId}`;
  const cached = getCached<AniDetail>(cacheKey);
  if (cached) return cached;

  const data = await requestEncrypted<any>(`/series/${encodeURIComponent(slugOrId)}`, { signal });
  if (!data || !data.judul) {
    throw new Error(`Anime "${slugOrId}" tidak ditemukan di Anime Lovers v3.`);
  }

  const canonicalSlug = data.url || slugOrId;
  const seriesId = String(data.id || canonicalSlug);
  const rawEpisodes: any[] = Array.isArray(data.episodes) ? data.episodes : [];

  const episodeList: AniDetailEpsList[] = rawEpisodes.map((ep: any) => {
    const epNum = String(ep.episode ?? ep.indexEps ?? '1');
    const epPostUrl = String(ep.url || ep.id || epNum);
    const epThumb = ep.thumbnail || ep.thumb || ep.cover || ep.image || ep.poster || '';
    return {
      title: formatEpisodeTitle(epNum),
      link: `animelovers://ep/${canonicalSlug}/${encodeURIComponent(epPostUrl)}/${encodeURIComponent(epNum)}`,
      releaseDate: formatEpisodeDate(ep.time_update || ep.time),
      ...(typeof epThumb === 'string' && epThumb ? { thumbnail: epThumb } : {}),
    };
  });

  if (episodeList.length > 1) {
    const firstOrder = extractNumericOrder(episodeList[0].title);
    const lastOrder = extractNumericOrder(episodeList[episodeList.length - 1].title);
    if (firstOrder > lastOrder) {
      episodeList.reverse();
    }
  }

  const synopsisRaw = typeof data.sinopsis === 'string' ? data.sinopsis.replace(/\r\n/g, '\n') : '';
  const yearMatch = String(data.rilis || '').match(/\b(19\d\d|20\d\d)\b/);
  const releaseYear = yearMatch ? yearMatch[1] : String(data.rilis || '');
  const totalCount = episodeList.length || Number(data.total_episode) || 0;

  const result: AniDetail = {
    type: 'animeDetail',
    title: data.judul,
    genres: Array.isArray(data.genre) ? data.genre : [],
    synopsis: cleanSynopsis(synopsisRaw),
    detailOnly: false,
    episodeList,
    epsTotal: totalCount > 0 ? `${totalCount} Eps` : '?',
    minutesPerEp: String(data.type || '')
      .toLowerCase()
      .includes('movie')
      ? 'Movie'
      : '24 min',
    thumbnailUrl: data.cover || '',
    alternativeTitle: data.titleAlt?.romaji || data.titleAlt?.english || '',
    rating: data.score ? String(data.score) : 'N/A',
    releaseYear,
    status: data.status || 'Unknown',
    studio: data.studio || '',
    animeType: data.type || 'TV',
  };

  const metaEntry: CachedSeriesMeta = {
    seriesId,
    slug: canonicalSlug,
    title: result.title,
    thumbnailUrl: result.thumbnailUrl,
    episodeList,
    expiry: Date.now() + CACHE_TTL_LONG,
  };
  seriesMetaCache.set(canonicalSlug, metaEntry);
  if (slugOrId !== canonicalSlug) seriesMetaCache.set(slugOrId, metaEntry);

  setCache(cacheKey, result, CACHE_TTL_SHORT);
  if (canonicalSlug !== slugOrId)
    setCache(`al_v1_detail_${canonicalSlug}`, result, CACHE_TTL_SHORT);
  return result;
}

async function getSeriesEpisodesWithStreams(
  seriesId: string,
  signal?: AbortSignal,
): Promise<any[]> {
  const cached = seriesEpisodesCache.get(seriesId);
  if (cached && Date.now() < cached.expiry) {
    return cached.items;
  }
  const eps = await requestEncrypted<any[]>(`/episodes?series_id=${encodeURIComponent(seriesId)}`, {
    timeoutMs: 20000,
    signal,
  });
  const list = Array.isArray(eps) ? eps : [];
  if (list.length > 0) {
    seriesEpisodesCache.set(seriesId, { items: list, expiry: Date.now() + CACHE_TTL_SHORT });
  }
  return list;
}

export async function streaming(
  urlOrLink: string,
  signal?: AbortSignal,
  targetResolution?: string,
): Promise<AniStreaming> {
  let slug = '';
  let postId = '';
  let epNum = '1';

  const trimmed = (urlOrLink || '').trim();
  if (trimmed.startsWith('animelovers://ep/')) {
    const parts = trimmed.slice('animelovers://ep/'.length).split('/');
    slug = normalizeSlug(parts[0] || '');
    postId = decodeURIComponent(parts[1] || '');
    epNum = decodeURIComponent(parts[2] || '1');
  } else if (trimmed.startsWith('al-stream::')) {
    const parts = trimmed.slice('al-stream::'.length).split('::');
    postId = parts[0] || '';
    slug = normalizeSlug(parts[1] || '');
  } else {
    slug = normalizeSlug(trimmed);
  }

  if (!postId || !slug) {
    throw new Error('Link episode Anime Lovers tidak valid.');
  }

  let meta = seriesMetaCache.get(slug);
  if (!meta || Date.now() > meta.expiry) {
    await detail(`animelovers://detail/${slug}`, signal).catch(() => null);
    meta = seriesMetaCache.get(slug);
  }

  let epObj: any = null;
  if (meta?.seriesId) {
    const allEps = await getSeriesEpisodesWithStreams(meta.seriesId, signal).catch(() => []);
    epObj =
      allEps.find(e => String(e.url || '') === postId || String(e.id || '') === postId) ||
      allEps.find(e => String(e.episode ?? '') === epNum || String(e.indexEps ?? '') === epNum) ||
      null;
  }

  if (!epObj || !Array.isArray(epObj.stream) || epObj.stream.length === 0) {
    const lookup = await requestEncrypted<any>(
      `/episodes/lookup?url=${encodeURIComponent(postId)}`,
      { signal },
    ).catch(() => null);
    if (lookup?.stream?.length) {
      epObj = lookup;
    }
  }

  const streamGroups: any[] = Array.isArray(epObj?.stream) ? epObj.stream : [];
  if (streamGroups.length === 0) {
    throw new Error('Stream episode tidak tersedia di Anime Lovers v3.');
  }

  const sortedGroups = [...streamGroups].sort(
    (a, b) => (RES_ORDER[a?.reso] || 99) - (RES_ORDER[b?.reso] || 99),
  );

  const resolutionRaw: { resolution: string; dataContent: string }[] = [];
  const downloadOptions: { resolution: string; server: string; url: string }[] = [];

  for (const grp of sortedGroups) {
    const reso = String(grp?.reso || '360p');
    const videoList: any[] = Array.isArray(grp?.video_data) ? grp.video_data : [];
    const validServers = videoList
      .filter(s => typeof s?.data === 'string' && s.data.trim().length > 0)
      .sort(
        (a, b) =>
          getProviderPriority(Number(a.provide), a.data) -
          getProviderPriority(Number(b.provide), b.data),
      );

    if (validServers.length === 0) continue;

    resolutionRaw.push({
      resolution: reso,
      dataContent: `direct_url::${validServers[0].data}`,
    });

    for (const s of validServers) {
      downloadOptions.push({
        resolution: reso,
        server: resolveProviderName(Number(s.provide), s.data),
        url: s.data,
      });
    }
  }

  if (resolutionRaw.length === 0) {
    throw new Error('Tidak ada tautan MP4 yang valid pada episode ini.');
  }

  const desiredRes = targetResolution || '360p';
  const activeRes =
    resolutionRaw.find(r => r.resolution === desiredRes || r.resolution.includes(desiredRes)) ||
    resolutionRaw[0];
  const streamingLink = activeRes.dataContent.replace('direct_url::', '');

  let previous: string | undefined;
  let next: string | undefined;
  let matchedEpTitle = formatEpisodeTitle(epNum);

  if (meta?.episodeList?.length) {
    const idx = meta.episodeList.findIndex(
      e =>
        e.link === trimmed ||
        e.link.includes(`/${encodeURIComponent(postId)}/`) ||
        e.link.endsWith(`/${encodeURIComponent(epNum)}`),
    );
    if (idx !== -1) {
      matchedEpTitle = meta.episodeList[idx].title;
      if (idx > 0) previous = meta.episodeList[idx - 1].link;
      if (idx < meta.episodeList.length - 1) next = meta.episodeList[idx + 1].link;
    }
  }

  const canonicalSlug = meta?.slug || slug;
  const fullTitle = meta?.title ? `${meta.title} ${matchedEpTitle}` : matchedEpTitle;

  return {
    type: 'animeStreaming',
    title: fullTitle,
    streamingLink,
    streamingType: 'raw',
    headers: {
      'User-Agent': deviceUserAgent,
    },
    downloadLink: streamingLink,
    downloadOptions,
    isHls: false,
    resolution: activeRes.resolution,
    resolutionRaw,
    thumbnailUrl: meta?.thumbnailUrl || epObj?.thumbnail || '',
    episodeData: {
      previous,
      animeDetail: `animelovers://detail/${canonicalSlug}`,
      next,
    },
    reqNonceAction: '',
    reqResolutionWithNonceAction: '',
  };
}

export async function getResolution(requestData: string): Promise<string | undefined> {
  const raw = requestData.trim();
  if (raw.startsWith('direct_url::')) return raw.slice('direct_url::'.length);
  if (raw.startsWith('embed_url::')) return raw.slice('embed_url::'.length);
  if (raw.startsWith('animelovers::')) return raw.slice('animelovers::'.length);
  return raw || undefined;
}

export async function getAllGenres(): Promise<{ name: string; slug: string }[]> {
  return ANIMELOVERS_GENRES;
}

export async function getAnimeByGenre(
  genre: string,
  page: number = 1,
  signal?: AbortSignal,
): Promise<NewAnimeList[]> {
  const normalizedGenre = normalizeGenreParam(genre);
  if (!normalizedGenre) return [];

  const p = Math.max(1, Number(page) || 1);
  const cacheKey = `al_v1_genre_${normalizedGenre.toLowerCase()}_${p}`;
  const cached = getCached<NewAnimeList[]>(cacheKey);
  if (cached) return cached;

  try {
    const list = await requestEncrypted<any[]>(
      `/series?genre=${encodeURIComponent(normalizedGenre)}&page=${p}&limit=24`,
      { signal },
    );
    const mapped = (Array.isArray(list) ? list : []).map(mapSeriesToNewAnime);
    if (mapped.length > 0) {
      setCache(cacheKey, mapped, CACHE_TTL_SHORT);
    }
    return mapped;
  } catch {
    return [];
  }
}

export async function listAnime(
  signal?: AbortSignal,
  streamingCallback?: (data: listAnimeTypeList[]) => void,
): Promise<listAnimeTypeList[]> {
  const cacheKey = 'al_v1_anime_list';
  const cached = getCached<listAnimeTypeList[]>(cacheKey);
  if (cached) {
    streamingCallback?.(cached);
    return cached;
  }

  try {
    const list = await requestEncrypted<any[]>('/anime-list', {
      timeoutMs: 25000,
      signal,
    });
    const items: listAnimeTypeList[] = [];
    for (const entry of Array.isArray(list) ? list : []) {
      const slug = entry?.url || entry?.id;
      if (!entry?.judul || !slug) continue;
      items.push({
        title: entry.judul,
        streamingLink: `animelovers://detail/${slug}`,
      });
    }

    if (items.length > 0) {
      streamingCallback?.(items);
      setCache(cacheKey, items, CACHE_TTL_LONG);
    }
    return items;
  } catch {
    return [];
  }
}
