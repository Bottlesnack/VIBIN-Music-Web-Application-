export type StemType = 'drums' | 'bass' | 'melody';

export interface StemMask {
  drums: boolean;
  bass: boolean;
  melody: boolean;
}

export interface DeckSettings {
  trackId: string;
  gain: number; // 0..1
  eqLow: number; // -12..12 dB
  eqMid: number; // -12..12 dB
  eqHigh: number; // -12..12 dB
  filterCutoff: number; // 0..1 (normalized 200Hz..18000Hz)
  stems: StemMask;
  trackSnapshot?: Track;
}

export interface MashupRecipe {
  deckA: DeckSettings;
  deckB: DeckSettings;
  crossfader: number; // -1 (Deck A) .. 0 (Center) .. 1 (Deck B)
  masterBpm: number;
  echoMix: number; // 0..1
}

export interface SynthPreset {
  rootMidi: number;
  scale: number[];
  bassPattern: number[];
  leadPattern: number[];
  kickStyle: 'four-on-floor' | 'breakbeat' | 'halftime' | 'ukg';
  waveform: 'sawtooth' | 'triangle' | 'square' | 'sine';
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  genre: string;
  language?: string;
  album?: string;
  bpm: number;
  musicalKey: string;
  durationSec: number;
  coverUrl: string;
  audioUrl?: string;
  accentColor: 'cyan' | 'magenta' | 'violet' | 'lime';
  synthPreset: SynthPreset;
  isJam?: boolean;
  mashupRecipe?: MashupRecipe;
  createdAt?: string;
  description?: string;
  mood?: string;
  tags?: string[];
  playCount?: number;
  favoriteCount?: number;
  releaseDate?: string;
  artistBio?: string;
  artistFollowers?: number;
  artistHandle?: string;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Equal-power crossfader law:
 * crossfader = -1 -> { gainA: 1, gainB: 0 }
 * crossfader =  0 -> { gainA: ~0.707, gainB: ~0.707 }
 * crossfader =  1 -> { gainA: 0, gainB: 1 }
 */
export function calculateCrossfadeGains(crossfader: number): {
  gainA: number;
  gainB: number;
} {
  const clamped = clamp(crossfader, -1, 1);
  const normalized = (clamped + 1) / 2; // 0..1
  const angle = normalized * (Math.PI / 2);
  return {
    gainA: Number(Math.cos(angle).toFixed(4)),
    gainB: Number(Math.sin(angle).toFixed(4)),
  };
}

/**
 * Calculates clamped playback speed multiplier to tempo-sync a track.
 */
export function calculatePlaybackRate(sourceBpm: number, targetBpm: number): number {
  if (sourceBpm <= 0 || targetBpm <= 0) return 1;
  return clamp(Number((targetBpm / sourceBpm).toFixed(4)), 0.5, 2.0);
}

/**
 * Computes synchronized playback position taking elapsed wall-clock time into account.
 */
export function computeSyncedPosition(
  basePosSec: number,
  updatedAtMs: number,
  isPlaying: boolean,
  nowMs: number,
  durationSec: number,
): number {
  const safeDuration = Math.max(1, durationSec);
  const elapsedSec = isPlaying ? Math.max(0, (nowMs - updatedAtMs) / 1000) : 0;
  const raw = basePosSec + elapsedSec;
  if (raw >= safeDuration) {
    return raw % safeDuration;
  }
  return clamp(raw, 0, safeDuration);
}

export function validateJamTitle(title: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = title.trim();
  if (!trimmed) {
    return { valid: false, trimmed: '', error: 'Give your mashup a title before saving.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, trimmed, error: 'Title must be at least 2 characters.' };
  }
  if (trimmed.length > 60) {
    return { valid: false, trimmed, error: 'Title must be 60 characters or fewer.' };
  }
  return { valid: true, trimmed };
}

export function buildJamTrack(params: {
  id: string;
  title: string;
  recipe: MashupRecipe;
  trackA: Track;
  trackB: Track;
  coverUrl: string;
  createdAt?: string;
}): Track {
  const { id, title, recipe, trackA, trackB, coverUrl, createdAt } = params;
  const durationSec = Math.round(Math.max(trackA.durationSec, trackB.durationSec));
  const enrichedRecipe: MashupRecipe = {
    ...recipe,
    deckA: {
      ...recipe.deckA,
      trackSnapshot: { ...trackA, mashupRecipe: undefined },
    },
    deckB: {
      ...recipe.deckB,
      trackSnapshot: { ...trackB, mashupRecipe: undefined },
    },
  };
  return {
    id,
    title: title.trim(),
    artist: `${trackA.artist} × ${trackB.artist}`,
    genre: 'MY JAMS Mashup',
    language:
      trackA.language && trackB.language && trackA.language !== trackB.language
        ? `${trackA.language} × ${trackB.language}`
        : trackA.language ?? trackB.language,
    bpm: Math.round(recipe.masterBpm),
    musicalKey: `${trackA.musicalKey} / ${trackB.musicalKey}`,
    durationSec,
    coverUrl,
    accentColor: recipe.crossfader <= 0 ? 'cyan' : 'magenta',
    synthPreset: trackA.synthPreset,
    isJam: true,
    mashupRecipe: enrichedRecipe,
    createdAt: createdAt ?? new Date().toISOString(),
  };
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ALLOWED_AUDIO_HOSTS = new Set(['audio-ssl.itunes.apple.com']);

export function isAllowedAudioStreamUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.port !== '') return false;
    return (
      ALLOWED_AUDIO_HOSTS.has(parsed.hostname) ||
      parsed.hostname.endsWith('.mzstatic.com')
    );
  } catch {
    return false;
  }
}

export interface AudiusApiTrack {
  id: string;
  title?: string;
  genre?: string;
  duration?: number;
  bpm?: number;
  mood?: string;
  tags?: string | null;
  description?: string | null;
  play_count?: number;
  favorite_count?: number;
  release_date?: string;
  is_streamable?: boolean;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  } | null;
  user?: {
    id?: string;
    name?: string;
    handle?: string;
    bio?: string | null;
    follower_count?: number;
  } | null;
}

const AUDIUS_ID_REGEX = /^[a-zA-Z0-9_-]{3,24}$/;

export function isValidAudiusTrackId(id: string): boolean {
  return AUDIUS_ID_REGEX.test(id);
}

const TRACK_ACCENTS: Array<'cyan' | 'magenta' | 'violet' | 'lime'> = [
  'cyan',
  'magenta',
  'violet',
  'lime',
];

export function mapAudiusTrack(
  item: AudiusApiTrack,
  index: number,
  languageLabel: string,
  fallbackCoverUrl: string,
  fallbackPreset: SynthPreset,
): Track | null {
  if (!item?.id || !isValidAudiusTrackId(item.id)) return null;
  if (item.is_streamable === false) return null;
  const durationSec = Math.round(Number(item.duration ?? 0));
  if (durationSec < 60 || durationSec > 1200) return null;

  const title = (item.title || '').trim();
  if (!title) return null;

  const artist = (item.user?.name || item.user?.handle || 'Independent Artist').trim();
  const coverUrl =
    item.artwork?.['480x480'] ||
    item.artwork?.['1000x1000'] ||
    item.artwork?.['150x150'] ||
    fallbackCoverUrl;
  const bpm =
    item.bpm && item.bpm >= 60 && item.bpm <= 190
      ? Math.round(item.bpm)
      : 118 + (index % 16);

  const parsedTags =
    typeof item.tags === 'string'
      ? item.tags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6)
      : undefined;

  return {
    id: `audius-${item.id}`,
    title,
    artist,
    genre: item.genre || 'Global Mix',
    language: languageLabel,
    bpm,
    musicalKey: 'Full',
    durationSec,
    coverUrl,
    audioUrl: `/api/music/audius-stream/${encodeURIComponent(item.id)}`,
    accentColor: TRACK_ACCENTS[index % TRACK_ACCENTS.length],
    synthPreset: fallbackPreset,
    description: (item.description || '').trim() || undefined,
    mood: (item.mood || '').trim() || undefined,
    tags: parsedTags && parsedTags.length > 0 ? parsedTags : undefined,
    playCount: typeof item.play_count === 'number' ? item.play_count : undefined,
    favoriteCount: typeof item.favorite_count === 'number' ? item.favorite_count : undefined,
    releaseDate: item.release_date || undefined,
    artistBio: (item.user?.bio || '').trim() || undefined,
    artistFollowers:
      typeof item.user?.follower_count === 'number' ? item.user.follower_count : undefined,
    artistHandle: item.user?.handle || undefined,
  };
}

export interface PlaylistCollection {
  id: string;
  title: string;
  subtitle: string;
  creator: string;
  language: string;
  genre: string;
  isAlbum: boolean;
  coverUrl: string;
  trackCount: number;
  tracks?: Track[];
  accentColor: 'cyan' | 'magenta' | 'violet' | 'lime';
  audiusId?: string;
}

export interface AudiusApiPlaylist {
  id: string;
  playlist_name?: string;
  description?: string;
  is_album?: boolean;
  playlist_contents?: Array<{ track_id?: string }>;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  } | null;
  user?: {
    name?: string;
    handle?: string;
  } | null;
}

export function mapAudiusPlaylist(
  item: AudiusApiPlaylist,
  index: number,
  languageLabel: string,
  genreLabel: string,
  fallbackCoverUrl: string,
): PlaylistCollection | null {
  if (!item?.id || !isValidAudiusTrackId(item.id)) return null;
  const title = (item.playlist_name || '').trim();
  if (!title) return null;
  const trackCount = Array.isArray(item.playlist_contents) ? item.playlist_contents.length : 0;
  if (trackCount < 3) return null;

  const creator = (item.user?.name || item.user?.handle || 'Curated Community').trim();
  const coverUrl =
    item.artwork?.['480x480'] ||
    item.artwork?.['1000x1000'] ||
    item.artwork?.['150x150'] ||
    fallbackCoverUrl;

  return {
    id: `audius-pl-${item.id}`,
    audiusId: item.id,
    title,
    subtitle:
      (item.description || '').trim().slice(0, 90) ||
      `${trackCount} full tracks · ${languageLabel}`,
    creator,
    language: languageLabel,
    genre: genreLabel,
    isAlbum: Boolean(item.is_album),
    coverUrl,
    trackCount,
    accentColor: TRACK_ACCENTS[index % TRACK_ACCENTS.length],
  };
}

export function buildCuratedLanguagePlaylist(params: {
  id: string;
  title: string;
  subtitle: string;
  language: string;
  genre: string;
  isAlbum: boolean;
  tracks: Track[];
  fallbackCoverUrl: string;
  accentIndex?: number;
}): PlaylistCollection | null {
  const { id, title, subtitle, language, genre, isAlbum, tracks, fallbackCoverUrl, accentIndex = 0 } = params;
  if (!tracks || tracks.length === 0) return null;
  return {
    id,
    title,
    subtitle,
    creator: 'VIBIN Charts',
    language,
    genre,
    isAlbum,
    coverUrl: tracks[0]?.coverUrl || fallbackCoverUrl,
    trackCount: tracks.length,
    tracks,
    accentColor: TRACK_ACCENTS[accentIndex % TRACK_ACCENTS.length],
  };
}

export function filterSimilarTracks(
  candidates: Track[],
  excludeIds: string[],
  limit = 8,
): Track[] {
  const excluded = new Set(excludeIds);
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of candidates) {
    if (excluded.has(t.id) || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsResponse {
  found: boolean;
  source?: 'lrclib';
  synced: LyricLine[];
  plain: string | null;
  matchedTitle?: string;
  matchedArtist?: string;
  instrumental?: boolean;
}

export interface TrackDetailsResponse {
  description?: string;
  mood?: string;
  tags?: string[];
  playCount?: number;
  favoriteCount?: number;
  releaseDate?: string;
  artistBio?: string;
  artistFollowers?: number;
  artistHandle?: string;
  coverUrlHigh?: string;
}

/**
 * Strips common upload suffixes (remix, 8D, lofi, parentheses, language tags)
 * so lyrics search hits clean song titles.
 */
export function cleanTrackTitleForLyrics(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/\(.*?\)|\[.*?\]|\{.*?\}/g, ' ')
    .replace(
      /\b(from|official|video|audio|lyrics|lyric|remix|mixtape|mashup|cover|8d|lofi|lo-fi|slowed|reverb|edit|flip|version|full\s+song|song|tamil|hindi|telugu|malayalam|kannada|punjabi|bengali|marathi|dj)\b/gi,
      ' ',
    )
    .replace(/[_|]+/g, ' ')
    .replace(/\s+-\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || rawTitle.trim();
}

const LRC_LINE_REGEX = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

/**
 * Parses LRC-formatted synchronized lyrics into sorted timestamped lines.
 */
export function parseSyncedLyrics(lrc: string): LyricLine[] {
  if (!lrc) return [];
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const match = rawLine.trim().match(LRC_LINE_REGEX);
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const fracRaw = match[3] || '0';
    const frac = Number(fracRaw.padEnd(3, '0')) / 1000;
    const text = match[4].trim();
    if (!text) continue;
    lines.push({ timeSec: Number((mins * 60 + secs + frac).toFixed(2)), text });
  }
  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

/**
 * Returns the index of the active lyric line for a given playback position.
 */
export function getActiveLyricIndex(lines: LyricLine[], positionSec: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeSec <= positionSec + 0.15) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function formatCompactCount(count?: number): string {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return '—';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(Math.round(count));
}

/**
 * Sorts tracks descending by play count (preserving input order on ties).
 */
export function sortTracksByPopularity(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => (b.playCount ?? 0) - (a.playCount ?? 0));
}

/**
 * Formats the combined duration of all tracks in a playlist (e.g. "1 hr 24 min" or "38 min").
 */
export function formatTotalDuration(tracks: Track[]): string {
  const totalSec = tracks.reduce(
    (sum, t) => sum + (Number.isFinite(t.durationSec) && t.durationSec > 0 ? t.durationSec : 0),
    0,
  );
  if (totalSec <= 0) return '0 min';
  const totalMinutes = Math.round(totalSec / 60);
  if (totalMinutes < 1) return `${Math.round(totalSec)} sec`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} min`;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

/**
 * Filters a playlist's tracks by title, artist, genre, or language without mutating order.
 */
export function filterPlaylistTracks(tracks: Track[], query: string): Track[] {
  const q = query.trim().toLowerCase();
  if (!q) return tracks;
  return tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      (t.language ?? '').toLowerCase().includes(q),
  );
}

export interface GlobalDeckSearchResult {
  query: string;
  matchedTrack: Track | null;
  artistName: string | null;
  artistTopSong: Track | null;
  artistTopTracks: Track[];
  results: Track[];
}

