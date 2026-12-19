import React, { useEffect, useRef } from 'react';
import {
  Disc3,
  Heart,
  Maximize2,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
} from 'lucide-react';
import { formatTime, type Track } from '../audio/mixLogic';
import { audioEngine } from '../audio/audioEngine';
import { PopToolButton } from './PopToolButton';

interface BottomPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  positionSec: number;
  volume: number;
  isLiked: boolean;
  roomCode: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleLike: (trackId: string) => void;
  onSendToMixer: (track: Track) => void;
  onOpenRoom: () => void;
  onExpand: () => void;
}

export const BottomPlayer: React.FC<BottomPlayerProps> = ({
  track,
  isPlaying,
  positionSec,
  volume,
  isLiked,
  roomCode,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleLike,
  onSendToMixer,
  onOpenRoom,
  onExpand,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let animId = 0;
    const bins = new Uint8Array(32);

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const hasLive = audioEngine.getFrequencyData(bins);
          const barCount = 24;
          const gap = 3;
          const barWidth = (w - gap * (barCount - 1)) / barCount;

          for (let i = 0; i < barCount; i++) {
            const raw = hasLive
              ? bins[i % bins.length] / 255
              : isPlaying
                ? 0.25 + 0.5 * Math.abs(Math.sin(Date.now() / 220 + i * 0.45))
                : 0.1;
            const barHeight = Math.max(3, raw * h);
            const x = i * (barWidth + gap);
            const y = h - barHeight;
            const grad = ctx.createLinearGradient(x, y, x, h);
            grad.addColorStop(0, '#FFFFFF');
            grad.addColorStop(1, 'rgba(255, 255, 255, 0.22)');
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, barWidth, barHeight);
          }
        }
      }
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  if (!track) return null;

  const duration = Math.max(1, track.durationSec);

  return (
    <footer
      aria-label="Audio playback bar"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#0A0306]/90 backdrop-blur-2xl border-t border-rose-400/20 px-3 md:px-6 py-2 md:py-2.5 shadow-[0_-12px_40px_rgba(0,0,0,0.72)]"
    >
      <div className="max-w-[1440px] mx-auto flex md:grid md:grid-cols-[1.1fr_1.4fr_0.9fr] items-center justify-between gap-2 md:gap-6">
        {/* Track Info (click to open full-screen Now Playing player) */}
        <div className="flex items-center gap-2.5 md:gap-3 min-w-0 flex-1 md:flex-none">
          <button
            type="button"
            onClick={onExpand}
            aria-label={`Open full player for ${track.title}`}
            className="flex items-center gap-2.5 md:gap-3 min-w-0 flex-1 text-left group cursor-pointer rounded-lg p-1 -m-1 hover:bg-white/[0.06] transition-colors"
          >
            <div className="relative w-10 h-10 md:w-12 md:h-12 rounded-lg overflow-hidden border border-white/15 shrink-0 bg-black flex items-center justify-center group-hover:border-white/60 transition-colors">
              <img
                src={track.coverUrl}
                alt={`${track.title} cover art`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/src/assets/images/cover_neon_drift_1797435165053.jpg';
                }}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <p className="text-xs md:text-sm font-semibold text-white group-hover:drop- truncate transition-all">
                  {track.title}
                </p>
                {track.isJam && (
                  <Disc3 className="w-3.5 h-3.5 text-white drop- shrink-0" aria-label="Mashup jam" />
                )}
              </div>
              <p className="text-[11px] md:text-xs text-slate-400 truncate">
                {track.artist} <span aria-hidden="true">·</span>{' '}
                <span className="font-mono-tabular">{track.bpm} BPM</span>
              </p>
            </div>
          </button>
          <PopToolButton
            neon="magenta"
            onClick={() => onToggleLike(track.id)}
            aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
            icon={
              <Heart
                className={`w-4 h-4 ${isLiked ? 'fill-white text-white drop-' : 'text-white/75'}`}
              />
            }
            className="hidden sm:inline-flex p-2 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
          />
        </div>

        {/* Transport & Scrub Bar */}
        <div className="flex flex-col items-center gap-1 md:gap-1.5 shrink-0 md:w-full">
          <div className="flex items-center gap-2 md:gap-4">
            <PopToolButton
              neon="cyan"
              onClick={onPrev}
              aria-label="Previous track"
              icon={<SkipBack className="w-4 h-4" />}
              className="p-1.5 md:p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 cursor-pointer"
            />
            <PopToolButton
              neon="cyan"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause playback' : 'Play track'}
              icon={
                isPlaying ? (
                  <Pause className="w-4 h-4 md:w-5 md:h-5 fill-current" />
                ) : (
                  <Play className="w-4 h-4 md:w-5 md:h-5 fill-current ml-0.5" />
                )
              }
              className="neon-white-btn w-9 h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center cursor-pointer"
            />
            <PopToolButton
              neon="cyan"
              onClick={onNext}
              aria-label="Next track"
              icon={<SkipForward className="w-4 h-4" />}
              className="p-1.5 md:p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 cursor-pointer"
            />
          </div>

          <div className="hidden md:flex items-center gap-3 w-full max-w-lg">
            <span className="text-[11px] font-mono-tabular text-slate-400 w-9 text-right">
              {formatTime(positionSec)}
            </span>
            <input
              type="range"
              aria-label="Seek track position"
              min={0}
              max={duration}
              step={1}
              value={Math.min(duration, Math.floor(positionSec))}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="neon-slider flex-1"
            />
            <span className="text-[11px] font-mono-tabular text-slate-400 w-9">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Spectrum, Mixer Shortcut, Room Status & Volume */}
        <div className="hidden md:flex items-center justify-end gap-3">
          <canvas
            ref={canvasRef}
            width={110}
            height={28}
            data-testid="player-spectrum"
            aria-hidden="true"
            className="rounded opacity-90"
          />

          {roomCode && (
            <PopToolButton
              neon="cyan"
              onClick={onOpenRoom}
              aria-label={`Active sync room ${roomCode}`}
              icon={<Radio className="w-3.5 h-3.5 text-white drop-" />}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/40 text-xs font-mono-tabular text-white hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{roomCode}</span>
            </PopToolButton>
          )}

          <PopToolButton
            neon="lime"
            onClick={() => onSendToMixer(track)}
            aria-label={`Load ${track.title} into Mix Studio`}
            icon={<Sliders className="w-4 h-4" />}
            className="p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 cursor-pointer"
          />

          <div className="flex items-center gap-2 w-24">
            <Volume2 className="w-4 h-4 text-white/85 shrink-0 drop-" aria-hidden="true" />
            <input
              type="range"
              aria-label="Master volume"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="neon-slider w-full"
            />
          </div>

          <PopToolButton
            neon="cyan"
            onClick={onExpand}
            aria-label="Expand full player view"
            title="Expand full player (lyrics, artist & cover)"
            icon={<Maximize2 className="w-4 h-4" />}
            className="p-2 rounded-lg text-white/85 hover:text-white hover:bg-white/10 cursor-pointer"
          />
        </div>
      </div>
    </footer>
  );
};
