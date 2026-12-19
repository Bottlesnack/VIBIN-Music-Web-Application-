import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Disc3,
  Heart,
  Layers,
  ListMusic,
  ListPlus,
  Pause,
  Play,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import {
  filterPlaylistTracks,
  formatCompactCount,
  formatTime,
  formatTotalDuration,
  type PlaylistCollection,
  type Track,
} from '../audio/mixLogic';
import { PopToolButton } from './PopToolButton';

interface PlaylistDetailViewProps {
  playlist: PlaylistCollection;
  studioTracks: Track[];
  isLoadingTracks: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: string[];
  onBack: () => void;
  onPlayAll: (playlist: PlaylistCollection) => void;
  onShufflePlay: (playlist: PlaylistCollection) => void;
  onQueueAll: (playlist: PlaylistCollection) => void;
  onPlayTrackFromPlaylist: (track: Track, playlistTracks: Track[]) => void;
  onOpenTrackPlayer: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onLoadDeck: (deck: 'A' | 'B', track: Track) => void;
  onQueueTrack: (track: Track) => void;
}

export const PlaylistDetailView: React.FC<PlaylistDetailViewProps> = ({
  playlist,
  studioTracks,
  isLoadingTracks,
  currentTrackId,
  isPlaying,
  likedIds,
  onBack,
  onPlayAll,
  onShufflePlay,
  onQueueAll,
  onPlayTrackFromPlaylist,
  onOpenTrackPlayer,
  onToggleLike,
  onLoadDeck,
  onQueueTrack,
}) => {
  const [filterQuery, setFilterQuery] = useState('');

  // Reset filter and scroll right to the top whenever a playlist opens
  useEffect(() => {
    setFilterQuery('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [playlist.id]);

  // Allow Escape to close back to the playlists grid
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' && filterQuery) {
          setFilterQuery('');
          return;
        }
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filterQuery, onBack]);

  const allTracks = useMemo(() => playlist.tracks ?? [], [playlist.tracks]);
  const visibleTracks = useMemo(
    () => filterPlaylistTracks(allTracks, filterQuery),
    [allTracks, filterQuery],
  );
  const totalDurationLabel = useMemo(() => formatTotalDuration(allTracks), [allTracks]);
  const isPlaylistCurrentlyPlaying =
    isPlaying && allTracks.some((t) => t.id === currentTrackId);
  const displayedCount = allTracks.length > 0 ? allTracks.length : playlist.trackCount;

  return (
    <div data-testid="playlist-detail-view" className="space-y-6">
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-3">
        <PopToolButton
          neon="cyan"
          onClick={onBack}
          aria-label="Back to Trending playlists"
          icon={<ArrowLeft className="w-4 h-4" />}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] border border-white/12 text-slate-200 hover:bg-white/12 hover:text-white cursor-pointer"
        >
          <span>Back to Trending</span>
        </PopToolButton>

        <span className="text-xs font-mono-tabular text-slate-400">
          {isLoadingTracks
            ? 'Loading songs...'
            : `${displayedCount} ${displayedCount === 1 ? 'song' : 'songs'}`}
        </span>
      </div>

      {/* Hero Playlist Header */}
      <section className="relative overflow-hidden rounded-2xl border border-white/35 bg-gradient-to-br from-[#18060B]/95 via-[#0B0306]/95 to-[#1E080F]/95 p-5 sm:p-7 md:p-8">
        <div className="flex flex-col sm:flex-row sm:items-end gap-6">
          {/* Large Cover Art with neon disc backdrop */}
          <div className="relative w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48 rounded-2xl overflow-hidden border border-white/15 shrink-0 bg-gradient-to-br from-rose-500/20 via-white/10 to-rose-400/20 flex items-center justify-center shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
            <Disc3 className="w-16 h-16 text-white" aria-hidden="true" />
            <img
              src={playlist.coverUrl}
              alt={`${playlist.title} cover art`}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="absolute inset-0 w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-white">
              {playlist.isAlbum ? 'Album' : 'Playlist'} <span aria-hidden="true">·</span>{' '}
              {playlist.language}
              {playlist.genre ? (
                <>
                  {' '}
                  <span aria-hidden="true">·</span> {playlist.genre}
                </>
              ) : null}
            </p>

            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-white tracking-tight leading-tight">
              {playlist.title}
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              {playlist.subtitle}
            </p>

            <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium text-slate-200">{playlist.creator}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {displayedCount} {displayedCount === 1 ? 'song' : 'songs'}
              </span>
              {allTracks.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{totalDurationLabel}</span>
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <PopToolButton
                neon="cyan"
                disabled={isLoadingTracks || allTracks.length === 0}
                onClick={() => onPlayAll(playlist)}
                icon={
                  isPlaylistCurrentlyPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold neon-white-btn cursor-pointer disabled:opacity-50"
              >
                <span>{isPlaylistCurrentlyPlaying ? 'Playing' : 'Play All'}</span>
              </PopToolButton>

              <PopToolButton
                neon="magenta"
                disabled={isLoadingTracks || allTracks.length < 2}
                onClick={() => onShufflePlay(playlist)}
                icon={<Shuffle className="w-4 h-4" />}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/12 text-white border border-white/35 hover:bg-white/12 cursor-pointer disabled:opacity-50"
              >
                <span>Shuffle</span>
              </PopToolButton>

              <PopToolButton
                neon="violet"
                disabled={isLoadingTracks || allTracks.length === 0}
                onClick={() => onQueueAll(playlist)}
                icon={<ListPlus className="w-4 h-4" />}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white/[0.07] text-slate-200 border border-white/15 hover:bg-white/15 cursor-pointer disabled:opacity-50"
              >
                <span>Queue All</span>
              </PopToolButton>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar & Song Count */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ListMusic className="w-4 h-4 text-white shrink-0" aria-hidden="true" />
            <span>
              All Songs
              {!isLoadingTracks && allTracks.length > 0 && (
                <span className="ml-2 text-xs font-mono-tabular font-normal text-slate-400">
                  ({visibleTracks.length}
                  {filterQuery ? ` of ${allTracks.length}` : ''})
                </span>
              )}
            </span>
          </div>

          {allTracks.length > 0 && (
            <label className="relative flex items-center w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                aria-label={`Filter songs in ${playlist.title}`}
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={`Filter all ${allTracks.length} songs in this ${playlist.isAlbum ? 'album' : 'playlist'}...`}
                className="w-full pl-9 pr-9 py-2 rounded-xl bg-[#100509]/95 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/75"
              />
              {filterQuery && (
                <button
                  type="button"
                  aria-label="Clear playlist filter"
                  onClick={() => setFilterQuery('')}
                  className="p-1 rounded-md text-slate-400 hover:text-white absolute right-2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </label>
          )}
        </div>

        {/* Full Untruncated Tracklist */}
        {isLoadingTracks ? (
          <div className="rounded-xl border border-white/10 bg-[#0D0407]/85 divide-y divide-white/[0.06]">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3.5 animate-pulse">
                <div className="w-6 h-3 rounded bg-white/10" />
                <div className="w-9 h-9 rounded-lg bg-white/10" />
                <div className="w-10 h-10 rounded-lg bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-48 max-w-full rounded bg-white/10" />
                  <div className="h-3 w-32 rounded bg-white/5" />
                </div>
                <div className="hidden md:block w-16 h-3 rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : visibleTracks.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#0D0407]/85 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-white">
              {allTracks.length === 0
                ? 'No streamable songs are available in this collection right now.'
                : `No songs matched "${filterQuery}".`}
            </p>
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                className="text-xs font-semibold text-white hover:text-white underline cursor-pointer"
              >
                Show all {allTracks.length} songs
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              data-testid="playlist-all-tracks-list"
              className="rounded-xl border border-white/10 bg-[#0D0407]/90 divide-y divide-white/[0.07]"
            >
              {visibleTracks.map((track, idx) => {
                const active = currentTrackId === track.id;
                const liked = likedIds.includes(track.id);
                const originalIndex = allTracks.findIndex((t) => t.id === track.id);
                const rowNum = (originalIndex >= 0 ? originalIndex : idx) + 1;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    data-testid="playlist-track-row"
                    className={`flex flex-wrap sm:flex-nowrap items-center gap-3 md:gap-4 px-4 py-3 transition-colors ${
                      active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="hidden sm:inline-block w-7 text-xs font-mono-tabular text-slate-500 text-right shrink-0">
                      {rowNum.toString().padStart(2, '0')}
                    </span>

                    <PopToolButton
                      neon={track.accentColor}
                      onClick={() => onPlayTrackFromPlaylist(track, allTracks)}
                      aria-label={
                        active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
                      }
                      icon={
                        active && isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )
                      }
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                        active
                          ? 'neon-white-btn'
                          : 'bg-white/10 text-white hover:bg-white/12 hover:text-white'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => onOpenTrackPlayer(track)}
                      aria-label={`Open ${track.title} in full player`}
                      className="flex items-center gap-3 md:gap-4 min-w-0 flex-1 basis-[calc(100%-7.5rem)] sm:basis-auto text-left cursor-pointer group rounded-lg py-0.5 -my-0.5"
                    >
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-white/10 group-hover:border-white/35 shrink-0 bg-gradient-to-br from-rose-500/20 via-white/10 to-rose-400/20 flex items-center justify-center transition-colors">
                        <Disc3 className="w-4 h-4 text-white" aria-hidden="true" />
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            const fallback = studioTracks[idx % studioTracks.length]?.coverUrl;
                            if (fallback && e.currentTarget.src !== fallback) {
                              e.currentTarget.src = fallback;
                            } else {
                              e.currentTarget.style.display = 'none';
                            }
                          }}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold truncate transition-colors ${
                            active ? 'text-white' : 'text-white group-hover:text-white'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {track.artist}
                          {track.playCount ? (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span>{' '}
                              <span className="font-mono-tabular">
                                {formatCompactCount(track.playCount)} plays
                              </span>
                            </>
                          ) : (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span> {track.genre}
                            </>
                          )}
                        </p>
                      </div>
                    </button>

                    <div className="hidden md:flex items-center gap-3 text-xs font-mono-tabular text-slate-400 shrink-0">
                      <span>
                        {track.audioUrl
                          ? track.durationSec >= 60
                            ? 'Full Track'
                            : '30s Preview'
                          : `${track.bpm} BPM`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTime(track.durationSec)}</span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 w-full sm:w-auto shrink-0 pl-12 sm:pl-0">
                      <PopToolButton
                        neon="cyan"
                        onClick={() => onLoadDeck('A', track)}
                        aria-label={`Load ${track.title} to Deck A`}
                        title="Load to Mixer Deck A"
                        icon={<Layers className="w-3.5 h-3.5" />}
                        className="px-2 py-1.5 rounded-lg text-xs font-mono-tabular text-white bg-white/12 border border-white/35 hover:bg-white/12 cursor-pointer flex items-center gap-1"
                      >
                        <span>A</span>
                      </PopToolButton>
                      <PopToolButton
                        neon="magenta"
                        onClick={() => onLoadDeck('B', track)}
                        aria-label={`Load ${track.title} to Deck B`}
                        title="Load to Mixer Deck B"
                        icon={<Layers className="w-3.5 h-3.5" />}
                        className="px-2 py-1.5 rounded-lg text-xs font-mono-tabular text-white bg-white/12 border border-white/35 hover:bg-white/12 cursor-pointer flex items-center gap-1"
                      >
                        <span>B</span>
                      </PopToolButton>
                      <PopToolButton
                        neon="violet"
                        onClick={() => onQueueTrack(track)}
                        aria-label={`Queue ${track.title} in Listen Together`}
                        title="Add to Listen Together Queue"
                        icon={<ListPlus className="w-4 h-4" />}
                        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                      />
                      <PopToolButton
                        neon="magenta"
                        onClick={() => onToggleLike(track.id)}
                        aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                        icon={
                          <Heart
                            className={`w-4 h-4 ${
                              liked ? 'fill-white text-white' : 'text-slate-400'
                            }`}
                          />
                        }
                        className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-center text-xs text-slate-500 pt-1">
              {filterQuery
                ? `Showing ${visibleTracks.length} matching of ${allTracks.length} songs in ${playlist.title}`
                : `Showing all ${allTracks.length} songs in ${playlist.title}`}
            </p>
          </>
        )}
      </section>
    </div>
  );
};
