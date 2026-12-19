import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import type { ReadableStream as NodeWebReadableStream } from 'stream/web';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  applySyncEvent,
  createInitialRoomState,
  normalizeRoomCode,
  type RoomListener,
  type SyncRoomState,
} from './src/sync/syncLogic.ts';
import { CATALOG_TRACKS, STARTER_JAMS } from './src/data/tracks.ts';
import {
  buildCuratedLanguagePlaylist,
  cleanTrackTitleForLyrics,
  filterSimilarTracks,
  isAllowedAudioStreamUrl,
  isValidAudiusTrackId,
  mapAudiusPlaylist,
  mapAudiusTrack,
  parseSyncedLyrics,
  sortTracksByPopularity,
  type AudiusApiPlaylist,
  type AudiusApiTrack,
  type GlobalDeckSearchResult,
  type LyricsResponse,
  type PlaylistCollection,
  type Track,
  type TrackDetailsResponse,
} from './src/audio/mixLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const JAMS_FILE = path.join(DATA_DIR, 'jams.json');

interface ItunesResult {
  trackId: number;
  artistName: string;
  trackName: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
}

interface PresetQuery {
  term: string;
  country: string;
  language: string;
  limit?: number;
}

interface LanguageConfig {
  label: string;
  genreLabel: string;
  albumTitle: string;
  albumSubtitle: string;
  queries: PresetQuery[];
}

const LANGUAGE_CONFIGS: Record<string, LanguageConfig> = {
  all: {
    label: 'All Languages & Genres',
    genreLabel: 'Trending Mix',
    albumTitle: 'Global & Indian All-Time Hits',
    albumSubtitle: 'Most-played full-length songs across India & worldwide',
    queries: [
      { term: 'arijit singh', country: 'IN', language: 'Hindi', limit: 6 },
      { term: 'diljit dosanjh', country: 'IN', language: 'Punjabi', limit: 6 },
      { term: 'tamil', country: 'IN', language: 'Tamil', limit: 6 },
      { term: 'telugu dj', country: 'IN', language: 'Telugu', limit: 6 },
      { term: 'malayalam songs', country: 'IN', language: 'Malayalam', limit: 5 },
      { term: 'dua lipa', country: 'US', language: 'English', limit: 6 },
      { term: 'bad bunny', country: 'US', language: 'Spanish', limit: 5 },
      { term: 'synthwave', country: 'US', language: 'Electronic', limit: 6 },
    ],
  },
  hindi: {
    label: 'Hindi',
    genreLabel: 'Bollywood & Indie',
    albumTitle: 'Hindi All-Time Top Hits',
    albumSubtitle: 'Iconic Bollywood anthems, Arijit classics, Shreya & club remixes',
    queries: [
      { term: 'arijit singh', country: 'IN', language: 'Hindi', limit: 18 },
      { term: 'hindi bollywood', country: 'IN', language: 'Hindi', limit: 16 },
      { term: 'shreya ghoshal', country: 'IN', language: 'Hindi', limit: 14 },
      { term: 'bollywood remix', country: 'IN', language: 'Hindi', limit: 14 },
      { term: 'pritam hindi', country: 'IN', language: 'Hindi', limit: 12 },
    ],
  },
  punjabi: {
    label: 'Punjabi',
    genreLabel: 'Punjabi & Bhangra',
    albumTitle: 'Punjabi All-Time Anthems',
    albumSubtitle: 'Top Punjabi bangers, Diljit, AP Dhillon, Sidhu & bhangra classics',
    queries: [
      { term: 'diljit dosanjh', country: 'IN', language: 'Punjabi', limit: 18 },
      { term: 'sidhu moose wala', country: 'IN', language: 'Punjabi', limit: 16 },
      { term: 'ap dhillon', country: 'IN', language: 'Punjabi', limit: 14 },
      { term: 'punjabi', country: 'IN', language: 'Punjabi', limit: 16 },
      { term: 'bhangra', country: 'IN', language: 'Punjabi', limit: 14 },
    ],
  },
  tamil: {
    label: 'Tamil',
    genreLabel: 'Kollywood',
    albumTitle: 'Tamil All-Time Chartbusters',
    albumSubtitle: 'Kollywood legends, AR Rahman, Anirudh, Ilaiyaraaja & viral remixes',
    queries: [
      { term: 'tamil', country: 'IN', language: 'Tamil', limit: 18 },
      { term: 'ar rahman', country: 'IN', language: 'Tamil', limit: 18 },
      { term: 'anirudh ravichander', country: 'IN', language: 'Tamil', limit: 16 },
      { term: 'ilaiyaraaja', country: 'IN', language: 'Tamil', limit: 14 },
      { term: 'kollywood', country: 'IN', language: 'Tamil', limit: 12 },
    ],
  },
  telugu: {
    label: 'Telugu',
    genreLabel: 'Tollywood',
    albumTitle: 'Telugu All-Time Mass & Melodies',
    albumSubtitle: 'Top Tollywood hits, DSP, Thaman, DJ mixes & evergreen melodies',
    queries: [
      { term: 'telugu dj', country: 'IN', language: 'Telugu', limit: 18 },
      { term: 'telugu', country: 'IN', language: 'Telugu', limit: 18 },
      { term: 'telugu song', country: 'IN', language: 'Telugu', limit: 16 },
      { term: 'tollywood', country: 'IN', language: 'Telugu', limit: 14 },
    ],
  },
  malayalam: {
    label: 'Malayalam',
    genreLabel: 'Mollywood',
    albumTitle: 'Malayalam All-Time Melodies',
    albumSubtitle: 'Evergreen Malayalam film songs, acoustic gems & lofi edits',
    queries: [
      { term: 'malayalam songs', country: 'IN', language: 'Malayalam', limit: 18 },
      { term: 'malayalam', country: 'IN', language: 'Malayalam', limit: 18 },
      { term: 'malayalam lofi', country: 'IN', language: 'Malayalam', limit: 14 },
      { term: 'mollywood', country: 'IN', language: 'Malayalam', limit: 12 },
    ],
  },
  kannada: {
    label: 'Kannada',
    genreLabel: 'Sandalwood',
    albumTitle: 'Kannada All-Time Hits',
    albumSubtitle: 'Sandalwood chartbusters, folk beats, DJ mixes & classics',
    queries: [
      { term: 'kannada remix', country: 'IN', language: 'Kannada', limit: 16 },
      { term: 'kannada', country: 'IN', language: 'Kannada', limit: 18 },
      { term: 'kannada song', country: 'IN', language: 'Kannada', limit: 16 },
      { term: 'sandalwood', country: 'IN', language: 'Kannada', limit: 12 },
    ],
  },
  bengali: {
    label: 'Bengali',
    genreLabel: 'Bangla & Folk',
    albumTitle: 'Bengali All-Time Classics & Soul',
    albumSubtitle: 'Rabindra Sangeet, Bangla folk fusion, Arijit Bangla & modern cuts',
    queries: [
      { term: 'bengali song', country: 'IN', language: 'Bengali', limit: 18 },
      { term: 'rabindra sangeet', country: 'IN', language: 'Bengali', limit: 16 },
      { term: 'bangla', country: 'IN', language: 'Bengali', limit: 16 },
      { term: 'bengali', country: 'IN', language: 'Bengali', limit: 14 },
    ],
  },
  marathi: {
    label: 'Marathi',
    genreLabel: 'Marathi Pop & DJ',
    albumTitle: 'Marathi All-Time Viral Hits',
    albumSubtitle: 'Iconic Marathi beats, Ajay-Atul vibes, folk & festival mixes',
    queries: [
      { term: 'marathi song', country: 'IN', language: 'Marathi', limit: 18 },
      { term: 'marathi', country: 'IN', language: 'Marathi', limit: 18 },
      { term: 'marathi dj', country: 'IN', language: 'Marathi', limit: 14 },
      { term: 'ajay atul', country: 'IN', language: 'Marathi', limit: 12 },
    ],
  },
  english: {
    label: 'English',
    genreLabel: 'Global Pop',
    albumTitle: 'English All-Time Global Pop',
    albumSubtitle: 'Massive global pop anthems, Weeknd, Dua Lipa, Daft Punk & edits',
    queries: [
      { term: 'dua lipa', country: 'US', language: 'English', limit: 18 },
      { term: 'the weeknd', country: 'US', language: 'English', limit: 18 },
      { term: 'daft punk', country: 'US', language: 'English', limit: 16 },
      { term: 'electronic pop', country: 'US', language: 'English', limit: 16 },
    ],
  },
  spanish: {
    label: 'Spanish',
    genreLabel: 'Latin & Reggaeton',
    albumTitle: 'Latin & Reggaeton All-Time Fuego',
    albumSubtitle: 'Top urbano latino, Bad Bunny, reggaeton club classics & hits',
    queries: [
      { term: 'bad bunny', country: 'US', language: 'Spanish', limit: 18 },
      { term: 'reggaeton', country: 'US', language: 'Spanish', limit: 18 },
      { term: 'latin', country: 'US', language: 'Spanish', limit: 16 },
      { term: 'j balvin', country: 'US', language: 'Spanish', limit: 12 },
    ],
  },
  korean: {
    label: 'Korean',
    genreLabel: 'K-Pop',
    albumTitle: 'K-Pop All-Time Neon Wave',
    albumSubtitle: 'Biggest K-Pop anthems, BTS, BLACKPINK & synth remixes',
    queries: [
      { term: 'bts', country: 'US', language: 'Korean', limit: 18 },
      { term: 'blackpink', country: 'US', language: 'Korean', limit: 16 },
      { term: 'kpop', country: 'US', language: 'Korean', limit: 18 },
      { term: 'newjeans', country: 'US', language: 'Korean', limit: 14 },
    ],
  },
  japanese: {
    label: 'Japanese',
    genreLabel: 'J-Pop & Anime',
    albumTitle: 'Japanese All-Time J-Pop & Anime',
    albumSubtitle: 'Iconic J-Pop classics, anime openings, Yoasobi & Shibuya beats',
    queries: [
      { term: 'yoasobi', country: 'JP', language: 'Japanese', limit: 18 },
      { term: 'jpop', country: 'JP', language: 'Japanese', limit: 18 },
      { term: 'anime opening', country: 'JP', language: 'Japanese', limit: 16 },
      { term: 'city pop', country: 'JP', language: 'Japanese', limit: 14 },
    ],
  },
  afrobeats: {
    label: 'Afrobeats',
    genreLabel: 'Afro-Fusion',
    albumTitle: 'Afrobeats & Amapiano All-Time',
    albumSubtitle: 'Top Afro-fusion hits, Burna Boy, Wizkid & log-drum amapiano',
    queries: [
      { term: 'burna boy', country: 'US', language: 'Afrobeats', limit: 18 },
      { term: 'wizkid', country: 'US', language: 'Afrobeats', limit: 16 },
      { term: 'afrobeats', country: 'US', language: 'Afrobeats', limit: 18 },
      { term: 'amapiano', country: 'US', language: 'Afrobeats', limit: 16 },
    ],
  },
  electronic: {
    label: 'Electronic',
    genreLabel: 'EDM & Synthwave',
    albumTitle: 'Electronic & EDM All-Time Anthems',
    albumSubtitle: 'Festival classics, melodic techno, synthwave & house essentials',
    queries: [
      { term: 'synthwave', country: 'US', language: 'Electronic', limit: 18 },
      { term: 'melodic techno', country: 'US', language: 'Electronic', limit: 18 },
      { term: 'deep house', country: 'US', language: 'Electronic', limit: 16 },
      { term: 'edm', country: 'US', language: 'Electronic', limit: 16 },
    ],
  },
  hiphop: {
    label: 'Hip-Hop',
    genreLabel: 'Hip-Hop & Lo-Fi',
    albumTitle: 'Hip-Hop & Lo-Fi All-Time Essentials',
    albumSubtitle: 'Most-played rap anthems, boom-bap classics & late-night lo-fi',
    queries: [
      { term: 'lofi hip hop', country: 'US', language: 'Hip-Hop', limit: 18 },
      { term: 'hip hop', country: 'US', language: 'Hip-Hop', limit: 18 },
      { term: 'kendrick lamar', country: 'US', language: 'Hip-Hop', limit: 14 },
      { term: 'trap beat', country: 'US', language: 'Hip-Hop', limit: 16 },
    ],
  },
};

function deduplicateTracks(tracks: Track[]): Track[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const out: Track[] = [];
  for (const track of tracks) {
    const cleanTitle = track.title
      .toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, '')
      .trim();
    const key = `${cleanTitle}::${track.artist.toLowerCase()}`;
    if (seenIds.has(track.id) || seenNames.has(key)) continue;
    seenIds.add(track.id);
    seenNames.add(key);
    out.push(track);
  }
  return out;
}

const searchCache = new Map<string, { ts: number; tracks: Track[] }>();
const ACCENTS: Array<'cyan' | 'magenta' | 'violet' | 'lime'> = [
  'cyan',
  'magenta',
  'violet',
  'lime',
];

async function fetchAudiusTracks(
  term: string,
  languageLabel: string,
  limit = 16,
): Promise<Track[]> {
  const safeTerm = term.trim().slice(0, 80);
  const cacheKey = `audius:${languageLabel}:${safeTerm.toLowerCase()}:${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.tracks;
  }

  const safeLimit = Math.min(50, Math.max(10, Math.round(limit)));
  const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(
    safeTerm,
  )}&app_name=VIBIN&limit=${safeLimit}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Audius search returned ${response.status}`);
  }
  const data = (await response.json()) as { data?: AudiusApiTrack[] };
  const tracks = (data.data ?? [])
    .map((item, idx) => {
      const fallback = CATALOG_TRACKS[idx % CATALOG_TRACKS.length];
      return mapAudiusTrack(item, idx, languageLabel, fallback.coverUrl, fallback.synthPreset);
    })
    .filter((t): t is Track => t !== null)
    .slice(0, limit);

  searchCache.set(cacheKey, { ts: Date.now(), tracks });
  return tracks;
}

async function fetchAudiusTrending(limit = 10): Promise<Track[]> {
  const cacheKey = `audius:trending:${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.tracks;
  }
  const response = await fetch(
    `https://api.audius.co/v1/tracks/trending?app_name=VIBIN&limit=${limit}`,
  );
  if (!response.ok) {
    throw new Error(`Audius trending returned ${response.status}`);
  }
  const data = (await response.json()) as { data?: AudiusApiTrack[] };
  const tracks = (data.data ?? [])
    .map((item, idx) => {
      const fallback = CATALOG_TRACKS[idx % CATALOG_TRACKS.length];
      return mapAudiusTrack(item, idx, 'Global', fallback.coverUrl, fallback.synthPreset);
    })
    .filter((t): t is Track => t !== null);

  searchCache.set(cacheKey, { ts: Date.now(), tracks });
  return tracks;
}

const playlistCache = new Map<string, { ts: number; playlists: PlaylistCollection[] }>();

async function fetchAudiusPlaylists(
  query: string,
  languageLabel: string,
  genreLabel: string,
  limit = 6,
): Promise<PlaylistCollection[]> {
  const safeQuery = query.trim().slice(0, 80);
  const cacheKey = `audius-pl:${languageLabel}:${safeQuery.toLowerCase()}:${limit}`;
  const cached = playlistCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.playlists;
  }

  const response = await fetch(
    `https://api.audius.co/v1/playlists/search?query=${encodeURIComponent(
      safeQuery,
    )}&app_name=VIBIN`,
  );
  if (!response.ok) {
    throw new Error(`Audius playlist search returned ${response.status}`);
  }
  const data = (await response.json()) as { data?: AudiusApiPlaylist[] };
  const terms = Array.from(
    new Set(
      `${safeQuery} ${languageLabel}`
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !['song', 'songs', 'global', 'trending', 'mix', 'playlist', 'search'].includes(w)),
    ),
  );
  const playlists = (data.data ?? [])
    .filter((item) => {
      const hay = `${item.playlist_name || ''} ${item.description || ''} ${item.user?.name || ''}`.toLowerCase();
      if (terms.length === 0) return true;
      return terms.some((t) => hay.includes(t));
    })
    .map((item, idx) =>
      mapAudiusPlaylist(
        item,
        idx,
        languageLabel,
        genreLabel,
        CATALOG_TRACKS[idx % CATALOG_TRACKS.length].coverUrl,
      ),
    )
    .filter((p): p is PlaylistCollection => p !== null)
    .slice(0, limit);

  playlistCache.set(cacheKey, { ts: Date.now(), playlists });
  return playlists;
}

async function fetchAudiusTrendingPlaylists(limit = 6): Promise<PlaylistCollection[]> {
  const cacheKey = `audius-pl-trending:${limit}`;
  const cached = playlistCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.playlists;
  }
  const response = await fetch(
    `https://api.audius.co/v1/playlists/trending?app_name=VIBIN&limit=${limit}`,
  );
  if (!response.ok) {
    throw new Error(`Audius trending playlists returned ${response.status}`);
  }
  const data = (await response.json()) as { data?: AudiusApiPlaylist[] };
  const playlists = (data.data ?? [])
    .map((item, idx) =>
      mapAudiusPlaylist(
        item,
        idx,
        'Global',
        'Trending Album',
        CATALOG_TRACKS[idx % CATALOG_TRACKS.length].coverUrl,
      ),
    )
    .filter((p): p is PlaylistCollection => p !== null);

  playlistCache.set(cacheKey, { ts: Date.now(), playlists });
  return playlists;
}

async function fetchAudiusPlaylistTracks(playlistId: string): Promise<Track[]> {
  const cacheKey = `audius-pl-tracks:${playlistId}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.tracks;
  }
  const response = await fetch(
    `https://api.audius.co/v1/playlists/${encodeURIComponent(playlistId)}/tracks?app_name=VIBIN`,
  );
  if (!response.ok) {
    throw new Error(`Audius playlist tracks returned ${response.status}`);
  }
  const data = (await response.json()) as { data?: AudiusApiTrack[] };
  const tracks = (data.data ?? [])
    .map((item, idx) => {
      const fallback = CATALOG_TRACKS[idx % CATALOG_TRACKS.length];
      return mapAudiusTrack(item, idx, 'Playlist', fallback.coverUrl, fallback.synthPreset);
    })
    .filter((t): t is Track => t !== null);

  searchCache.set(cacheKey, { ts: Date.now(), tracks });
  return tracks;
}

async function fetchAudiusRelatedTracks(rawTrackId: string): Promise<Track[]> {
  const cacheKey = `audius-related:${rawTrackId}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.tracks;
  }
  const response = await fetch(
    `https://api.audius.co/v1/tracks/${encodeURIComponent(rawTrackId)}/related?app_name=VIBIN`,
  );
  if (!response.ok) return [];
  const data = (await response.json()) as { data?: AudiusApiTrack[] };
  const tracks = (data.data ?? [])
    .map((item, idx) => {
      const fallback = CATALOG_TRACKS[idx % CATALOG_TRACKS.length];
      return mapAudiusTrack(item, idx, '', fallback.coverUrl, fallback.synthPreset);
    })
    .filter((t): t is Track => t !== null);
  searchCache.set(cacheKey, { ts: Date.now(), tracks });
  return tracks;
}

function deduplicatePlaylists(list: PlaylistCollection[]): PlaylistCollection[] {
  const seen = new Set<string>();
  const out: PlaylistCollection[] = [];
  for (const p of list) {
    const key = `${p.id}::${p.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

function mapItunesToTrack(item: ItunesResult, index: number, languageLabel: string): Track | null {
  if (!item.previewUrl || !item.trackId) return null;
  const coverUrl = item.artworkUrl100
    ? item.artworkUrl100.replace('100x100bb', '400x400bb')
    : CATALOG_TRACKS[index % CATALOG_TRACKS.length].coverUrl;
  const fallbackPreset = CATALOG_TRACKS[index % CATALOG_TRACKS.length].synthPreset;

  return {
    id: `itunes-${item.trackId}`,
    title: item.trackName,
    artist: item.artistName,
    genre: item.primaryGenreName || 'Global Pop',
    language: languageLabel,
    album: item.collectionName,
    bpm: 118 + ((item.trackId % 20) - 8),
    musicalKey: 'Preview',
    durationSec: 30,
    coverUrl,
    audioUrl: `/api/music/stream?url=${encodeURIComponent(item.previewUrl)}`,
    accentColor: ACCENTS[index % ACCENTS.length],
    synthPreset: fallbackPreset,
  };
}

async function fetchItunesTracks(
  term: string,
  country: string,
  languageLabel: string,
  limit = 12,
): Promise<Track[]> {
  const safeTerm = term.trim().slice(0, 80);
  const safeCountry = /^[A-Z]{2}$/.test(country.toUpperCase())
    ? country.toUpperCase()
    : 'US';
  const cacheKey = `${safeCountry}:${languageLabel}:${safeTerm.toLowerCase()}:${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return cached.tracks;
  }

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    safeTerm,
  )}&country=${safeCountry}&media=music&entity=song&limit=${limit}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Upstream search returned ${response.status}`);
  }
  const data = (await response.json()) as { results?: ItunesResult[] };
  const tracks = (data.results ?? [])
    .map((item, idx) => mapItunesToTrack(item, idx, languageLabel))
    .filter((t): t is Track => t !== null);

  searchCache.set(cacheKey, { ts: Date.now(), tracks });
  return tracks;
}

function ensureJamsStore(): Track[] {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(JAMS_FILE)) {
    fs.writeFileSync(JAMS_FILE, JSON.stringify(STARTER_JAMS, null, 2), 'utf-8');
    return STARTER_JAMS;
  }
  try {
    const raw = fs.readFileSync(JAMS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as Track[];
  } catch {
    // Fallback to starter jams if file corrupted
  }
  return STARTER_JAMS;
}

function writeJamsStore(jams: Track[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(JAMS_FILE, JSON.stringify(jams, null, 2), 'utf-8');
}

interface ClientSocketMeta {
  ws: WebSocket;
  listenerId: string;
  roomCode: string;
}

const rooms = new Map<string, SyncRoomState>();
const roomSockets = new Map<string, Set<ClientSocketMeta>>();

function getOrCreateRoom(rawCode: string): SyncRoomState {
  const code = normalizeRoomCode(rawCode) || 'NEON-01';
  let room = rooms.get(code);
  if (!room) {
    room = createInitialRoomState(code, 'vibin-neon-drift', Date.now());
    rooms.set(code, room);
  }
  return room;
}

function broadcastToRoom(roomCode: string, payload: unknown): void {
  const clients = roomSockets.get(roomCode);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Global full-length artist, playlist & multi-language search
  app.get('/api/music/search', async (req, res) => {
    const term = String(req.query.term || '').trim();
    const language = String(req.query.language || 'Global').slice(0, 32);
    if (!term) {
      res.status(400).json({ error: 'Search term is required.' });
      return;
    }
    try {
      const [audiusTracksRes, audiusPlaylistsRes] = await Promise.allSettled([
        fetchAudiusTracks(term, language, 16),
        fetchAudiusPlaylists(term, language, 'Search Mix', 6),
      ]);
      let tracks = audiusTracksRes.status === 'fulfilled' ? audiusTracksRes.value : [];
      const rawPlaylists =
        audiusPlaylistsRes.status === 'fulfilled' ? audiusPlaylistsRes.value : [];

      if (tracks.length === 0) {
        const requestedCountry = String(req.query.country || 'US').toUpperCase();
        tracks = await fetchItunesTracks(term, requestedCountry, language, 12);
        if (tracks.length === 0) {
          tracks = await fetchItunesTracks(term, 'IN', language, 12);
        }
      }

      const dedupedTracks = deduplicateTracks(tracks);
      const searchMix = buildCuratedLanguagePlaylist({
        id: `search-mix-${term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: `${term} — Top Mix`,
        subtitle: `Full-length songs & edits matching "${term}"`,
        language,
        genre: 'Custom Mix',
        isAlbum: false,
        tracks: dedupedTracks.slice(0, 12),
        fallbackCoverUrl: CATALOG_TRACKS[0].coverUrl,
      });

      const playlists = deduplicatePlaylists([
        ...(searchMix ? [searchMix] : []),
        ...rawPlaylists,
      ]);

      res.json({ tracks: dedupedTracks, playlists });
    } catch {
      res.status(502).json({
        error: 'Unable to fetch music catalog right now.',
        tracks: [],
        playlists: [],
      });
    }
  });

  // Global song + artist top song search for Mix Studio decks
  app.get('/api/music/global-search-deck', async (req, res) => {
    const query = String(req.query.q || req.query.term || '').trim().slice(0, 100);
    if (!query) {
      res.status(400).json({
        query: '',
        matchedTrack: null,
        artistName: null,
        artistTopSong: null,
        artistTopTracks: [],
        results: [],
      } satisfies GlobalDeckSearchResult);
      return;
    }

    try {
      const rawMatches = await fetchAudiusTracks(query, 'Global', 18).catch(() => [] as Track[]);
      let results = deduplicateTracks(rawMatches);

      if (results.length === 0) {
        const itunesFallback = await fetchItunesTracks(query, 'IN', 'Global', 10).catch(
          () => [] as Track[],
        );
        results = deduplicateTracks(itunesFallback);
      }

      const qLower = query.toLowerCase();
      const qWords = qLower.split(/\s+/).filter((w) => w.length >= 2);
      const scored = results
        .map((track) => {
          const tLower = track.title.toLowerCase();
          const aLower = track.artist.toLowerCase();
          let score = 0;
          if (tLower === qLower) score += 20;
          if (tLower.includes(qLower)) score += 10;
          if (aLower.includes(qLower)) score += 6;
          for (const w of qWords) {
            if (tLower.includes(w)) score += 3;
            if (aLower.includes(w)) score += 2;
          }
          // Light tie-breaker by popularity
          score += Math.min(3, Math.log10((track.playCount ?? 1) + 1) / 2);
          return { track, score };
        })
        .sort((a, b) => b.score - a.score);

      const orderedResults = scored.map((s) => s.track);
      const matchedTrack = orderedResults[0] ?? null;

      // Look up the matched track's actual artist catalog so we never mix unrelated artists
      const matchedArtistName = matchedTrack ? matchedTrack.artist : query;
      const artistNorm = matchedArtistName.toLowerCase().trim();
      const artistSearchTerm = matchedArtistName.split(/[,×&]/)[0]?.trim() || matchedArtistName;
      const artistSearchNorm = artistSearchTerm.toLowerCase();

      let exactArtistTracks: Track[] = [];
      if (matchedTrack && matchedTrack.id.startsWith('audius-')) {
        const rawAudiusId = matchedTrack.id.replace(/^audius-/, '');
        if (isValidAudiusTrackId(rawAudiusId)) {
          try {
            const trackResp = await fetch(
              `https://api.audius.co/v1/tracks/${encodeURIComponent(rawAudiusId)}?app_name=VIBIN`,
            );
            if (trackResp.ok) {
              const trackJson = (await trackResp.json()) as { data?: AudiusApiTrack };
              const userId = trackJson.data?.user?.id;
              if (userId && isValidAudiusTrackId(userId)) {
                const userTracksResp = await fetch(
                  `https://api.audius.co/v1/users/${encodeURIComponent(
                    userId,
                  )}/tracks?app_name=VIBIN&limit=25`,
                );
                if (userTracksResp.ok) {
                  const userTracksJson = (await userTracksResp.json()) as {
                    data?: AudiusApiTrack[];
                  };
                  exactArtistTracks = (userTracksJson.data ?? [])
                    .map((item, idx) => {
                      const fallback = CATALOG_TRACKS[idx % CATALOG_TRACKS.length];
                      return mapAudiusTrack(
                        item,
                        idx,
                        'Global',
                        fallback.coverUrl,
                        fallback.synthPreset,
                      );
                    })
                    .filter((t): t is Track => t !== null);
                }
              }
            }
          } catch {
            // Fall through to strict artist-name search below
          }
        }
      }

      if (exactArtistTracks.length === 0) {
        const artistCandidates = await fetchAudiusTracks(artistSearchTerm, 'Global', 20).catch(
          () => [] as Track[],
        );
        exactArtistTracks = artistCandidates.filter((t) => {
          const tArtist = t.artist.toLowerCase().trim();
          return (
            tArtist === artistNorm ||
            tArtist.includes(artistSearchNorm) ||
            artistNorm.includes(tArtist)
          );
        });
      }

      const artistPool = sortTracksByPopularity(
        deduplicateTracks([
          ...exactArtistTracks,
          ...(matchedTrack ? [matchedTrack] : []),
        ]),
      );

      const artistTopSong = artistPool[0] ?? matchedTrack ?? null;
      const artistTopTracks = artistPool.slice(0, 6);

      const payload: GlobalDeckSearchResult = {
        query,
        matchedTrack,
        artistName: matchedTrack?.artist || artistTopSong?.artist || null,
        artistTopSong,
        artistTopTracks,
        results: orderedResults.slice(0, 10),
      };
      res.json(payload);
    } catch {
      res.status(502).json({
        query,
        matchedTrack: null,
        artistName: null,
        artistTopSong: null,
        artistTopTracks: [],
        results: [],
      } satisfies GlobalDeckSearchResult);
    }
  });

  // Daily Top Songs Today (refreshed automatically each calendar day)
  app.get('/api/music/top-today', async (_req, res) => {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const dateLabel = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    const cacheKey = `top-today:${dateKey}`;
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 20 * 60 * 1000 && cached.tracks.length > 0) {
      const playlist = buildCuratedLanguagePlaylist({
        id: `top-today-${dateKey}`,
        title: `Top Songs Today`,
        subtitle: `Most-played trending full-length tracks for ${dateLabel}`,
        language: 'Global',
        genre: 'Daily Chart',
        isAlbum: false,
        tracks: cached.tracks,
        fallbackCoverUrl: CATALOG_TRACKS[0].coverUrl,
        accentIndex: 0,
      });
      res.json({ date: dateKey, dateLabel, tracks: cached.tracks, playlist });
      return;
    }

    try {
      let dailyTracks: Track[] = [];
      const weeklyResp = await fetch(
        'https://api.audius.co/v1/tracks/trending?app_name=VIBIN&time=week&limit=25',
      );
      if (weeklyResp.ok) {
        const weeklyData = (await weeklyResp.json()) as { data?: AudiusApiTrack[] };
        dailyTracks = (weeklyData.data ?? [])
          .map((item, idx) => {
            const fallback = CATALOG_TRACKS[idx % CATALOG_TRACKS.length];
            return mapAudiusTrack(item, idx, 'Trending Today', fallback.coverUrl, fallback.synthPreset);
          })
          .filter((t): t is Track => t !== null);
      }

      if (dailyTracks.length < 8) {
        const fallbackTrending = await fetchAudiusTrending(20).catch(() => [] as Track[]);
        dailyTracks = [...dailyTracks, ...fallbackTrending];
      }

      const ordered = sortTracksByPopularity(deduplicateTracks(dailyTracks)).slice(0, 20);
      searchCache.set(cacheKey, { ts: Date.now(), tracks: ordered });

      const playlist = buildCuratedLanguagePlaylist({
        id: `top-today-${dateKey}`,
        title: 'Top Songs Today',
        subtitle: `Most-played trending full-length tracks for ${dateLabel}`,
        language: 'Global',
        genre: 'Daily Chart',
        isAlbum: false,
        tracks: ordered,
        fallbackCoverUrl: CATALOG_TRACKS[0].coverUrl,
        accentIndex: 0,
      });
      res.json({ date: dateKey, dateLabel, tracks: ordered, playlist });
    } catch {
      res.status(502).json({
        date: dateKey,
        dateLabel,
        tracks: [],
        playlist: null,
      });
    }
  });

  // Trending albums, playlists, and full-length songs by language & genre
  app.get('/api/music/discover', async (req, res) => {
    const langKey = String(req.query.language || 'all').toLowerCase();
    const config = LANGUAGE_CONFIGS[langKey] ?? LANGUAGE_CONFIGS.all;
    try {
      if (langKey === 'all') {
        const spotlightLangs = [
          'hindi',
          'punjabi',
          'tamil',
          'telugu',
          'malayalam',
          'kannada',
          'bengali',
          'marathi',
          'electronic',
          'english',
        ];
        const [trendingTracksSettled, trendingPlaylistsSettled, langTracksSettled] =
          await Promise.all([
            fetchAudiusTrending(8).catch(() => [] as Track[]),
            fetchAudiusTrendingPlaylists(6).catch(() => [] as PlaylistCollection[]),
            Promise.allSettled(
              spotlightLangs.map(async (lk, idx) => {
                const lc = LANGUAGE_CONFIGS[lk];
                const topQueries = lc.queries.slice(0, 2);
                const settled = await Promise.allSettled(
                  topQueries.map((q) => fetchAudiusTracks(q.term, lc.label, 14)),
                );
                const combined = sortTracksByPopularity(
                  deduplicateTracks(
                    settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
                  ),
                );
                return { lk, lc, tracks: combined.slice(0, 20), idx };
              }),
            ),
          ]);

        const curatedAlbums: PlaylistCollection[] = [];
        const allLangTracks: Track[] = [];
        for (const entry of langTracksSettled) {
          if (entry.status !== 'fulfilled') continue;
          const { lk, lc, tracks, idx } = entry.value;
          if (tracks.length > 0) {
            allLangTracks.push(...tracks.slice(0, 5));
            const album = buildCuratedLanguagePlaylist({
              id: `trending-${lk}`,
              title: lc.albumTitle,
              subtitle: lc.albumSubtitle,
              language: lc.label,
              genre: lc.genreLabel,
              isAlbum: idx % 2 === 0,
              tracks,
              fallbackCoverUrl: CATALOG_TRACKS[idx % CATALOG_TRACKS.length].coverUrl,
              accentIndex: idx,
            });
            if (album) curatedAlbums.push(album);
          }
        }

        const mergedTracks = sortTracksByPopularity(
          deduplicateTracks([...allLangTracks, ...trendingTracksSettled]),
        ).slice(0, 40);
        const playlists = deduplicatePlaylists([
          ...curatedAlbums,
          ...trendingPlaylistsSettled,
        ]);
        res.json({ playlists, tracks: mergedTracks });
        return;
      }

      const [trackSettled, communityPlaylists] = await Promise.all([
        Promise.allSettled(
          config.queries.map((q) => fetchAudiusTracks(q.term, q.language, q.limit ?? 16)),
        ),
        fetchAudiusPlaylists(
          config.queries[0]?.term || langKey,
          config.label,
          config.genreLabel,
          8,
        ).catch(() => [] as PlaylistCollection[]),
      ]);

      const mergedTracks = sortTracksByPopularity(
        deduplicateTracks(
          trackSettled.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])),
        ),
      ).slice(0, 45);

      const primaryAlbum = buildCuratedLanguagePlaylist({
        id: `trending-${langKey}-hits`,
        title: config.albumTitle,
        subtitle: config.albumSubtitle,
        language: config.label,
        genre: config.genreLabel,
        isAlbum: true,
        tracks: mergedTracks.slice(0, 28),
        fallbackCoverUrl: CATALOG_TRACKS[0].coverUrl,
        accentIndex: 0,
      });

      const chillMix =
        mergedTracks.length >= 10
          ? buildCuratedLanguagePlaylist({
              id: `trending-${langKey}-late-night`,
              title: `${config.label} Classics & Deep Cuts`,
              subtitle: `More all-time favorites, remixes & late-night vibes in ${config.label}`,
              language: config.label,
              genre: config.genreLabel,
              isAlbum: false,
              tracks: mergedTracks.slice(12, 36),
              fallbackCoverUrl: CATALOG_TRACKS[1].coverUrl,
              accentIndex: 1,
            })
          : null;

      const playlists = deduplicatePlaylists([
        ...(primaryAlbum ? [primaryAlbum] : []),
        ...(chillMix ? [chillMix] : []),
        ...communityPlaylists,
      ]);

      res.json({ playlists, tracks: mergedTracks });
    } catch {
      res.status(502).json({
        error: 'Trending feed temporarily unavailable.',
        playlists: [],
        tracks: [],
      });
    }
  });

  // Load tracks for a community Audius playlist/album
  app.get('/api/music/playlists/:id', async (req, res) => {
    const id = String(req.params.id || '');
    if (!isValidAudiusTrackId(id)) {
      res.status(400).json({ error: 'Invalid playlist ID.' });
      return;
    }
    try {
      const tracks = await fetchAudiusPlaylistTracks(id);
      res.json({ tracks: deduplicateTracks(tracks) });
    } catch {
      res.status(502).json({ error: 'Unable to load playlist tracks.', tracks: [] });
    }
  });

  // Personalized similar songs & recommended playlists based on user choice
  app.get('/api/music/recommendations', async (req, res) => {
    const trackId = String(req.query.trackId || '').trim();
    const artist = String(req.query.artist || '').trim();
    const genre = String(req.query.genre || '').trim();
    const language = String(req.query.language || 'Global').trim();
    const excludeRaw = String(req.query.excludeIds || '');
    const excludeIds = excludeRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (trackId) excludeIds.push(trackId);

    try {
      const rawAudiusId = trackId.startsWith('audius-') ? trackId.slice('audius-'.length) : '';
      const searchSeed =
        artist && !artist.includes('Kairo Vance')
          ? artist.split(',')[0].split('×')[0].trim()
          : language && language !== 'Global'
            ? language
            : genre || 'electronic';

      const hasSpecificLanguage =
        Boolean(language) &&
        !['global', 'playlist', 'all', 'all trending'].includes(language.toLowerCase());
      const langConfig = LANGUAGE_CONFIGS[language.toLowerCase()];
      const langQueryTerm = langConfig?.queries[0]?.term || `${language} song`;

      const [relatedTracks, seedTracks, langTracks, seedPlaylists] = await Promise.all([
        rawAudiusId && isValidAudiusTrackId(rawAudiusId)
          ? fetchAudiusRelatedTracks(rawAudiusId).catch(() => [] as Track[])
          : Promise.resolve([] as Track[]),
        fetchAudiusTracks(searchSeed, hasSpecificLanguage ? language : 'Global', 8).catch(
          () => [] as Track[],
        ),
        hasSpecificLanguage
          ? fetchAudiusTracks(langQueryTerm, language, 10).catch(() => [] as Track[])
          : Promise.resolve([] as Track[]),
        fetchAudiusPlaylists(
          hasSpecificLanguage ? language : searchSeed,
          language,
          genre || 'Recommended',
          5,
        ).catch(() => [] as PlaylistCollection[]),
      ]);

      const combinedCandidates = hasSpecificLanguage
        ? [...seedTracks, ...langTracks, ...relatedTracks]
        : [...relatedTracks, ...seedTracks];

      const similarTracks = filterSimilarTracks(
        deduplicateTracks(combinedCandidates),
        excludeIds,
        8,
      );

      const radioMix = buildCuratedLanguagePlaylist({
        id: `rec-mix-${(trackId || searchSeed).replace(/[^a-zA-Z0-9_-]/g, '')}`,
        title: artist ? `${searchSeed} Radio & Similar` : `${language} Picks For You`,
        subtitle: `Tailored full-length tracks matching your vibe`,
        language,
        genre: genre || 'Recommended',
        isAlbum: false,
        tracks: similarTracks.slice(0, 8),
        fallbackCoverUrl: CATALOG_TRACKS[2].coverUrl,
        accentIndex: 2,
      });

      const recommendedPlaylists = deduplicatePlaylists([
        ...(radioMix ? [radioMix] : []),
        ...seedPlaylists,
      ]).slice(0, 6);

      res.json({ similarTracks, recommendedPlaylists });
    } catch {
      res.json({ similarTracks: [], recommendedPlaylists: [] });
    }
  });

  // Real synchronized & plain lyrics lookup via lrclib.net (no API key required)
  const lyricsCache = new Map<string, { ts: number; payload: LyricsResponse }>();
  const trackDetailsCache = new Map<string, { ts: number; payload: TrackDetailsResponse }>();

  app.get('/api/music/lyrics', async (req, res) => {
    const rawTitle = String(req.query.title || '').trim().slice(0, 140);
    const rawArtist = String(req.query.artist || '').trim().slice(0, 100);
    if (!rawTitle) {
      res.status(400).json({ found: false, synced: [], plain: null });
      return;
    }

    const cleanedTitle = cleanTrackTitleForLyrics(rawTitle);
    const primaryArtist = rawArtist.split(/[,×&]/)[0]?.trim() || '';
    const cacheKey = `${cleanedTitle.toLowerCase()}::${primaryArtist.toLowerCase()}`;
    const cached = lyricsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 30 * 60 * 1000) {
      res.json(cached.payload);
      return;
    }

    interface LrcLibItem {
      trackName?: string;
      artistName?: string;
      instrumental?: boolean;
      syncedLyrics?: string | null;
      plainLyrics?: string | null;
    }

    const queryLrcLib = async (q: string): Promise<LrcLibItem[]> => {
      const resp = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': 'VIBIN-Music-WebApp/1.0' },
      });
      if (!resp.ok) return [];
      const data = await resp.json();
      return Array.isArray(data) ? (data as LrcLibItem[]) : [];
    };

    try {
      const queries = Array.from(
        new Set(
          [
            primaryArtist ? `${cleanedTitle} ${primaryArtist}` : cleanedTitle,
            cleanedTitle,
            cleanedTitle.split(/\s+/).slice(0, 3).join(' '),
          ]
            .map((s) => s.trim())
            .filter((s) => s.length >= 2),
        ),
      );

      let best: LrcLibItem | undefined;
      for (const q of queries) {
        const items = await queryLrcLib(q);
        if (items.length === 0) continue;
        // Prefer entries that actually contain synced or plain lyrics matching the title words
        const titleWords = cleanedTitle
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length >= 2);
        const scored = items
          .map((item) => {
            const name = (item.trackName || '').toLowerCase();
            const artist = (item.artistName || '').toLowerCase();
            let score = 0;
            for (const w of titleWords) {
              if (name.includes(w)) score += 3;
            }
            if (primaryArtist && artist.includes(primaryArtist.toLowerCase())) score += 2;
            if (item.syncedLyrics) score += 2;
            else if (item.plainLyrics) score += 1;
            return { item, score };
          })
          .sort((a, b) => b.score - a.score);

        const top = scored[0];
        if (top && top.score >= 3 && (top.item.syncedLyrics || top.item.plainLyrics || top.item.instrumental)) {
          best = top.item;
          break;
        }
      }

      const payload: LyricsResponse = best
        ? {
            found: Boolean(best.syncedLyrics || best.plainLyrics || best.instrumental),
            source: 'lrclib',
            synced: best.syncedLyrics ? parseSyncedLyrics(best.syncedLyrics) : [],
            plain: best.plainLyrics || null,
            matchedTitle: best.trackName,
            matchedArtist: best.artistName,
            instrumental: Boolean(best.instrumental),
          }
        : { found: false, synced: [], plain: null };

      lyricsCache.set(cacheKey, { ts: Date.now(), payload });
      res.json(payload);
    } catch {
      res.json({ found: false, synced: [], plain: null });
    }
  });

  // Detailed track & artist metadata (high-res cover, bio, mood, tags, play stats)
  app.get('/api/music/track-details/:id', async (req, res) => {
    const id = String(req.params.id || '');
    if (!isValidAudiusTrackId(id)) {
      res.status(400).json({ error: 'Invalid track ID.' });
      return;
    }
    const cached = trackDetailsCache.get(id);
    if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
      res.json(cached.payload);
      return;
    }
    try {
      const upstream = await fetch(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}?app_name=VIBIN`,
      );
      if (!upstream.ok) {
        res.status(upstream.status).json({});
        return;
      }
      const data = (await upstream.json()) as { data?: AudiusApiTrack };
      const item = data.data;
      if (!item) {
        res.json({});
        return;
      }
      const tags =
        typeof item.tags === 'string'
          ? item.tags
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 8)
          : undefined;
      const payload: TrackDetailsResponse = {
        description: (item.description || '').trim() || undefined,
        mood: (item.mood || '').trim() || undefined,
        tags: tags && tags.length > 0 ? tags : undefined,
        playCount: typeof item.play_count === 'number' ? item.play_count : undefined,
        favoriteCount: typeof item.favorite_count === 'number' ? item.favorite_count : undefined,
        releaseDate: item.release_date || undefined,
        artistBio: (item.user?.bio || '').trim() || undefined,
        artistFollowers:
          typeof item.user?.follower_count === 'number' ? item.user.follower_count : undefined,
        artistHandle: item.user?.handle || undefined,
        coverUrlHigh:
          item.artwork?.['1000x1000'] ||
          item.artwork?.['480x480'] ||
          item.artwork?.['150x150'] ||
          undefined,
      };
      trackDetailsCache.set(id, { ts: Date.now(), payload });
      res.json(payload);
    } catch {
      res.json({});
    }
  });

  // Same-origin full-track audio proxy for Audius tracks (supports HTTP Range seeking)
  app.get('/api/music/audius-stream/:id', async (req, res) => {
    const id = String(req.params.id || '');
    if (!isValidAudiusTrackId(id)) {
      res.status(400).json({ error: 'Invalid track ID.' });
      return;
    }
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    try {
      const headers: Record<string, string> = {};
      if (req.headers.range) {
        headers.Range = String(req.headers.range);
      }
      const upstream = await fetch(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=VIBIN`,
        { headers, signal: controller.signal },
      );
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).end();
        return;
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      res.setHeader('Cache-Control', 'public, max-age=300');

      if (!upstream.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    }
  });

  // Same-origin audio proxy so Web Audio EQ / Mixer / Analyzer work without CORS blocks
  app.get('/api/music/stream', async (req, res) => {
    const rawUrl = String(req.query.url || '');
    if (!isAllowedAudioStreamUrl(rawUrl)) {
      res.status(400).json({ error: 'Disallowed audio stream URL.' });
      return;
    }
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    try {
      const headers: Record<string, string> = {};
      if (req.headers.range) {
        headers.Range = String(req.headers.range);
      }
      const upstream = await fetch(rawUrl, { headers, signal: controller.signal });
      if (upstream.url && !isAllowedAudioStreamUrl(upstream.url)) {
        res.status(400).json({ error: 'Disallowed redirected audio URL.' });
        return;
      }
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).end();
        return;
      }
      res.status(upstream.status);
      const contentType = upstream.headers.get('content-type') || 'audio/mp4';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      if (!upstream.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    }
  });

  // REST API for MY JAMS playlist persistence
  app.get('/api/jams', (_req, res) => {
    const jams = ensureJamsStore();
    res.json({ jams });
  });

  app.post('/api/jams', (req, res) => {
    const incoming = req.body as Track | undefined;
    if (!incoming || !incoming.id || !incoming.title || !incoming.mashupRecipe) {
      res.status(400).json({ error: 'Invalid mashup payload.' });
      return;
    }
    const jams = ensureJamsStore();
    const deduped = [
      { ...incoming, isJam: true },
      ...jams.filter((j) => j.id !== incoming.id),
    ];
    writeJamsStore(deduped);
    res.status(201).json({ jam: incoming, jams: deduped });
  });

  app.delete('/api/jams/:id', (req, res) => {
    const { id } = req.params;
    const jams = ensureJamsStore();
    const next = jams.filter((j) => j.id !== id);
    writeJamsStore(next);
    res.json({ jams: next });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const room = rooms.get(code);
    res.json({ room: room ?? null });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let activeClient: ClientSocketMeta | null = null;

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:join') {
        // Leave previous room if any
        if (activeClient) {
          removeClientFromRoom(activeClient);
        }

        const roomCode = normalizeRoomCode(String(msg.roomCode || 'NEON-01')) || 'NEON-01';
        const listenerId = String(msg.listenerId || `u-${Math.random().toString(36).slice(2, 8)}`);
        const name = String(msg.name || 'Listener').slice(0, 24);
        const color = String(msg.color || '#00F0FF');

        const room = getOrCreateRoom(roomCode);
        const isHost = room.listeners.length === 0 || room.hostId === listenerId;
        const listener: RoomListener = { id: listenerId, name, color, isHost };

        const updated = applySyncEvent(room, { type: 'user:joined', listener });
        rooms.set(roomCode, updated);

        activeClient = { ws, listenerId, roomCode };
        if (!roomSockets.has(roomCode)) {
          roomSockets.set(roomCode, new Set());
        }
        roomSockets.get(roomCode)!.add(activeClient);

        // Send full authoritative state to joining client
        ws.send(JSON.stringify({ type: 'room:state', state: updated }));
        // Broadcast join to everyone else
        broadcastToRoom(roomCode, { type: 'user:joined', listener });
        return;
      }

      if (!activeClient) return;
      const room = rooms.get(activeClient.roomCode);
      if (!room) return;

      if (type === 'playback:update') {
        const rawPlayback = msg.playback as {
          trackId?: string;
          isPlaying?: boolean;
          positionSec?: number;
          track?: Track;
        };
        if (!rawPlayback || !rawPlayback.trackId) return;

        const nextTrackId = String(rawPlayback.trackId);
        const preservedTrack =
          rawPlayback.track ??
          (room.playback.trackId === nextTrackId ? room.playback.track : undefined);

        const nextPlayback = {
          trackId: nextTrackId,
          isPlaying: Boolean(rawPlayback.isPlaying),
          positionSec: Number(rawPlayback.positionSec ?? 0),
          updatedAtMs: Date.now(),
          track: preservedTrack,
        };
        const actorName = String(msg.actorName || 'Listener');
        const event = {
          type: 'playback:update' as const,
          playback: nextPlayback,
          actorName,
        };
        rooms.set(activeClient.roomCode, applySyncEvent(room, event));
        broadcastToRoom(activeClient.roomCode, event);
        return;
      }

      if (type === 'queue:add') {
        const trackId = String(msg.trackId || '');
        if (!trackId) return;
        const event = { type: 'queue:added' as const, trackId };
        rooms.set(activeClient.roomCode, applySyncEvent(room, event));
        broadcastToRoom(activeClient.roomCode, event);
        return;
      }

      if (type === 'room:reaction') {
        const emoji = String(msg.emoji || '⚡').slice(0, 4);
        const senderName = String(msg.senderName || 'Listener').slice(0, 24);
        const reaction = {
          id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderName,
          emoji,
          timestampMs: Date.now(),
        };
        const event = { type: 'room:reaction' as const, reaction };
        rooms.set(activeClient.roomCode, applySyncEvent(room, event));
        broadcastToRoom(activeClient.roomCode, event);
      }
    });

    ws.on('close', () => {
      if (activeClient) {
        removeClientFromRoom(activeClient);
        activeClient = null;
      }
    });
  });

  function removeClientFromRoom(client: ClientSocketMeta) {
    const set = roomSockets.get(client.roomCode);
    if (set) {
      set.delete(client);
      if (set.size === 0) {
        roomSockets.delete(client.roomCode);
      }
    }
    const room = rooms.get(client.roomCode);
    if (!room) return;
    const remaining = room.listeners.filter((l) => l.id !== client.listenerId);
    const newHostId =
      room.hostId === client.listenerId ? (remaining[0]?.id ?? null) : room.hostId;
    const event = {
      type: 'user:left' as const,
      listenerId: client.listenerId,
      newHostId,
    };
    const nextRoom = applySyncEvent(room, event);
    rooms.set(client.roomCode, nextRoom);
    broadcastToRoom(client.roomCode, event);
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VIBIN server listening on http://localhost:${PORT}`);
  });
}

startServer();
