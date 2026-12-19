import React, { useMemo, useState } from 'react';
import {
  Disc3,
  Heart,
  Pause,
  Play,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import { formatTime, type Track } from '../audio/mixLogic';
import { MY_JAMS_COVER_IMAGE } from '../data/tracks';
import { PopToolButton } from './PopToolButton';

interface LibraryViewProps {
  initialTab: 'my-jams' | 'all' | 'liked';
  catalogTracks: Track[];
  jams: Track[];
  likedIds: string[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track) => void;
  onOpenTrackPlayer: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onEditJamInMixer: (jam: Track) => void;
  onDeleteJam: (jamId: string) => void;
  onOpenMixer: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  initialTab,
  catalogTracks,
  jams,
  likedIds,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onOpenTrackPlayer,
  onToggleLike,
  onEditJamInMixer,
  onDeleteJam,
  onOpenMixer,
}) => {
  const [tab, setTab] = useState<'my-jams' | 'all' | 'liked'>(initialTab);
  const [query, setQuery] = useState('');

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const displayedTracks = useMemo(() => {
    const base =
      tab === 'my-jams'
        ? jams
        : tab === 'liked'
          ? [...jams, ...catalogTracks].filter((t) => likedIds.includes(t.id))
          : [...jams, ...catalogTracks];
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q),
    );
  }, [tab, jams, catalogTracks, likedIds, query]);

  return (
    <div className="space-y-8">
      {/* MY JAMS Dedicated Playlist Spotlight */}
      <section className="rounded-2xl border border-white/35 bg-gradient-to-br from-[#160D24]/90 via-[#0F0508]/95 to-[#091522]/90 p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center gap-6">
        <img
          src={MY_JAMS_COVER_IMAGE}
          alt="MY JAMS mashup playlist cover"
          referrerPolicy="no-referrer"
          className="w-32 h-32 md:w-40 md:h-40 rounded-xl object-cover border border-white/15 shrink-0"
        />
        <div className="flex-1 space-y-3">
          <p className="text-xs font-medium text-white">
            Personal Mashup Playlist <span aria-hidden="true">·</span>{' '}
            <span className="font-mono-tabular">{jams.length} saved tracks</span>
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-white tracking-tight">
            MY JAMS
          </h1>
          <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
            Every mashup you craft in Mix Studio lives here in its own dedicated playlist. Play
            your custom multi-stem blends anytime or reopen them to refine the mix.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {jams.length > 0 && (
              <PopToolButton
                neon="magenta"
                onClick={() => onPlayTrack(jams[0])}
                icon={<Play className="w-4 h-4 fill-current" />}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold neon-white-btn cursor-pointer"
              >
                <span>Play MY JAMS</span>
              </PopToolButton>
            )}
            <PopToolButton
              neon="lime"
              onClick={onOpenMixer}
              icon={<Sliders className="w-4 h-4" />}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white/10 text-white border border-white/15 hover:bg-white/15 cursor-pointer"
            >
              <span>Create New Mashup</span>
            </PopToolButton>
          </div>
        </div>
      </section>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/10 self-start">
          <button
            type="button"
            onClick={() => setTab('my-jams')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'my-jams'
                ? 'neon-white-btn'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            MY JAMS ({jams.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'all' ? 'neon-white-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            All Library ({jams.length + catalogTracks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('liked')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'liked' ? 'neon-white-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            Liked ({likedIds.length})
          </button>
        </div>

        <label className="relative flex items-center w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="search"
            aria-label="Search library tracks"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title, artist, or genre..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.06] border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/75"
          />
        </label>
      </div>

      {/* Track List or Empty State */}
      {displayedTracks.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#0C0407]/80 p-10 text-center space-y-3">
          <Disc3 className="w-10 h-10 text-white mx-auto" />
          <h2 className="font-display text-lg font-semibold text-white">
            {tab === 'my-jams' ? 'No mashups in MY JAMS yet' : 'No matching tracks found'}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {tab === 'my-jams'
              ? 'Blend two tracks in Mix Studio and hit Save to MY JAMS to build your custom mashup playlist.'
              : 'Try clearing your search filter or liking tracks from Discover.'}
          </p>
          {tab === 'my-jams' && (
            <PopToolButton
              neon="lime"
              onClick={onOpenMixer}
              icon={<Sliders className="w-4 h-4" />}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold neon-white-btn cursor-pointer mt-2"
            >
              <span>Open Mix Studio</span>
            </PopToolButton>
          )}
        </div>
      ) : (
        <div
          data-testid="library-track-list"
          className="rounded-xl border border-white/10 bg-[#0C0407]/80 divide-y divide-white/[0.07]"
        >
          {displayedTracks.map((track) => {
            const active = currentTrackId === track.id;
            const liked = likedIds.includes(track.id);
            return (
              <div
                key={track.id}
                className={`flex items-center gap-4 px-4 py-3.5 transition-colors ${
                  active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.04]'
                }`}
              >
                <PopToolButton
                  neon={track.isJam ? 'magenta' : 'cyan'}
                  onClick={() => onPlayTrack(track)}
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
                      : 'bg-white/10 text-white hover:bg-white/12'
                  }`}
                />

                <button
                  type="button"
                  onClick={() => onOpenTrackPlayer(track)}
                  aria-label={`Open ${track.title} in full player`}
                  className="flex items-center gap-4 min-w-0 flex-1 text-left cursor-pointer group rounded-lg py-0.5 -my-0.5"
                >
                  <img
                    src={track.coverUrl}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/src/assets/images/cover_neon_drift_1797435165053.jpg';
                    }}
                    className="w-11 h-11 rounded-lg object-cover border border-white/10 group-hover:border-white/35 shrink-0 transition-colors"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={`text-sm font-semibold truncate transition-colors ${
                          active ? 'text-white' : 'text-white group-hover:text-white'
                        }`}
                      >
                        {track.title}
                      </p>
                      {track.isJam && (
                        <span className="text-[11px] font-medium text-white">
                          · Mashup
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {track.artist} <span aria-hidden="true">·</span> {track.genre}
                    </p>
                  </div>
                </button>

                <div className="hidden md:flex items-center gap-3 text-xs font-mono-tabular text-slate-400 shrink-0">
                  <span>{track.musicalKey}</span>
                  <span aria-hidden="true">·</span>
                  <span>{track.bpm} BPM</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatTime(track.durationSec)}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {track.isJam && (
                    <>
                      <PopToolButton
                        neon="lime"
                        onClick={() => onEditJamInMixer(track)}
                        aria-label={`Remix ${track.title} in Mix Studio`}
                        title="Open recipe in Mix Studio"
                        icon={<Sliders className="w-4 h-4" />}
                        className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                      />
                      <PopToolButton
                        neon="magenta"
                        onClick={() => onDeleteJam(track.id)}
                        aria-label={`Delete '${track.title}'`}
                        title="Delete from MY JAMS"
                        icon={<Trash2 className="w-4 h-4" />}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                      />
                    </>
                  )}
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
      )}
    </div>
  );
};
