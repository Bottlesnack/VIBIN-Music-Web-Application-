import React, { useState } from 'react';
import {
  Disc3,
  Globe,
  Heart,
  Layers,
  ListMusic,
  ListPlus,
  Pause,
  Play,
  Radio,
  Search,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { formatCompactCount, formatTime, type PlaylistCollection, type Track } from '../audio/mixLogic';
import { HERO_STUDIO_IMAGE, MOOD_COLLECTIONS } from '../data/tracks';
import { PopToolButton } from './PopToolButton';

export const LANGUAGE_FILTERS = [
  { id: 'all', label: 'All Trending', country: 'IN' },
  { id: 'hindi', label: 'Hindi', country: 'IN' },
  { id: 'punjabi', label: 'Punjabi', country: 'IN' },
  { id: 'tamil', label: 'Tamil', country: 'IN' },
  { id: 'telugu', label: 'Telugu', country: 'IN' },
  { id: 'malayalam', label: 'Malayalam', country: 'IN' },
  { id: 'kannada', label: 'Kannada', country: 'IN' },
  { id: 'bengali', label: 'Bengali', country: 'IN' },
  { id: 'marathi', label: 'Marathi', country: 'IN' },
  { id: 'english', label: 'English', country: 'US' },
  { id: 'spanish', label: 'Spanish', country: 'US' },
  { id: 'korean', label: 'Korean', country: 'US' },
  { id: 'japanese', label: 'Japanese', country: 'JP' },
  { id: 'afrobeats', label: 'Afrobeats', country: 'US' },
  { id: 'electronic', label: 'Electronic', country: 'US' },
  { id: 'hiphop', label: 'Hip-Hop', country: 'US' },
];

interface DiscoverViewProps {
  studioTracks: Track[];
  topTodayTracks: Track[];
  topTodayPlaylist: PlaylistCollection | null;
  topTodayDateLabel: string;
  isLoadingTopToday: boolean;
  trendingPlaylists: PlaylistCollection[];
  globalTracks: Track[];
  recommendedPlaylists: PlaylistCollection[];
  similarTracks: Track[];
  recommendationBasis: string;
  isLoadingRecommendations: boolean;
  activePlaylist: PlaylistCollection | null;
  jams: Track[];
  selectedLanguage: string;
  searchQuery: string;
  isLoadingGlobal: boolean;
  globalError: string | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: string[];
  onSelectLanguage: (langId: string) => void;
  onSearchGlobal: (term: string) => void;
  onOpenPlaylist: (playlist: PlaylistCollection) => void;
  onPlayPlaylist: (playlist: PlaylistCollection) => void;
  onPlayTrack: (track: Track) => void;
  onOpenTrackPlayer: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onLoadDeck: (deck: 'A' | 'B', track: Track) => void;
  onQueueTrack: (track: Track) => void;
  onOpenMixer: () => void;
  onOpenListenTogether: () => void;
  onOpenMyJams: () => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  studioTracks,
  topTodayTracks,
  topTodayPlaylist,
  topTodayDateLabel,
  isLoadingTopToday,
  trendingPlaylists,
  globalTracks,
  recommendedPlaylists,
  similarTracks,
  recommendationBasis,
  isLoadingRecommendations,
  activePlaylist,
  jams,
  selectedLanguage,
  searchQuery,
  isLoadingGlobal,
  globalError,
  currentTrackId,
  isPlaying,
  likedIds,
  onSelectLanguage,
  onSearchGlobal,
  onOpenPlaylist,
  onPlayPlaylist,
  onPlayTrack,
  onOpenTrackPlayer,
  onToggleLike,
  onLoadDeck,
  onQueueTrack,
  onOpenMixer,
  onOpenListenTogether,
  onOpenMyJams,
}) => {
  const [draftQuery, setDraftQuery] = useState(searchQuery);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchGlobal(draftQuery);
  };

  const renderTrackRow = (track: Track, idx: number) => {
    const active = currentTrackId === track.id;
    const liked = likedIds.includes(track.id);
    return (
      <div
        key={`${track.id}-${idx}`}
        className={`flex flex-wrap sm:flex-nowrap items-center gap-3 md:gap-4 px-4 py-3 transition-colors ${
          active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.04]'
        }`}
      >
        <span className="hidden sm:inline-block w-6 text-xs font-mono-tabular text-slate-500 text-right">
          {(idx + 1).toString().padStart(2, '0')}
        </span>

        <PopToolButton
          neon={track.accentColor}
          onClick={() => onPlayTrack(track)}
          aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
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
          <img
            src={track.coverUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = studioTracks[idx % studioTracks.length]?.coverUrl || '';
            }}
            className="w-10 h-10 rounded-lg object-cover border border-white/10 group-hover:border-white/35 shrink-0 bg-[#0A0306] transition-colors"
          />

          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-semibold truncate transition-colors ${
                active ? 'text-white' : 'text-white group-hover:text-white'
              }`}
            >
              {track.title}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {track.artist} <span aria-hidden="true">·</span> {track.genre}
              {track.language ? (
                <>
                  {' '}
                  <span aria-hidden="true">·</span> {track.language}
                </>
              ) : null}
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
  };

  const renderPlaylistCard = (playlist: PlaylistCollection, idx: number) => {
    const isOpened = activePlaylist?.id === playlist.id;
    const isPlaylistPlaying =
      isPlaying && Boolean(playlist.tracks?.some((t) => t.id === currentTrackId));
    return (
      <div
        key={playlist.id}
        className={`group rounded-xl border bg-[#0F0508]/85 overflow-hidden transition-colors flex flex-col ${
          isOpened
            ? 'border-white/35'
            : 'border-white/10 hover:border-white/35'
        }`}
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-[#101426]">
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_25%,rgba(255,70,100,0.22),transparent_60%),radial-gradient(circle_at_75%_75%,rgba(255,255,255,0.12),transparent_60%)]"
          >
            <Disc3 className="w-12 h-12 text-white" />
          </div>
          <button
            type="button"
            onClick={() => onOpenPlaylist(playlist)}
            aria-label={`Open ${playlist.title}`}
            className="relative block w-full h-full cursor-pointer text-left"
          >
            <img
              src={playlist.coverUrl}
              alt={`${playlist.title} cover art`}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = studioTracks[idx % studioTracks.length]?.coverUrl || '';
              }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0F0508] via-[#0F0508]/20 to-transparent"
            />
          </button>

          <PopToolButton
            neon={playlist.accentColor}
            onClick={() => onPlayPlaylist(playlist)}
            aria-label={`Play ${playlist.title}`}
            icon={
              isPlaylistPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )
            }
            className="absolute bottom-3 right-3 w-10 h-10 rounded-full flex items-center justify-center neon-white-btn cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={() => onOpenPlaylist(playlist)}
          className="p-4 space-y-1 text-left flex-1 cursor-pointer"
        >
          <p className="text-[11px] font-medium text-white truncate">
            {playlist.isAlbum ? 'Album' : 'Playlist'} <span aria-hidden="true">·</span>{' '}
            {playlist.language} <span aria-hidden="true">·</span>{' '}
            <span className="font-mono-tabular">{playlist.trackCount} tracks</span>
          </p>
          <h3 className="font-display text-base font-semibold text-white truncate">
            {playlist.title}
          </h3>
          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{playlist.subtitle}</p>
        </button>
      </div>
    );
  };

  const activeLangLabel =
    LANGUAGE_FILTERS.find((l) => l.id === selectedLanguage)?.label ?? 'All Trending';

  return (
    <div className="space-y-10">
      {/* Search Bar & Indian + Global Language / Genre Tabs */}
      <section aria-label="Search artists, albums, and languages" className="space-y-4">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <label className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 text-white absolute left-4 pointer-events-none" />
            <input
              type="search"
              aria-label="Search any artist, song, album, or language"
              value={draftQuery}
              onChange={(e) => setDraftQuery(e.target.value)}
              placeholder="Search artists, albums, playlists, or Indian & global languages (Arijit, Anirudh, Diljit, Tamil, Telugu)..."
              className="w-full pl-11 pr-4 py-3 rounded-xl bg-[#100509]/95 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-white/75"
            />
          </label>
          <PopToolButton
            type="submit"
            neon="cyan"
            icon={<Globe className="w-4 h-4" />}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold neon-white-btn whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Search Music</span>
          </PopToolButton>
        </form>

        <div
          role="group"
          aria-label="Browse trending by language or genre"
          className="flex flex-wrap items-center gap-1.5"
        >
          {LANGUAGE_FILTERS.map((lang) => {
            const active = selectedLanguage === lang.id && !searchQuery;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => {
                  setDraftQuery('');
                  onSelectLanguage(lang.id);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'neon-white-btn'
                    : 'bg-white/[0.06] text-slate-300 border border-white/10 hover:bg-white/12 hover:text-white'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 0: Top Songs Today (updates daily on visit) */}
      {!searchQuery && selectedLanguage === 'all' && (
        <section data-testid="top-songs-today-section" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl md:text-3xl font-bold text-white tracking-tight">
                Top Songs Today
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                {topTodayDateLabel
                  ? `${topTodayDateLabel} · Most-played full-length tracks refreshed daily`
                  : "Today's most-played full-length tracks"}
              </p>
            </div>
            {topTodayPlaylist && topTodayTracks.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <PopToolButton
                  neon="cyan"
                  onClick={() => onPlayPlaylist(topTodayPlaylist)}
                  icon={<Play className="w-3.5 h-3.5 fill-current" />}
                  className="neon-white-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <span>Play All</span>
                </PopToolButton>
                <PopToolButton
                  neon="magenta"
                  onClick={() => onOpenPlaylist(topTodayPlaylist)}
                  icon={<ListMusic className="w-3.5 h-3.5" />}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 text-white border border-white/30 hover:bg-white/18 whitespace-nowrap cursor-pointer"
                >
                  <span>View All ({topTodayTracks.length})</span>
                </PopToolButton>
              </div>
            )}
          </div>

          {isLoadingTopToday ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-xl border border-white/10 bg-[#0F0508]/80 animate-pulse"
                >
                  <div className="w-5 h-3 rounded bg-white/10" />
                  <div className="w-12 h-12 rounded-lg bg-white/10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-white/10" />
                    <div className="h-3 w-24 rounded bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : topTodayTracks.length > 0 ? (
            <div
              data-testid="top-songs-today-grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            >
              {topTodayTracks.slice(0, 6).map((track, idx) => {
                const active = currentTrackId === track.id;
                return (
                  <div
                    key={`today-${track.id}`}
                    data-testid="top-today-card"
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                      active
                        ? 'bg-white/[0.12] border-white/60'
                        : 'bg-[#0F0508]/85 border-white/12 hover:border-white/40'
                    }`}
                  >
                    <span className="w-5 text-xs font-mono-tabular font-bold text-white/80 text-center shrink-0">
                      #{idx + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => onOpenTrackPlayer(track)}
                      aria-label={`Open ${track.title} in full player`}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-white/15 shrink-0 bg-gradient-to-br from-rose-500/20 via-white/10 to-rose-400/20 flex items-center justify-center">
                        <Disc3 className="w-5 h-5 text-white/50" aria-hidden="true" />
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">
                          {track.title}
                        </p>
                        <p className="text-xs text-slate-300 truncate">
                          {track.artist}
                          {track.playCount ? (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span>{' '}
                              <span className="font-mono-tabular">
                                {formatCompactCount(track.playCount)} plays
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </button>

                    <PopToolButton
                      neon="cyan"
                      onClick={() => onPlayTrack(track)}
                      aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                      icon={
                        active && isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )
                      }
                      className="neon-white-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      )}

      {/* SECTION 1: Trending Albums & Playlists across Languages & Genres */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-white tracking-tight">
              {searchQuery
                ? `Playlists & Albums for "${searchQuery}"`
                : selectedLanguage === 'all'
                  ? 'Trending Albums & Playlists'
                  : `Trending in ${activeLangLabel}`}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Full-length albums & curated mixes across Indian languages and global genres — click any cover to explore tracks
            </p>
          </div>
          <span className="text-xs text-slate-400 font-mono-tabular">
            {isLoadingGlobal ? 'Loading...' : `${trendingPlaylists.length} collections`}
          </span>
        </div>

        {globalError && (
          <p role="alert" className="text-xs text-rose-400">
            {globalError}
          </p>
        )}

        {isLoadingGlobal ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl border border-white/10 bg-[#0F0508]/80 overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-white/10" />
                <div className="p-4 space-y-2">
                  <div className="h-3 w-24 rounded bg-white/10" />
                  <div className="h-4 w-40 rounded bg-white/10" />
                  <div className="h-3 w-full rounded bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : trendingPlaylists.length > 0 ? (
          <div
            data-testid="trending-playlists-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          >
            {trendingPlaylists.map((playlist, idx) => renderPlaylistCard(playlist, idx))}
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#0C0407]/80 p-6 text-center text-xs text-slate-400">
            No matching albums or playlists yet — try another language or search query.
          </div>
        )}
      </section>

      {/* SECTION 2: Personalized Recommendations (Playlists & Similar Songs) */}
      <section data-testid="recommendations-section" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Recommended For You
              </h2>
              <p className="text-xs text-slate-400">{recommendationBasis}</p>
            </div>
          </div>
          <span className="text-xs text-slate-400 font-mono-tabular">
            {isLoadingRecommendations
              ? 'Updating picks...'
              : `${recommendedPlaylists.length} playlists · ${similarTracks.length} similar songs`}
          </span>
        </div>

        {recommendedPlaylists.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recommendedPlaylists.slice(0, 3).map((pl, idx) => renderPlaylistCard(pl, idx + 2))}
          </div>
        )}

        {similarTracks.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <ListMusic className="w-4 h-4" aria-hidden="true" />
              <span>Similar Songs You Might Like</span>
            </div>
            <div
              data-testid="similar-tracks-list"
              className="rounded-xl border border-white/35 bg-[#0C0407]/85 divide-y divide-white/[0.07]"
            >
              {similarTracks.map((track, idx) => renderTrackRow(track, idx))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 3: Trending Full Tracks in Selected Language / Search */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              {searchQuery
                ? `Songs for "${searchQuery}"`
                : `Trending ${activeLangLabel} Songs`}
            </h2>
          </div>
          <span className="text-xs text-slate-400 font-mono-tabular">
            {isLoadingGlobal ? 'Loading...' : `${globalTracks.length} tracks`}
          </span>
        </div>

        {!isLoadingGlobal && globalTracks.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#0C0407]/80 p-8 text-center space-y-2">
            <p className="text-sm font-medium text-white">No tracks matched that search.</p>
            <p className="text-xs text-slate-400">
              Try searching another artist name, song title, or select a language tab above.
            </p>
          </div>
        ) : (
          <div
            data-testid="global-track-list"
            className="rounded-xl border border-white/10 bg-[#0C0407]/80 divide-y divide-white/[0.07]"
          >
            {globalTracks.map((track, idx) => renderTrackRow(track, idx))}
          </div>
        )}
      </section>

      {/* Studio Quick-Launch Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0D0407]">
        <img
          src={HERO_STUDIO_IMAGE}
          alt="VIBIN neon music production studio"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#080204]/95 via-[#080204]/80 to-[#080204]/30"
        />
        <div className="relative z-10 p-6 md:p-8 max-w-2xl space-y-4">
          <p className="text-xs font-medium text-white tracking-wide">
            Real-time sync · Browser DJ mixer · MY JAMS
          </p>
          <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white leading-tight">
            Mashup Any Two Songs & Listen Together.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
            Load any trending Indian or global track onto Deck A or Deck B in Mix Studio, save
            your mashups to MY JAMS, or spin in sync with friends.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <PopToolButton
              neon="lime"
              onClick={onOpenMixer}
              icon={<Sliders className="w-4 h-4" />}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold neon-white-btn cursor-pointer"
            >
              <span>Open Mix Studio</span>
            </PopToolButton>
            <PopToolButton
              neon="magenta"
              onClick={onOpenListenTogether}
              icon={<Radio className="w-4 h-4" />}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-white/10 text-white border border-white/15 hover:bg-white/15 cursor-pointer"
            >
              <span>Listen Together</span>
            </PopToolButton>
            <PopToolButton
              neon="magenta"
              onClick={onOpenMyJams}
              icon={<Disc3 className="w-4 h-4 text-white" />}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
            >
              <span>MY JAMS ({jams.length})</span>
            </PopToolButton>
          </div>
        </div>
      </section>

      {/* Studio Stems & Moods */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl font-semibold text-white">VIBIN Studio Originals</h2>
          <span className="text-xs text-slate-400">Stem-ready instrumentals for Mix Studio</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {MOOD_COLLECTIONS.map((col) => {
            const colTracks = col.trackIds
              .map((id) => studioTracks.find((t) => t.id === id))
              .filter((t): t is Track => Boolean(t));
            const isLeadPlaying = isPlaying && colTracks.some((t) => t.id === currentTrackId);
            const colPlaylist: PlaylistCollection = {
              id: col.id,
              title: col.title,
              subtitle: col.subtitle,
              creator: 'VIBIN Studio Originals',
              language: 'Instrumental',
              genre: 'Stem-Ready',
              isAlbum: true,
              coverUrl: col.coverUrl,
              trackCount: colTracks.length,
              accentColor: col.accent,
              tracks: colTracks,
            };
            return (
              <div
                key={col.id}
                className="group rounded-xl border border-white/10 bg-[#0F0508]/80 overflow-hidden hover:border-white/35 transition-colors flex flex-col"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-[#0A0306]">
                  <button
                    type="button"
                    onClick={() => onOpenPlaylist(colPlaylist)}
                    aria-label={`Open ${col.title}`}
                    className="block w-full h-full cursor-pointer text-left"
                  >
                    <img
                      src={col.coverUrl}
                      alt={`${col.title} collection art`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0F0508] via-transparent to-transparent"
                    />
                  </button>
                  <PopToolButton
                    neon={col.accent}
                    onClick={() => onPlayPlaylist(colPlaylist)}
                    aria-label={isLeadPlaying ? `Pause ${col.title}` : `Play ${col.title}`}
                    icon={
                      isLeadPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )
                    }
                    className="absolute bottom-3 right-3 w-10 h-10 rounded-full flex items-center justify-center neon-white-btn cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(colPlaylist)}
                  className="p-4 space-y-1 text-left flex-1 cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-white truncate">
                    Collection · <span className="font-mono-tabular">{colTracks.length} tracks</span>
                  </p>
                  <h3 className="font-display text-base font-semibold text-white">{col.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{col.subtitle}</p>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
