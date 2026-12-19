import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Disc3,
  Heart,
  Layers,
  ListMusic,
  ListPlus,
  Loader2,
  Mic2,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  User,
  Volume2,
} from 'lucide-react';
import {
  formatCompactCount,
  formatTime,
  getActiveLyricIndex,
  type LyricsResponse,
  type Track,
  type TrackDetailsResponse,
} from '../audio/mixLogic';
import { audioEngine } from '../audio/audioEngine';
import { PopToolButton } from './PopToolButton';

interface NowPlayingViewProps {
  track: Track;
  isPlaying: boolean;
  positionSec: number;
  volume: number;
  isLiked: boolean;
  roomCode: string | null;
  upNextTracks: Track[];
  contextLabel?: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleLike: (trackId: string) => void;
  onSelectTrack: (track: Track) => void;
  onLoadDeck: (deck: 'A' | 'B', track: Track) => void;
  onQueueTrack: (track: Track) => void;
  onEditJamInMixer: (jam: Track) => void;
  onOpenRoom: () => void;
}

type PlayerTab = 'lyrics' | 'info' | 'queue';

const FALLBACK_COVER = '/src/assets/images/cover_neon_drift_1797435165053.jpg';

const ACCENT_GLOW: Record<Track['accentColor'], string> = {
  cyan: 'shadow-[0_24px_80px_rgba(255,255,255,0.2)]',
  magenta: 'shadow-[0_24px_80px_rgba(255,70,100,0.3)]',
  violet: 'shadow-[0_24px_80px_rgba(255,255,255,0.22)]',
  lime: 'shadow-[0_24px_80px_rgba(255,70,100,0.28)]',
};

export const NowPlayingView: React.FC<NowPlayingViewProps> = ({
  track,
  isPlaying,
  positionSec,
  volume,
  isLiked,
  roomCode,
  upNextTracks,
  contextLabel,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleLike,
  onSelectTrack,
  onLoadDeck,
  onQueueTrack,
  onEditJamInMixer,
  onOpenRoom,
}) => {
  const [activeTab, setActiveTab] = useState<PlayerTab>(track.isJam ? 'info' : 'lyrics');
  const [lyrics, setLyrics] = useState<LyricsResponse | null>(null);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [details, setDetails] = useState<TrackDetailsResponse | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  // Close cleanly on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Prevent background page scroll while full player is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Reset tab when switching between jam mashup and regular song
  useEffect(() => {
    setActiveTab(track.isJam ? 'info' : 'lyrics');
  }, [track.id, track.isJam]);

  // Fetch real lyrics via /api/music/lyrics
  useEffect(() => {
    if (track.isJam) {
      setLyrics({ found: false, synced: [], plain: null });
      setIsLoadingLyrics(false);
      return;
    }
    let cancelled = false;
    setIsLoadingLyrics(true);
    setLyrics(null);

    const qs = new URLSearchParams({ title: track.title, artist: track.artist });
    fetch(`/api/music/lyrics?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : { found: false, synced: [], plain: null }))
      .then((data: LyricsResponse) => {
        if (!cancelled) setLyrics(data);
      })
      .catch(() => {
        if (!cancelled) setLyrics({ found: false, synced: [], plain: null });
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLyrics(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track.id, track.title, track.artist, track.isJam]);

  // Fetch enriched track & artist details for Audius tracks
  useEffect(() => {
    if (!track.id.startsWith('audius-')) {
      setDetails(null);
      setIsLoadingDetails(false);
      return;
    }
    const rawId = track.id.slice('audius-'.length);
    let cancelled = false;
    setIsLoadingDetails(true);
    setDetails(null);

    fetch(`/api/music/track-details/${encodeURIComponent(rawId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TrackDetailsResponse | null) => {
        if (!cancelled && data) setDetails(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track.id]);

  // Live audio visualizer spectrum canvas (draws once when paused to stay battery-friendly)
  useEffect(() => {
    let animId = 0;
    let alive = true;
    const bins = new Uint8Array(64);

    const drawFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const hasLive = audioEngine.getFrequencyData(bins);
          const barCount = 48;
          const gap = 3;
          const barWidth = (w - gap * (barCount - 1)) / barCount;

          for (let i = 0; i < barCount; i++) {
            const raw = hasLive
              ? bins[i % bins.length] / 255
              : isPlaying
                ? 0.22 + 0.52 * Math.abs(Math.sin(Date.now() / 240 + i * 0.35))
                : 0.1 + 0.12 * Math.abs(Math.sin(i * 0.55));
            const barHeight = Math.max(3, raw * h);
            const x = i * (barWidth + gap);
            const y = h - barHeight;
            const grad = ctx.createLinearGradient(x, y, x, h);
            grad.addColorStop(0, i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? '#FFE4E8' : '#A78BFA');
            grad.addColorStop(1, 'rgba(124, 58, 237, 0.22)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 2);
            ctx.fill();
          }
        }
      }
      if (alive && isPlaying) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      alive = false;
      cancelAnimationFrame(animId);
    };
  }, [isPlaying]);

  const syncedLines = lyrics?.synced ?? [];
  const activeLyricIdx = useMemo(
    () => getActiveLyricIndex(syncedLines, positionSec),
    [syncedLines, positionSec],
  );

  useEffect(() => {
    if (activeTab === 'lyrics' && activeLyricIdx >= 0 && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, activeTab]);

  const duration = Math.max(1, track.durationSec);
  const coverSrc = details?.coverUrlHigh || track.coverUrl || FALLBACK_COVER;
  const mood = details?.mood || track.mood;
  const description = details?.description || track.description;
  const tags = details?.tags || track.tags || [];
  const playCount = details?.playCount ?? track.playCount;
  const favoriteCount = details?.favoriteCount ?? track.favoriteCount;
  const releaseDate = details?.releaseDate || track.releaseDate;
  const artistBio = details?.artistBio || track.artistBio;
  const artistFollowers = details?.artistFollowers ?? track.artistFollowers;
  const artistHandle = details?.artistHandle || track.artistHandle;
  const releaseYear = releaseDate ? new Date(releaseDate).getFullYear() : null;

  const progressPct = Math.min(100, Math.max(0, (positionSec / duration) * 100));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Now Playing: ${track.title} by ${track.artist}`}
      data-testid="now-playing-view"
      className="fixed inset-0 z-50 bg-[#050204] text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Blurred Ambient Album Art Backdrop */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
        <img
          src={coverSrc}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_COVER;
          }}
          className="w-full h-full object-cover scale-110 blur-3xl opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0205]/70 via-[#080204]/82 to-[#050103]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_30%,rgba(255,68,98,0.28),transparent_48%),radial-gradient(circle_at_78%_70%,rgba(255,42,74,0.22),transparent_52%)]" />
      </div>

      {/* Header Controls */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 md:px-8 py-3.5 md:py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <PopToolButton
            neon="cyan"
            onClick={onClose}
            aria-label="Minimize full player"
            icon={<ChevronDown className="w-5 h-5" />}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/18 text-white flex items-center justify-center shrink-0 cursor-pointer"
          />
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-widest text-white font-semibold truncate">
              Now Playing
            </p>
            <p className="text-xs text-slate-300 truncate">
              {contextLabel || track.album || track.language || track.genre}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <PopToolButton
            neon="cyan"
            onClick={() => {
              onLoadDeck('A', track);
              onClose();
            }}
            aria-label={`Load ${track.title} to Deck A`}
            title="Load to Mixer Deck A"
            icon={<Layers className="w-3.5 h-3.5" />}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono-tabular text-white bg-white/12 border border-white/35 hover:bg-white/12 cursor-pointer"
          >
            <span>Deck A</span>
          </PopToolButton>
          <PopToolButton
            neon="magenta"
            onClick={() => {
              onLoadDeck('B', track);
              onClose();
            }}
            aria-label={`Load ${track.title} to Deck B`}
            title="Load to Mixer Deck B"
            icon={<Layers className="w-3.5 h-3.5" />}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono-tabular text-white bg-white/12 border border-white/35 hover:bg-white/12 cursor-pointer"
          >
            <span>Deck B</span>
          </PopToolButton>
          <PopToolButton
            neon="violet"
            onClick={() => {
              onQueueTrack(track);
              onClose();
            }}
            aria-label={`Queue ${track.title} in Listen Together`}
            title="Queue in Listen Together"
            icon={<ListPlus className="w-4 h-4" />}
            className="p-2 rounded-lg bg-white/10 text-slate-200 hover:text-white hover:bg-white/15 cursor-pointer"
          />
          {roomCode && (
            <PopToolButton
              neon="cyan"
              onClick={() => {
                onOpenRoom();
                onClose();
              }}
              aria-label={`Active sync room ${roomCode}`}
              icon={<Radio className="w-3.5 h-3.5 text-white" />}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/12 border border-white/35 text-xs font-mono-tabular text-white cursor-pointer"
            >
              <span>{roomCode}</span>
            </PopToolButton>
          )}
        </div>
      </header>

      {/* Main Split Stage */}
      <div className="relative z-10 flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-5 md:px-10 py-5 md:py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,370px)_1fr] gap-6 lg:gap-10 items-start">
          {/* LEFT: Full Cover Art, Metadata & Interactive Controls */}
          <div className="flex flex-col items-center lg:items-stretch space-y-4">
            <div
              className={`relative w-full max-w-[320px] sm:max-w-[350px] lg:max-w-[370px] aspect-square rounded-2xl overflow-hidden border border-white/15 bg-[#100509] ${ACCENT_GLOW[track.accentColor]}`}
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_25%,rgba(255,70,100,0.22),transparent_60%),radial-gradient(circle_at_75%_75%,rgba(255,255,255,0.12),transparent_60%)]"
              >
                <Disc3 className="w-16 h-16 text-white" />
              </div>
              <img
                src={coverSrc}
                alt={`${track.title} full cover artwork`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = FALLBACK_COVER;
                }}
                className="relative w-full h-full object-cover"
              />
            </div>

            {/* Live Visualizer */}
            <canvas
              ref={canvasRef}
              width={400}
              height={32}
              data-testid="full-player-spectrum"
              aria-hidden="true"
              className="w-full max-w-[350px] lg:max-w-[370px] h-8 rounded-lg opacity-90"
            />

            {/* Title & Artist */}
            <div className="w-full max-w-[350px] lg:max-w-[370px] flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <h1 className="font-display text-xl md:text-2xl font-bold text-white leading-tight break-words line-clamp-2">
                  {track.title}
                </h1>
                <p className="text-sm text-white font-medium truncate">
                  {track.artist}
                </p>
                <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>{track.genre}</span>
                  {track.language && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{track.language}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{track.bpm} BPM</span>
                  {releaseYear && Number.isFinite(releaseYear) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{releaseYear}</span>
                    </>
                  )}
                </p>
              </div>
              <PopToolButton
                neon="magenta"
                onClick={() => onToggleLike(track.id)}
                aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                icon={
                  <Heart
                    className={`w-5 h-5 ${isLiked ? 'fill-white text-white' : 'text-slate-300'}`}
                  />
                }
                className="p-2.5 rounded-full bg-white/[0.06] hover:bg-white/12 cursor-pointer shrink-0"
              />
            </div>

            {/* Interactive Scrub Bar */}
            <div className="w-full max-w-[350px] lg:max-w-[370px] space-y-1.5">
              <div className="relative flex items-center h-5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-gradient-to-r from-white via-rose-100 to-white z-[1]"
                  style={{ width: `${progressPct}%` }}
                />
                <input
                  type="range"
                  aria-label="Seek full player track position"
                  min={0}
                  max={duration}
                  step={1}
                  value={Math.min(duration, Math.floor(positionSec))}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  className="neon-slider w-full relative z-10 m-0"
                />
              </div>
              <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400">
                <span>{formatTime(positionSec)}</span>
                <span>{track.durationSec >= 60 ? 'Full Track' : '30s Preview'}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Main Transport Controls */}
            <div className="w-full max-w-[350px] lg:max-w-[370px] flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 mx-auto">
                <PopToolButton
                  neon="cyan"
                  onClick={onPrev}
                  aria-label="Previous track"
                  icon={<SkipBack className="w-5 h-5" />}
                  className="p-3 rounded-full bg-white/[0.06] text-slate-200 hover:bg-white/12 hover:text-white cursor-pointer"
                />
                <PopToolButton
                  neon="cyan"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause playback' : 'Play track'}
                  icon={
                    isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )
                  }
                  className="w-14 h-14 rounded-full flex items-center justify-center neon-white-btn cursor-pointer"
                />
                <PopToolButton
                  neon="cyan"
                  onClick={onNext}
                  aria-label="Next track"
                  icon={<SkipForward className="w-5 h-5" />}
                  className="p-3 rounded-full bg-white/[0.06] text-slate-200 hover:bg-white/12 hover:text-white cursor-pointer"
                />
              </div>
            </div>

            {/* Volume + Mobile Mixer Shortcuts */}
            <div className="w-full max-w-[350px] lg:max-w-[370px] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 flex-1">
                <Volume2 className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <input
                  type="range"
                  aria-label="Full player master volume"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="neon-slider w-full m-0"
                />
                <span className="text-[11px] font-mono-tabular text-slate-400 w-8 text-right">
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </div>

            <div className="flex sm:hidden items-center justify-center gap-2 w-full max-w-[350px]">
              <PopToolButton
                neon="cyan"
                onClick={() => {
                  onLoadDeck('A', track);
                  onClose();
                }}
                icon={<Layers className="w-3.5 h-3.5" />}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono-tabular text-white bg-white/12 border border-white/35 cursor-pointer"
              >
                <span>Load Deck A</span>
              </PopToolButton>
              <PopToolButton
                neon="magenta"
                onClick={() => {
                  onLoadDeck('B', track);
                  onClose();
                }}
                icon={<Layers className="w-3.5 h-3.5" />}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono-tabular text-white bg-white/12 border border-white/35 cursor-pointer"
              >
                <span>Load Deck B</span>
              </PopToolButton>
            </div>
          </div>

          {/* RIGHT: Interactive Tabs — Lyrics, Artist & Info, Up Next */}
          <div className="flex flex-col min-w-0 rounded-2xl border border-rose-400/15 bg-[#0D0408]/88 overflow-hidden lg:h-[calc(100vh-132px)]">
            <div
              role="tablist"
              aria-label="Song details tabs"
              className="grid grid-cols-3 border-b border-white/10 p-1.5 gap-1.5 bg-white/[0.03] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'lyrics'}
                onClick={() => setActiveTab('lyrics')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'lyrics'
                    ? 'bg-white/12 text-white border border-white/35'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Mic2 className="w-4 h-4 shrink-0" />
                <span>Lyrics</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'info'}
                onClick={() => setActiveTab('info')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'info'
                    ? 'bg-white/12 text-white border border-white/35'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span>Artist & Info</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'queue'}
                onClick={() => setActiveTab('queue')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs md:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'queue'
                    ? 'bg-white/12 text-white border border-white/35'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <ListMusic className="w-4 h-4 shrink-0" />
                <span>Up Next</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 md:p-7">
              {/* LYRICS TAB */}
              {activeTab === 'lyrics' && (
                <div data-testid="now-playing-lyrics-panel" className="space-y-4">
                  {isLoadingLyrics ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin text-white" />
                      <p className="text-sm">Searching synced lyrics for {track.title}...</p>
                    </div>
                  ) : syncedLines.length > 0 ? (
                    <div className="space-y-2.5 pb-16">
                      <p className="text-[11px] uppercase tracking-widest text-white font-medium mb-4">
                        Synced lyrics · Click any line to jump
                        {lyrics?.matchedArtist ? ` · ${lyrics.matchedArtist}` : ''}
                      </p>
                      {syncedLines.map((line, i) => {
                        const isActive = i === activeLyricIdx;
                        const isPast = activeLyricIdx > i;
                        return (
                          <button
                            key={`${line.timeSec}-${i}`}
                            ref={isActive ? activeLyricRef : null}
                            type="button"
                            onClick={() => onSeek(line.timeSec)}
                            className={`w-full text-left flex items-baseline gap-3 py-1.5 px-2.5 rounded-lg transition-all cursor-pointer ${
                              isActive
                                ? 'text-white text-xl md:text-2xl font-display font-bold bg-white/12'
                                : isPast
                                  ? 'text-slate-400 text-base md:text-lg hover:text-slate-200 hover:bg-white/[0.04]'
                                  : 'text-slate-500 text-base md:text-lg hover:text-slate-200 hover:bg-white/[0.04]'
                            }`}
                          >
                            <span className="text-[11px] font-mono-tabular text-white shrink-0 w-10">
                              {formatTime(line.timeSec)}
                            </span>
                            <span className="leading-snug">{line.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : lyrics?.plain ? (
                    <div className="space-y-4">
                      <p className="text-[11px] uppercase tracking-widest text-white font-medium">
                        Lyrics {lyrics.matchedArtist ? `· ${lyrics.matchedArtist}` : ''}
                      </p>
                      <div className="space-y-2 text-base md:text-lg leading-relaxed text-slate-200 whitespace-pre-line font-medium">
                        {lyrics.plain}
                      </div>
                    </div>
                  ) : lyrics?.instrumental ? (
                    <div className="py-16 text-center space-y-3">
                      <Sparkles className="w-9 h-9 text-white mx-auto" />
                      <h2 className="font-display text-lg font-semibold text-white">
                        Instrumental Track
                      </h2>
                      <p className="text-sm text-slate-400 max-w-sm mx-auto">
                        Sit back and enjoy the beats — or load it onto Deck A / B in Mix Studio to
                        mash it up with vocals.
                      </p>
                    </div>
                  ) : (
                    <div className="py-14 text-center space-y-3">
                      <Mic2 className="w-9 h-9 text-white mx-auto" />
                      <h2 className="font-display text-lg font-semibold text-white">
                        {track.isJam
                          ? 'Custom MY JAMS Mashup'
                          : 'Lyrics unavailable for this upload'}
                      </h2>
                      <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                        {track.isJam
                          ? 'This track blends multiple stems from Mix Studio. Open Artist & Info to view the exact deck recipe.'
                          : 'Some independent remixes, instrumentals, and live edits do not have published lyrics yet. Check Artist & Info for mood, bio, and track details.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('info')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 text-white hover:bg-white/15 cursor-pointer mt-2"
                      >
                        <User className="w-4 h-4" />
                        <span>View Artist & Info</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ARTIST & INFO TAB */}
              {activeTab === 'info' && (
                <div data-testid="now-playing-info-panel" className="space-y-6">
                  {/* Artist Card */}
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] uppercase tracking-widest text-white font-semibold">
                          Artist
                        </p>
                        <h2 className="font-display text-xl font-bold text-white truncate">
                          {track.artist}
                        </h2>
                        {artistHandle && (
                          <p className="text-xs text-slate-400 font-mono-tabular">
                            @{artistHandle}
                          </p>
                        )}
                      </div>
                      {typeof artistFollowers === 'number' && (
                        <div className="text-right shrink-0">
                          <p className="text-sm font-mono-tabular font-semibold text-white">
                            {formatCompactCount(artistFollowers)}
                          </p>
                          <p className="text-[11px] text-slate-400">Followers</p>
                        </div>
                      )}
                    </div>
                    {isLoadingDetails ? (
                      <p className="text-xs text-slate-400">Loading artist profile...</p>
                    ) : artistBio ? (
                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {artistBio}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400">
                        {track.isJam
                          ? 'Created inside VIBIN Mix Studio and saved to your MY JAMS playlist.'
                          : `Featured ${track.language || track.genre} artist streaming in full length on VIBIN.`}
                      </p>
                    )}
                  </div>

                  {/* Quick Track Facts */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] text-slate-400">Duration</p>
                      <p className="text-sm font-mono-tabular font-semibold text-white mt-0.5">
                        {formatTime(duration)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] text-slate-400">Tempo</p>
                      <p className="text-sm font-mono-tabular font-semibold text-white mt-0.5">
                        {track.bpm} BPM
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] text-slate-400">Plays</p>
                      <p className="text-sm font-mono-tabular font-semibold text-white mt-0.5">
                        {formatCompactCount(playCount)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="text-[11px] text-slate-400">Likes</p>
                      <p className="text-sm font-mono-tabular font-semibold text-white mt-0.5">
                        {formatCompactCount(favoriteCount)}
                      </p>
                    </div>
                  </div>

                  {/* Mood, Tags & Description */}
                  {(mood || tags.length > 0 || description) && (
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-white">
                        About this song
                      </h3>
                      {description && (
                        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                          {description}
                        </p>
                      )}
                      {(mood || tags.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                          {mood && (
                            <span className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/35 text-white">
                              Mood: {mood}
                            </span>
                          )}
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10 text-slate-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* MY JAMS Mashup Recipe Breakdown */}
                  {track.isJam && track.mashupRecipe && (
                    <div className="rounded-xl border border-white/35 bg-white/[0.10] p-5 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] uppercase tracking-widest text-white font-semibold">
                            Mix Studio Recipe
                          </p>
                          <h3 className="font-display text-base font-bold text-white">
                            Master {Math.round(track.mashupRecipe.masterBpm)} BPM · Echo{' '}
                            {Math.round(track.mashupRecipe.echoMix * 100)}%
                          </h3>
                        </div>
                        <PopToolButton
                          neon="lime"
                          onClick={() => {
                            onEditJamInMixer(track);
                            onClose();
                          }}
                          icon={<Sliders className="w-4 h-4" />}
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold neon-white-btn cursor-pointer shrink-0"
                        >
                          <span>Remix</span>
                        </PopToolButton>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg bg-black/30 border border-white/35 p-3 space-y-1">
                          <p className="font-mono-tabular text-white font-semibold">Deck A</p>
                          <p className="text-white font-medium truncate">
                            {track.mashupRecipe.deckA.trackSnapshot?.title ??
                              track.mashupRecipe.deckA.trackId}
                          </p>
                          <p className="text-slate-400">
                            Stems:{' '}
                            {Object.entries(track.mashupRecipe.deckA.stems)
                              .filter(([, on]) => on)
                              .map(([k]) => k)
                              .join(', ') || 'muted'}
                          </p>
                        </div>
                        <div className="rounded-lg bg-black/30 border border-white/35 p-3 space-y-1">
                          <p className="font-mono-tabular text-white font-semibold">Deck B</p>
                          <p className="text-white font-medium truncate">
                            {track.mashupRecipe.deckB.trackSnapshot?.title ??
                              track.mashupRecipe.deckB.trackId}
                          </p>
                          <p className="text-slate-400">
                            Stems:{' '}
                            {Object.entries(track.mashupRecipe.deckB.stems)
                              .filter(([, on]) => on)
                              .map(([k]) => k)
                              .join(', ') || 'muted'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* UP NEXT TAB */}
              {activeTab === 'queue' && (
                <div data-testid="now-playing-queue-panel" className="space-y-2">
                  <p className="text-[11px] uppercase tracking-widest text-white font-semibold mb-3">
                    Up Next & Similar ({upNextTracks.length})
                  </p>
                  {upNextTracks.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">
                      No upcoming tracks queued yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.07] rounded-xl border border-white/10 bg-black/20">
                      {upNextTracks.map((item, idx) => {
                        const isCurrent = item.id === track.id;
                        return (
                          <button
                            key={`${item.id}-${idx}`}
                            type="button"
                            onClick={() => onSelectTrack(item)}
                            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                              isCurrent ? 'bg-white/12' : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <img
                              src={item.coverUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = FALLBACK_COVER;
                              }}
                              className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-sm font-semibold truncate ${
                                  isCurrent ? 'text-white' : 'text-white'
                                }`}
                              >
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                {item.artist}
                                {item.language ? ` · ${item.language}` : ''}
                              </p>
                            </div>
                            <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
                              {formatTime(item.durationSec)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
