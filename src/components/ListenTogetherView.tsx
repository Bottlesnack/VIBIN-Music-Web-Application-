import React, { useState } from 'react';
import {
  Check,
  Copy,
  ListMusic,
  LogOut,
  Pause,
  Play,
  Radio,
  SkipForward,
  Users,
} from 'lucide-react';
import { formatTime, type Track } from '../audio/mixLogic';
import { normalizeRoomCode, type SyncRoomState } from '../sync/syncLogic';
import { PopToolButton } from './PopToolButton';

interface ListenTogetherViewProps {
  roomState: SyncRoomState | null;
  wsStatus: 'disconnected' | 'connecting' | 'connected';
  localListenerId: string;
  localDisplayName: string;
  allTracks: Track[];
  currentPositionSec: number;
  onJoinRoom: (roomCode: string, displayName: string) => void;
  onLeaveRoom: () => void;
  onSyncPlayToggle: () => void;
  onSyncSelectTrack: (track: Track) => void;
  onSyncNext: () => void;
  onSendReaction: (emoji: string) => void;
}

export const ListenTogetherView: React.FC<ListenTogetherViewProps> = ({
  roomState,
  wsStatus,
  localListenerId,
  localDisplayName,
  allTracks,
  currentPositionSec,
  onJoinRoom,
  onLeaveRoom,
  onSyncPlayToggle,
  onSyncSelectTrack,
  onSyncNext,
  onSendReaction,
}) => {
  const [nameInput, setNameInput] = useState(localDisplayName);
  const [codeInput, setCodeInput] = useState(roomState?.roomCode ?? 'NEON-01');
  const [copied, setCopied] = useState(false);

  const activeTrack = roomState
    ? allTracks.find((t) => t.id === roomState.playback.trackId) ?? allTracks[0]
    : null;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizeRoomCode(codeInput) || 'NEON-01';
    const cleanedName = nameInput.trim() || 'Listener';
    setCodeInput(cleanedCode);
    onJoinRoom(cleanedCode, cleanedName);
  };

  const handleGenerateCode = () => {
    const suffix = Math.floor(10 + Math.random() * 89);
    const code = `VIBE-${suffix}`;
    setCodeInput(code);
    onJoinRoom(code, nameInput.trim() || 'Host');
  };

  const handleCopyInvite = async () => {
    if (!roomState) return;
    const url = `${window.location.origin}/?room=${roomState.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const reactionEmojis = ['🔥', '⚡', '🎧', '💜'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white tracking-tight">
            Listen Together
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Sync playback state, track switches, and live reactions across sessions in real time.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-xs font-medium self-start">
          <span
            className={`w-2 h-2 rounded-full ${
              wsStatus === 'connected'
                ? 'bg-emerald-400'
                : wsStatus === 'connecting'
                  ? 'bg-amber-400'
                  : 'bg-slate-500'
            }`}
          />
          <span className="text-slate-200">
            {wsStatus === 'connected' && roomState
              ? `Live Sync · Room ${roomState.roomCode}`
              : wsStatus === 'connecting'
                ? 'Connecting to Sync Server...'
                : 'Not in a room'}
          </span>
        </div>
      </div>

      {/* Join / Create Room Card */}
      <section className="rounded-2xl border border-white/35 bg-[#0B0D1A]/90 p-6">
        <form
          onSubmit={handleJoinSubmit}
          className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto_auto] gap-3 items-end"
        >
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">Your Name</span>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="DJ Nova"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#16070C] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/75"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">Room Code</span>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(normalizeRoomCode(e.target.value))}
              placeholder="NEON-01"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#16070C] border border-white/15 text-sm font-mono-tabular text-white placeholder:text-slate-500 focus:outline-none focus:border-white/75"
            />
          </label>

          <PopToolButton
            type="submit"
            neon="cyan"
            icon={<Radio className="w-4 h-4" />}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold neon-white-btn whitespace-nowrap cursor-pointer"
          >
            <span>{roomState ? 'Switch Room' : 'Join Room'}</span>
          </PopToolButton>

          <PopToolButton
            neon="magenta"
            onClick={handleGenerateCode}
            icon={<Users className="w-4 h-4" />}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white/10 text-white border border-white/15 hover:bg-white/15 whitespace-nowrap cursor-pointer"
          >
            <span>New Room</span>
          </PopToolButton>
        </form>
      </section>

      {roomState && activeTrack && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6">
          {/* Synchronized Playback Deck */}
          <section className="rounded-2xl border border-white/12 bg-[#0C0407]/90 p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={activeTrack.coverUrl}
                  alt={activeTrack.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/src/assets/images/cover_neon_drift_1797435165053.jpg';
                  }}
                  className="w-16 h-16 rounded-xl object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white">Synchronized Playback</p>
                  <h2 className="font-display text-xl font-bold text-white truncate">
                    {activeTrack.title}
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    {activeTrack.artist} <span aria-hidden="true">·</span>{' '}
                    <span className="font-mono-tabular">
                      {formatTime(currentPositionSec)} / {formatTime(activeTrack.durationSec)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <PopToolButton
                  neon="cyan"
                  onClick={onSyncPlayToggle}
                  aria-label={
                    roomState.playback.isPlaying
                      ? 'Pause synchronized playback'
                      : 'Play synchronized playback'
                  }
                  icon={
                    roomState.playback.isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )
                  }
                  className="w-11 h-11 rounded-full flex items-center justify-center neon-white-btn cursor-pointer"
                />
                <PopToolButton
                  neon="cyan"
                  onClick={onSyncNext}
                  aria-label="Skip to next synchronized track"
                  icon={<SkipForward className="w-4 h-4" />}
                  className="p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/15 cursor-pointer"
                />
              </div>
            </div>

            {/* Live Vibe Reactions */}
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Pulse Vibe:</span>
                {reactionEmojis.map((emoji) => (
                  <PopToolButton
                    key={emoji}
                    neon="magenta"
                    onClick={() => onSendReaction(emoji)}
                    aria-label={`Send ${emoji} reaction`}
                    icon={<span className="text-base leading-none">{emoji}</span>}
                    className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <PopToolButton
                  neon="cyan"
                  onClick={handleCopyInvite}
                  icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.07] text-slate-200 hover:bg-white/12 cursor-pointer"
                >
                  <span>{copied ? 'Link Copied' : 'Copy Invite Link'}</span>
                </PopToolButton>
                <PopToolButton
                  neon="magenta"
                  onClick={onLeaveRoom}
                  icon={<LogOut className="w-3.5 h-3.5" />}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-400/25 hover:bg-rose-500/20 cursor-pointer"
                >
                  <span>Leave</span>
                </PopToolButton>
              </div>
            </div>

            {roomState.reactions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {roomState.reactions.slice(-6).map((rx) => (
                  <span
                    key={rx.id}
                    className="text-xs text-slate-300 bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1"
                  >
                    {rx.emoji} {rx.senderName}
                  </span>
                ))}
              </div>
            )}

            {roomState.queue.length > 0 && (
              <div className="pt-4 border-t border-white/10 space-y-2">
                <p className="text-xs font-medium text-white">
                  Up Next Queue ({roomState.queue.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {roomState.queue.map((qId, qIdx) => {
                    const qt = allTracks.find((t) => t.id === qId);
                    if (!qt) return null;
                    return (
                      <button
                        key={`${qId}-${qIdx}`}
                        type="button"
                        onClick={() => onSyncSelectTrack(qt)}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/12 border border-white/35 text-xs text-slate-200 hover:bg-white/12 cursor-pointer"
                      >
                        <Play className="w-3 h-3 text-white fill-current" />
                        <span className="truncate max-w-[160px]">{qt.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Track Switcher for Room */}
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <ListMusic className="w-4 h-4 text-white" />
                <span>Switch Room Track (Syncs Everyone)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {allTracks.map((t) => {
                  const selected = t.id === roomState.playback.trackId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-label={`Sync room to ${t.title} by ${t.artist}`}
                      onClick={() => onSyncSelectTrack(t)}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-white/12 border-white/35 text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      <img
                        src={t.coverUrl}
                        alt={t.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/src/assets/images/cover_neon_drift_1797435165053.jpg';
                        }}
                        className="w-9 h-9 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-400 truncate">{t.artist}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Connected Listeners Roster */}
          <section className="rounded-2xl border border-white/12 bg-[#0C0407]/90 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Listeners ({roomState.listeners.length})
              </h2>
              <span className="text-xs font-mono-tabular text-white">{roomState.roomCode}</span>
            </div>

            <div className="space-y-2.5" data-testid="room-listeners-list">
              {roomState.listeners.map((listener) => {
                const isYou = listener.id === localListenerId;
                return (
                  <div
                    key={listener.id}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-slate-950 shrink-0"
                        style={{ backgroundColor: listener.color }}
                      >
                        {listener.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {listener.name} {isYou ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-slate-400">
                          {listener.isHost ? 'Room Host' : 'Synced Listener'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono-tabular text-emerald-400">Synced</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
