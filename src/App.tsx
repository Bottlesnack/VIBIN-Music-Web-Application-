import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, Flame, Library, Radio, Sliders } from 'lucide-react';
import { audioEngine } from './audio/audioEngine';
import {
  buildJamTrack,
  computeSyncedPosition,
  type MashupRecipe,
  type PlaylistCollection,
  type Track,
} from './audio/mixLogic';
import {
  CATALOG_TRACKS,
  MY_JAMS_COVER_IMAGE,
  STARTER_JAMS,
  STARTER_MASHUP_RECIPE,
} from './data/tracks';
import {
  applySyncEvent,
  normalizeRoomCode,
  shouldHardSeek,
  type SyncEvent,
  type SyncRoomState,
} from './sync/syncLogic';
import { TopBar, type AppSection } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { BottomPlayer } from './components/BottomPlayer';
import { DiscoverView } from './components/DiscoverView';
import { LibraryView } from './components/LibraryView';
import { MixerView } from './components/MixerView';
import { ListenTogetherView } from './components/ListenTogetherView';
import { NowPlayingView } from './components/NowPlayingView';
import { PlaylistDetailView } from './components/PlaylistDetailView';
import { PopToolButton } from './components/PopToolButton';

const LIKED_STORAGE_KEY = 'vibin_liked_ids_v1';
const JAMS_STORAGE_KEY = 'vibin_my_jams_v1';
const LISTENER_ID_KEY = 'vibin_listener_id_v1';
const LISTENER_NAME_KEY = 'vibin_listener_name_v1';

const LISTENER_COLORS = ['#00F0FF', '#FF2E93', '#A78BFA', '#A3E635', '#38BDF8'];

function getOrCreateListenerId(): string {
  try {
    const existing = sessionStorage.getItem(LISTENER_ID_KEY);
    if (existing) return existing;
    const created = `listener-${Math.random().toString(36).slice(2, 9)}`;
    sessionStorage.setItem(LISTENER_ID_KEY, created);
    return created;
  } catch {
    return `listener-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('trending');
  const [jams, setJams] = useState<Track[]>(() => {
    try {
      const cached = localStorage.getItem(JAMS_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as Track[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return STARTER_JAMS;
  });

  // Trending playlists/albums, daily top chart, full tracks & personalized recommendations
  const [topTodayTracks, setTopTodayTracks] = useState<Track[]>([]);
  const [topTodayPlaylist, setTopTodayPlaylist] = useState<PlaylistCollection | null>(null);
  const [topTodayDateLabel, setTopTodayDateLabel] = useState<string>('');
  const [isLoadingTopToday, setIsLoadingTopToday] = useState<boolean>(true);
  const [trendingPlaylists, setTrendingPlaylists] = useState<PlaylistCollection[]>([]);
  const [globalTracks, setGlobalTracks] = useState<Track[]>([]);
  const [activePlaylist, setActivePlaylist] = useState<PlaylistCollection | null>(null);
  const [isLoadingPlaylistTracks, setIsLoadingPlaylistTracks] = useState(false);
  const [recommendedPlaylists, setRecommendedPlaylists] = useState<PlaylistCollection[]>([]);
  const [similarTracks, setSimilarTracks] = useState<Track[]>([]);
  const [recommendationBasis, setRecommendationBasis] = useState<string>(
    'Tailored playlists & similar songs based on your vibe',
  );
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [activeQueue, setActiveQueue] = useState<Track[] | null>(null);

  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoadingGlobal, setIsLoadingGlobal] = useState<boolean>(true);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [extraTrackCache, setExtraTrackCache] = useState<Record<string, Track>>({});

  const [likedIds, setLikedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LIKED_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as string[];
    } catch {
      // Ignore
    }
    return ['vibin-neon-drift', 'vibin-midnight-pulse'];
  });

  const [currentTrackId, setCurrentTrackId] = useState<string>(CATALOG_TRACKS[0].id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);

  const [mixerRecipe, setMixerRecipe] = useState<MashupRecipe>(STARTER_MASHUP_RECIPE);
  const [isMixerPreviewing, setIsMixerPreviewing] = useState(false);

  // Real-Time Listen Together WebSocket state
  const [listenerId] = useState<string>(() => getOrCreateListenerId());
  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem(LISTENER_NAME_KEY) || `Viber-${listenerId.slice(-3).toUpperCase()}`;
    } catch {
      return 'Viber';
    }
  });
  const [roomState, setRoomState] = useState<SyncRoomState | null>(null);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');

  const wsRef = useRef<WebSocket | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);
  const isRemoteSyncRef = useRef(false);
  const pendingQueueTrackIdsRef = useRef<string[]>([]);

  const registerTracks = useCallback((list: Track[]) => {
    if (list.length === 0) return;
    setExtraTrackCache((prev) => {
      const next = { ...prev };
      for (const t of list) {
        next[t.id] = t;
      }
      return next;
    });
  }, []);

  const allTracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...jams, ...globalTracks, ...CATALOG_TRACKS, ...Object.values(extraTrackCache)]) {
      map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [jams, globalTracks, extraTrackCache]);

  const mixableTracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...globalTracks, ...CATALOG_TRACKS, ...Object.values(extraTrackCache)]) {
      if (!t.isJam) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [globalTracks, extraTrackCache]);

  const resolveTrackById = useCallback(
    (id: string, snapshot?: Track): Track => {
      if (snapshot && snapshot.id === id) return snapshot;
      return (
        extraTrackCache[id] ??
        allTracks.find((t) => t.id === id) ??
        CATALOG_TRACKS[0]
      );
    },
    [allTracks, extraTrackCache],
  );

  const currentTrack = useMemo(
    () => allTracks.find((t) => t.id === currentTrackId) ?? CATALOG_TRACKS[0],
    [allTracks, currentTrackId],
  );

  // Load persisted MY JAMS from Express API on mount
  useEffect(() => {
    let mounted = true;
    fetch('/api/jams')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { jams?: Track[] } | null) => {
        if (mounted && data?.jams && Array.isArray(data.jams)) {
          setJams(data.jams);
          try {
            localStorage.setItem(JAMS_STORAGE_KEY, JSON.stringify(data.jams));
          } catch {
            // Ignore
          }
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const sendRoomPlayback = useCallback(
    (track: Track, playing: boolean, posSec: number) => {
      if (isRemoteSyncRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || !activeRoomCodeRef.current) return;
      ws.send(
        JSON.stringify({
          type: 'playback:update',
          actorName: displayName,
          playback: {
            trackId: track.id,
            isPlaying: playing,
            positionSec: posSec,
            track,
          },
        }),
      );
    },
    [displayName],
  );

  const fetchRecommendations = useCallback(
    async (params: {
      track?: Track;
      language?: string;
      basisLabel?: string;
      excludeIds?: string[];
    }) => {
      const { track, language, basisLabel, excludeIds = [] } = params;
      setIsLoadingRecommendations(true);
      const qs = new URLSearchParams();
      if (track) {
        qs.set('trackId', track.id);
        qs.set('artist', track.artist);
        qs.set('genre', track.genre);
        if (track.language) qs.set('language', track.language);
      } else if (language && language !== 'all') {
        qs.set('language', language);
      } else {
        qs.set('language', 'Hindi');
        qs.set('genre', 'Trending');
      }
      if (excludeIds.length > 0) {
        qs.set('excludeIds', excludeIds.join(','));
      }
      if (basisLabel) {
        setRecommendationBasis(basisLabel);
      } else if (track) {
        setRecommendationBasis(`Because you chose "${track.title}" by ${track.artist}`);
      } else if (language && language !== 'all') {
        setRecommendationBasis(`Similar ${language} playlists & tracks for your mood`);
      } else {
        setRecommendationBasis('Recommended playlists & songs trending across languages');
      }

      try {
        const res = await fetch(`/api/music/recommendations?${qs.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          similarTracks?: Track[];
          recommendedPlaylists?: PlaylistCollection[];
        };
        const sim = data.similarTracks ?? [];
        const pls = data.recommendedPlaylists ?? [];
        setSimilarTracks(sim);
        setRecommendedPlaylists(pls);
        registerTracks([
          ...sim,
          ...pls.flatMap((p) => p.tracks ?? []),
        ]);
      } catch {
        // Keep existing recommendations if offline
      } finally {
        setIsLoadingRecommendations(false);
      }
    },
    [registerTracks],
  );

  // Load trending albums, playlists & songs on mount & language change
  const loadLanguageFeed = useCallback(
    async (langId: string) => {
      setSelectedLanguage(langId);
      setSearchQuery('');
      setActivePlaylist(null);
      setIsLoadingGlobal(true);
      setGlobalError(null);
      try {
        const res = await fetch(`/api/music/discover?language=${encodeURIComponent(langId)}`);
        const data = (await res.json()) as {
          playlists?: PlaylistCollection[];
          tracks?: Track[];
          error?: string;
        };
        const pls = data.playlists ?? [];
        const trks = data.tracks ?? [];
        setTrendingPlaylists(pls);
        setGlobalTracks(trks);
        registerTracks([
          ...trks,
          ...pls.flatMap((p) => p.tracks ?? []),
        ]);
        if (!res.ok && data.error) {
          setGlobalError(data.error);
        }
        const seed = trks[0];
        void fetchRecommendations({
          track: seed,
          language: langId === 'all' ? 'Global' : langId,
          basisLabel:
            langId === 'all'
              ? seed
                ? `Picked from trending vibe · "${seed.title}"`
                : 'Recommended playlists & songs across languages'
              : `Recommended ${langId} playlists & similar songs`,
        });
      } catch {
        setGlobalError('Could not load trending music feed.');
      } finally {
        setIsLoadingGlobal(false);
      }
    },
    [fetchRecommendations, registerTracks],
  );

  const loadTopToday = useCallback(async () => {
    setIsLoadingTopToday(true);
    try {
      const res = await fetch('/api/music/top-today');
      if (!res.ok) return;
      const data = (await res.json()) as {
        dateLabel?: string;
        tracks?: Track[];
        playlist?: PlaylistCollection | null;
      };
      const trks = data.tracks ?? [];
      setTopTodayTracks(trks);
      setTopTodayPlaylist(data.playlist ?? null);
      setTopTodayDateLabel(
        data.dateLabel ||
          new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          }),
      );
      if (trks.length > 0) registerTracks(trks);
    } catch {
      // Leave graceful empty state if upstream chart is unreachable
    } finally {
      setIsLoadingTopToday(false);
    }
  }, [registerTracks]);

  useEffect(() => {
    void loadTopToday();
    void loadLanguageFeed('all');
  }, [loadLanguageFeed, loadTopToday]);

  const handleSearchGlobal = useCallback(
    async (term: string) => {
      const cleaned = term.trim();
      if (!cleaned) {
        void loadLanguageFeed(selectedLanguage);
        return;
      }
      setSearchQuery(cleaned);
      setActivePlaylist(null);
      setIsLoadingGlobal(true);
      setGlobalError(null);
      try {
        const res = await fetch(
          `/api/music/search?term=${encodeURIComponent(cleaned)}&country=IN&language=Global`,
        );
        const data = (await res.json()) as {
          tracks?: Track[];
          playlists?: PlaylistCollection[];
          error?: string;
        };
        const trks = data.tracks ?? [];
        const pls = data.playlists ?? [];
        setGlobalTracks(trks);
        setTrendingPlaylists(pls);
        registerTracks([
          ...trks,
          ...pls.flatMap((p) => p.tracks ?? []),
        ]);
        if (!res.ok && data.error) {
          setGlobalError(data.error);
        }
        if (trks[0]) {
          void fetchRecommendations({
            track: trks[0],
            basisLabel: `Similar to your search "${cleaned}"`,
            excludeIds: trks.slice(0, 4).map((t) => t.id),
          });
        }
      } catch {
        setGlobalError('Music search request failed.');
      } finally {
        setIsLoadingGlobal(false);
      }
    },
    [fetchRecommendations, loadLanguageFeed, registerTracks, selectedLanguage],
  );

  const loadPlaylistTracks = useCallback(
    async (playlist: PlaylistCollection): Promise<Track[]> => {
      if (playlist.tracks && playlist.tracks.length > 0) {
        registerTracks(playlist.tracks);
        return playlist.tracks;
      }
      if (!playlist.audiusId) return [];
      setIsLoadingPlaylistTracks(true);
      try {
        const res = await fetch(`/api/music/playlists/${encodeURIComponent(playlist.audiusId)}`);
        const data = (await res.json()) as { tracks?: Track[] };
        const loaded = data.tracks ?? [];
        registerTracks(loaded);
        setTrendingPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlist.id ? { ...p, tracks: loaded, trackCount: loaded.length } : p,
          ),
        );
        setRecommendedPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlist.id ? { ...p, tracks: loaded, trackCount: loaded.length } : p,
          ),
        );
        setActivePlaylist((prev) =>
          prev && prev.id === playlist.id
            ? { ...prev, tracks: loaded, trackCount: loaded.length }
            : prev,
        );
        return loaded;
      } catch {
        return [];
      } finally {
        setIsLoadingPlaylistTracks(false);
      }
    },
    [registerTracks],
  );

  const handleOpenPlaylist = useCallback(
    async (playlist: PlaylistCollection) => {
      setActiveSection('trending');
      setActivePlaylist(playlist);
      const tracks = await loadPlaylistTracks(playlist);
      if (tracks[0]) {
        void fetchRecommendations({
          track: tracks[0],
          basisLabel: `More like "${playlist.title}"`,
          excludeIds: tracks.slice(0, 5).map((t) => t.id),
        });
      }
    },
    [fetchRecommendations, loadPlaylistTracks],
  );

  const handlePlayPlaylist = useCallback(
    async (playlist: PlaylistCollection) => {
      audioEngine.unlock();
      const tracks = await loadPlaylistTracks(playlist);
      if (tracks.length === 0) return;
      setActiveQueue(tracks);
      const first = tracks[0];
      setIsMixerPreviewing(false);
      setCurrentTrackId(first.id);
      setPositionSec(0);
      setIsPlaying(true);
      sendRoomPlayback(first, true, 0);
      void fetchRecommendations({
        track: first,
        basisLabel: `Because you're playing "${playlist.title}"`,
        excludeIds: tracks.slice(0, 5).map((t) => t.id),
      });
    },
    [fetchRecommendations, loadPlaylistTracks, sendRoomPlayback],
  );

  const handleShufflePlaylist = useCallback(
    async (playlist: PlaylistCollection) => {
      audioEngine.unlock();
      const tracks = await loadPlaylistTracks(playlist);
      if (tracks.length === 0) return;
      const shuffled = [...tracks];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      setActiveQueue(shuffled);
      const first = shuffled[0];
      setIsMixerPreviewing(false);
      setCurrentTrackId(first.id);
      setPositionSec(0);
      setIsPlaying(true);
      sendRoomPlayback(first, true, 0);
    },
    [loadPlaylistTracks, sendRoomPlayback],
  );

  const handlePlayTrackFromPlaylist = useCallback(
    (track: Track, playlistTracks: Track[]) => {
      audioEngine.unlock();
      registerTracks(playlistTracks);
      setActiveQueue(playlistTracks);
      setIsMixerPreviewing(false);
      if (currentTrackId === track.id) {
        const nextPlaying = !isPlaying;
        setIsPlaying(nextPlaying);
        sendRoomPlayback(track, nextPlaying, positionSec);
        return;
      }
      setCurrentTrackId(track.id);
      setPositionSec(0);
      setIsPlaying(true);
      sendRoomPlayback(track, true, 0);
    },
    [currentTrackId, isPlaying, positionSec, registerTracks, sendRoomPlayback],
  );

  // Persist liked IDs
  useEffect(() => {
    try {
      localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(likedIds));
    } catch {
      // Ignore
    }
  }, [likedIds]);

  // Configure audio engine whenever active track or mixer preview changes
  useEffect(() => {
    if (isMixerPreviewing) {
      const trackA = resolveTrackById(mixerRecipe.deckA.trackId, mixerRecipe.deckA.trackSnapshot);
      const trackB = resolveTrackById(mixerRecipe.deckB.trackId, mixerRecipe.deckB.trackSnapshot);
      audioEngine.configureMixer(trackA, trackB, mixerRecipe);
      audioEngine.setPlaying(true);
      return;
    }

    if (currentTrack.isJam && currentTrack.mashupRecipe) {
      const trackA = resolveTrackById(
        currentTrack.mashupRecipe.deckA.trackId,
        currentTrack.mashupRecipe.deckA.trackSnapshot,
      );
      const trackB = resolveTrackById(
        currentTrack.mashupRecipe.deckB.trackId,
        currentTrack.mashupRecipe.deckB.trackSnapshot,
      );
      audioEngine.configureMixer(trackA, trackB, currentTrack.mashupRecipe);
    } else {
      audioEngine.configureSingleTrack(currentTrack);
    }
    audioEngine.setPlaying(isPlaying);
  }, [currentTrack, isPlaying, isMixerPreviewing, mixerRecipe, resolveTrackById]);

  // Playback progress timer (reads real stream currentTime when playing streamed tracks)
  useEffect(() => {
    if (!isPlaying || isMixerPreviewing) return;
    const timer = window.setInterval(() => {
      const liveStreamPos = audioEngine.getStreamPositionSec();
      if (liveStreamPos !== null) {
        setPositionSec(liveStreamPos);
        return;
      }
      setPositionSec((prev) => {
        const next = prev + 0.5;
        if (next >= currentTrack.durationSec) {
          return 0;
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [isPlaying, isMixerPreviewing, currentTrack.durationSec]);

  // Keep master volume synced
  useEffect(() => {
    audioEngine.setMasterVolume(volume);
  }, [volume]);

  const applyAuthoritativePlayback = useCallback(
    (playback: SyncRoomState['playback']) => {
      isRemoteSyncRef.current = true;
      if (playback.track) {
        registerTracks([playback.track]);
      }
      const targetTrack =
        playback.track ??
        allTracks.find((t) => t.id === playback.trackId) ??
        CATALOG_TRACKS[0];
      const computedPos = computeSyncedPosition(
        playback.positionSec,
        playback.updatedAtMs,
        playback.isPlaying,
        Date.now(),
        targetTrack.durationSec,
      );

      setCurrentTrackId(targetTrack.id);
      setIsMixerPreviewing(false);
      setIsPlaying(playback.isPlaying);
      setPositionSec((prevPos) =>
        shouldHardSeek(prevPos, computedPos, 1.2) || targetTrack.id !== currentTrackId
          ? computedPos
          : prevPos,
      );

      window.setTimeout(() => {
        isRemoteSyncRef.current = false;
      }, 60);
    },
    [allTracks, currentTrackId, registerTracks],
  );

  const joinSyncRoom = useCallback(
    (rawCode: string, name: string) => {
      const roomCode = normalizeRoomCode(rawCode) || 'NEON-01';
      const cleanName = name.trim() || 'Listener';
      setDisplayName(cleanName);
      try {
        localStorage.setItem(LISTENER_NAME_KEY, cleanName);
      } catch {
        // Ignore
      }

      activeRoomCodeRef.current = roomCode;

      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      setWsStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      const colorIndex =
        listenerId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
        LISTENER_COLORS.length;

      ws.onopen = () => {
        setWsStatus('connected');
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode,
            listenerId,
            name: cleanName,
            color: LISTENER_COLORS[colorIndex],
          }),
        );
        if (pendingQueueTrackIdsRef.current.length > 0) {
          for (const trackId of pendingQueueTrackIdsRef.current) {
            ws.send(JSON.stringify({ type: 'queue:add', trackId }));
          }
          pendingQueueTrackIdsRef.current = [];
        }
      };

      ws.onmessage = (evt) => {
        try {
          const event = JSON.parse(evt.data as string) as SyncEvent;
          setRoomState((prev) => {
            const base = prev ?? {
              roomCode,
              hostId: null,
              listeners: [],
              playback: {
                trackId: CATALOG_TRACKS[0].id,
                isPlaying: false,
                positionSec: 0,
                updatedAtMs: Date.now(),
              },
              queue: [],
              reactions: [],
            };
            return applySyncEvent(base, event);
          });

          if (event.type === 'room:state') {
            applyAuthoritativePlayback(event.state.playback);
          } else if (event.type === 'playback:update') {
            applyAuthoritativePlayback(event.playback);
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
      };
    },
    [applyAuthoritativePlayback, listenerId],
  );

  const leaveSyncRoom = useCallback(() => {
    activeRoomCodeRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setRoomState(null);
    setWsStatus('disconnected');
  }, []);

  // Auto-join room from URL ?room=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      const code = normalizeRoomCode(roomParam);
      if (code) {
        setActiveSection('listen-together');
        joinSyncRoom(code, displayName);
      }
    }
    return () => {
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePlayTrack = (track: Track) => {
    audioEngine.unlock();
    registerTracks([track]);
    setIsMixerPreviewing(false);
    if (currentTrackId === track.id) {
      const nextPlaying = !isPlaying;
      setIsPlaying(nextPlaying);
      sendRoomPlayback(track, nextPlaying, positionSec);
    } else {
      setCurrentTrackId(track.id);
      setPositionSec(0);
      setIsPlaying(true);
      sendRoomPlayback(track, true, 0);
      void fetchRecommendations({
        track,
        basisLabel: `Because you played "${track.title}"`,
      });
    }
  };

  const handleOpenTrackPlayer = (track: Track) => {
    audioEngine.unlock();
    registerTracks([track]);
    setIsMixerPreviewing(false);
    if (currentTrackId !== track.id) {
      setCurrentTrackId(track.id);
      setPositionSec(0);
      setIsPlaying(true);
      sendRoomPlayback(track, true, 0);
      void fetchRecommendations({
        track,
        basisLabel: `Because you opened "${track.title}"`,
      });
    } else if (!isPlaying) {
      setIsPlaying(true);
      sendRoomPlayback(track, true, positionSec);
    }
    setIsNowPlayingOpen(true);
  };

  const handleTogglePlay = () => {
    audioEngine.unlock();
    setIsMixerPreviewing(false);
    const nextPlaying = !isPlaying;
    setIsPlaying(nextPlaying);
    sendRoomPlayback(currentTrack, nextPlaying, positionSec);
  };

  const handleStepTrack = (delta: number) => {
    audioEngine.unlock();
    setIsMixerPreviewing(false);
    const pool = activeQueue && activeQueue.length > 0 ? activeQueue : allTracks;
    const idx = pool.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = idx >= 0 ? (idx + delta + pool.length) % pool.length : 0;
    const nextTrack = pool[nextIdx];
    setCurrentTrackId(nextTrack.id);
    setPositionSec(0);
    setIsPlaying(true);
    sendRoomPlayback(nextTrack, true, 0);
  };

  const handleSeek = (sec: number) => {
    setPositionSec(sec);
    audioEngine.seek(sec);
    sendRoomPlayback(currentTrack, isPlaying, sec);
  };

  const handleToggleLike = (trackId: string) => {
    const willLike = !likedIds.includes(trackId);
    setLikedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId],
    );
    if (willLike) {
      const likedTrack = allTracks.find((t) => t.id === trackId);
      if (likedTrack) {
        void fetchRecommendations({
          track: likedTrack,
          basisLabel: `Because you liked "${likedTrack.title}"`,
        });
      }
    }
  };

  const handleLoadDeck = (deck: 'A' | 'B', track: Track) => {
    registerTracks([track]);
    setMixerRecipe((prev) => ({
      ...prev,
      [deck === 'A' ? 'deckA' : 'deckB']: {
        ...prev[deck === 'A' ? 'deckA' : 'deckB'],
        trackId: track.id,
        trackSnapshot: track,
      },
    }));
    setActiveSection('mixer');
  };

  const handleLoadTrackToDeck = useCallback(
    (deck: 'A' | 'B', track: Track) => {
      registerTracks([track]);
      setMixerRecipe((prev) => ({
        ...prev,
        [deck === 'A' ? 'deckA' : 'deckB']: {
          ...prev[deck === 'A' ? 'deckA' : 'deckB'],
          trackId: track.id,
          trackSnapshot: track,
        },
      }));
    },
    [registerTracks],
  );

  const handleSaveJam = async (title: string, recipe: MashupRecipe): Promise<boolean> => {
    const trackA = resolveTrackById(recipe.deckA.trackId, recipe.deckA.trackSnapshot);
    const trackB = resolveTrackById(recipe.deckB.trackId, recipe.deckB.trackSnapshot);

    const newJam = buildJamTrack({
      id: `jam-${Date.now()}`,
      title,
      recipe,
      trackA,
      trackB,
      coverUrl: MY_JAMS_COVER_IMAGE,
    });

    try {
      const res = await fetch('/api/jams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newJam),
      });
      if (res.ok) {
        const data = (await res.json()) as { jams: Track[] };
        setJams(data.jams);
        localStorage.setItem(JAMS_STORAGE_KEY, JSON.stringify(data.jams));
        return true;
      }
    } catch {
      // Fallback to localStorage persistence if server offline
    }
    const next = [newJam, ...jams];
    setJams(next);
    try {
      localStorage.setItem(JAMS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    return true;
  };

  const handleDeleteJam = async (jamId: string) => {
    const next = jams.filter((j) => j.id !== jamId);
    setJams(next);
    try {
      localStorage.setItem(JAMS_STORAGE_KEY, JSON.stringify(next));
      await fetch(`/api/jams/${encodeURIComponent(jamId)}`, { method: 'DELETE' });
    } catch {
      // Ignore
    }
  };

  const handleEditJamInMixer = (jam: Track) => {
    if (jam.mashupRecipe) {
      if (jam.mashupRecipe.deckA.trackSnapshot) {
        registerTracks([jam.mashupRecipe.deckA.trackSnapshot]);
      }
      if (jam.mashupRecipe.deckB.trackSnapshot) {
        registerTracks([jam.mashupRecipe.deckB.trackSnapshot]);
      }
      setMixerRecipe(jam.mashupRecipe);
    }
    setActiveSection('mixer');
  };

  const handleQueueTrack = (track: Track) => {
    registerTracks([track]);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'queue:add', trackId: track.id }));
      setActiveSection('listen-together');
    } else {
      pendingQueueTrackIdsRef.current = [track.id];
      joinSyncRoom('NEON-01', displayName);
      setActiveSection('listen-together');
    }
  };

  const handleQueuePlaylist = async (playlist: PlaylistCollection) => {
    const tracks = await loadPlaylistTracks(playlist);
    if (tracks.length === 0) return;
    registerTracks(tracks);
    setActiveQueue(tracks);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      for (const t of tracks) {
        wsRef.current.send(JSON.stringify({ type: 'queue:add', trackId: t.id }));
      }
      setActiveSection('listen-together');
    } else {
      pendingQueueTrackIdsRef.current = tracks.map((t) => t.id);
      joinSyncRoom('NEON-01', displayName);
      setActiveSection('listen-together');
    }
  };

  const handleSendReaction = (emoji: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'room:reaction', emoji, senderName: displayName }),
      );
    }
  };

  const handleStartJamRoom = () => {
    setActiveSection('listen-together');
    if (!roomState) {
      joinSyncRoom('NEON-01', displayName);
    }
  };

  const mobileTabs: {
    id: AppSection;
    label: string;
    icon: React.ReactNode;
    neon: 'cyan' | 'magenta' | 'lime' | 'violet';
  }[] = [
    { id: 'trending', label: 'Trending', icon: <Flame className="w-4 h-4" />, neon: 'cyan' },
    { id: 'mixer', label: 'Mixer', icon: <Sliders className="w-4 h-4" />, neon: 'lime' },
    { id: 'listen-together', label: 'Sync', icon: <Radio className="w-4 h-4" />, neon: 'cyan' },
    { id: 'my-jams', label: 'MY JAMS', icon: <Disc3 className="w-4 h-4" />, neon: 'magenta' },
    { id: 'library', label: 'Library', icon: <Library className="w-4 h-4" />, neon: 'violet' },
  ];

  return (
    <div className="min-h-screen vibin-neon-canvas vibin-grid-overlay text-slate-100 flex flex-col">
      <TopBar
        activeSection={activeSection}
        onNavigate={(sec) => {
          setIsMixerPreviewing(false);
          if (sec === 'trending') setActivePlaylist(null);
          setActiveSection(sec);
        }}
        onStartJamRoom={handleStartJamRoom}
        isRoomConnected={wsStatus === 'connected' && roomState !== null}
      />

      {/* Mobile Compact Navigation Row */}
      <nav
        aria-label="Mobile navigation"
        className="grid grid-cols-5 md:hidden gap-1 px-2 py-1.5 border-b border-rose-400/15 bg-[#0A0306]/85"
      >
        {mobileTabs.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <PopToolButton
              key={tab.id}
              neon={tab.neon}
              onClick={() => {
                setIsMixerPreviewing(false);
                if (tab.id === 'trending') setActivePlaylist(null);
                setActiveSection(tab.id);
              }}
              icon={tab.icon}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white/14 text-white border border-white/40'
                  : 'text-white/70 border border-transparent'
              }`}
            >
              <span>{tab.label}</span>
            </PopToolButton>
          );
        })}
      </nav>

      <div className="flex flex-1 max-w-[1440px] w-full mx-auto">
        <Sidebar
          activeSection={activeSection}
          onNavigate={(sec) => {
            setIsMixerPreviewing(false);
            if (sec === 'trending') setActivePlaylist(null);
            setActiveSection(sec);
          }}
          jamsCount={jams.length}
          likedCount={likedIds.length}
          roomCode={roomState?.roomCode ?? null}
          listenerCount={roomState?.listeners.length ?? 0}
        />

        <main className="flex-1 min-w-0 p-5 md:p-8 pb-36 md:pb-32">
          {activeSection === 'trending' && activePlaylist && (
            <PlaylistDetailView
              playlist={activePlaylist}
              studioTracks={CATALOG_TRACKS}
              isLoadingTracks={isLoadingPlaylistTracks}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying && !isMixerPreviewing}
              likedIds={likedIds}
              onBack={() => setActivePlaylist(null)}
              onPlayAll={handlePlayPlaylist}
              onShufflePlay={handleShufflePlaylist}
              onQueueAll={handleQueuePlaylist}
              onPlayTrackFromPlaylist={handlePlayTrackFromPlaylist}
              onOpenTrackPlayer={handleOpenTrackPlayer}
              onToggleLike={handleToggleLike}
              onLoadDeck={handleLoadDeck}
              onQueueTrack={handleQueueTrack}
            />
          )}

          {activeSection === 'trending' && !activePlaylist && (
            <DiscoverView
              studioTracks={CATALOG_TRACKS}
              topTodayTracks={topTodayTracks}
              topTodayPlaylist={topTodayPlaylist}
              topTodayDateLabel={topTodayDateLabel}
              isLoadingTopToday={isLoadingTopToday}
              trendingPlaylists={trendingPlaylists}
              globalTracks={globalTracks}
              recommendedPlaylists={recommendedPlaylists}
              similarTracks={similarTracks}
              recommendationBasis={recommendationBasis}
              isLoadingRecommendations={isLoadingRecommendations}
              activePlaylist={activePlaylist}
              jams={jams}
              selectedLanguage={selectedLanguage}
              searchQuery={searchQuery}
              isLoadingGlobal={isLoadingGlobal}
              globalError={globalError}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying && !isMixerPreviewing}
              likedIds={likedIds}
              onSelectLanguage={loadLanguageFeed}
              onSearchGlobal={handleSearchGlobal}
              onOpenPlaylist={handleOpenPlaylist}
              onPlayPlaylist={handlePlayPlaylist}
              onPlayTrack={handlePlayTrack}
              onOpenTrackPlayer={handleOpenTrackPlayer}
              onToggleLike={handleToggleLike}
              onLoadDeck={handleLoadDeck}
              onQueueTrack={handleQueueTrack}
              onOpenMixer={() => setActiveSection('mixer')}
              onOpenListenTogether={handleStartJamRoom}
              onOpenMyJams={() => setActiveSection('my-jams')}
            />
          )}

          {(activeSection === 'library' || activeSection === 'my-jams') && (
            <LibraryView
              initialTab={activeSection === 'my-jams' ? 'my-jams' : 'all'}
              catalogTracks={mixableTracks}
              jams={jams}
              likedIds={likedIds}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying && !isMixerPreviewing}
              onPlayTrack={handlePlayTrack}
              onOpenTrackPlayer={handleOpenTrackPlayer}
              onToggleLike={handleToggleLike}
              onEditJamInMixer={handleEditJamInMixer}
              onDeleteJam={handleDeleteJam}
              onOpenMixer={() => setActiveSection('mixer')}
            />
          )}

          {activeSection === 'mixer' && (
            <MixerView
              availableTracks={mixableTracks}
              recipe={mixerRecipe}
              isPreviewPlaying={isMixerPreviewing}
              onChangeRecipe={(next) => {
                setMixerRecipe(next);
              }}
              onTogglePreview={() => {
                audioEngine.unlock();
                setIsPlaying(false);
                setIsMixerPreviewing((prev) => !prev);
              }}
              onSaveJam={handleSaveJam}
              onGoToMyJams={() => {
                setIsMixerPreviewing(false);
                setActiveSection('my-jams');
              }}
              onLoadTrackToDeck={handleLoadTrackToDeck}
            />
          )}

          {activeSection === 'listen-together' && (
            <ListenTogetherView
              roomState={roomState}
              wsStatus={wsStatus}
              localListenerId={listenerId}
              localDisplayName={displayName}
              allTracks={allTracks}
              currentPositionSec={positionSec}
              onJoinRoom={joinSyncRoom}
              onLeaveRoom={leaveSyncRoom}
              onSyncPlayToggle={handleTogglePlay}
              onSyncSelectTrack={(t) => {
                audioEngine.unlock();
                registerTracks([t]);
                setIsMixerPreviewing(false);
                setCurrentTrackId(t.id);
                setPositionSec(0);
                setIsPlaying(true);
                sendRoomPlayback(t, true, 0);
              }}
              onSyncNext={() => handleStepTrack(1)}
              onSendReaction={handleSendReaction}
            />
          )}
        </main>
      </div>

      <BottomPlayer
        track={currentTrack}
        isPlaying={isPlaying && !isMixerPreviewing}
        positionSec={positionSec}
        volume={volume}
        isLiked={likedIds.includes(currentTrack.id)}
        roomCode={roomState?.roomCode ?? null}
        onTogglePlay={handleTogglePlay}
        onPrev={() => handleStepTrack(-1)}
        onNext={() => handleStepTrack(1)}
        onSeek={handleSeek}
        onVolumeChange={setVolume}
        onToggleLike={handleToggleLike}
        onSendToMixer={(t) => handleLoadDeck('A', t)}
        onOpenRoom={() => setActiveSection('listen-together')}
        onExpand={() => setIsNowPlayingOpen(true)}
      />

      {isNowPlayingOpen && (
        <NowPlayingView
          track={currentTrack}
          isPlaying={isPlaying && !isMixerPreviewing}
          positionSec={positionSec}
          volume={volume}
          isLiked={likedIds.includes(currentTrack.id)}
          roomCode={roomState?.roomCode ?? null}
          upNextTracks={
            activeQueue && activeQueue.length > 0
              ? activeQueue
              : similarTracks.length > 0
                ? similarTracks
                : globalTracks.length > 0
                  ? globalTracks
                  : CATALOG_TRACKS
          }
          contextLabel={activePlaylist?.title}
          onClose={() => setIsNowPlayingOpen(false)}
          onTogglePlay={handleTogglePlay}
          onPrev={() => handleStepTrack(-1)}
          onNext={() => handleStepTrack(1)}
          onSeek={handleSeek}
          onVolumeChange={setVolume}
          onToggleLike={handleToggleLike}
          onSelectTrack={(t) => handleOpenTrackPlayer(t)}
          onLoadDeck={handleLoadDeck}
          onQueueTrack={handleQueueTrack}
          onEditJamInMixer={handleEditJamInMixer}
          onOpenRoom={() => setActiveSection('listen-together')}
        />
      )}
    </div>
  );
}
