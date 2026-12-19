import type { Track } from '../audio/mixLogic';

export interface RoomListener {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
}

export interface RoomPlaybackState {
  trackId: string;
  isPlaying: boolean;
  positionSec: number;
  updatedAtMs: number;
  track?: Track;
}

export interface RoomReaction {
  id: string;
  senderName: string;
  emoji: string;
  timestampMs: number;
}

export interface SyncRoomState {
  roomCode: string;
  hostId: string | null;
  listeners: RoomListener[];
  playback: RoomPlaybackState;
  queue: string[];
  reactions: RoomReaction[];
}

export type SyncEvent =
  | { type: 'room:state'; state: SyncRoomState }
  | { type: 'user:joined'; listener: RoomListener }
  | { type: 'user:left'; listenerId: string; newHostId: string | null }
  | { type: 'playback:update'; playback: RoomPlaybackState; actorName: string }
  | { type: 'queue:added'; trackId: string }
  | { type: 'room:reaction'; reaction: RoomReaction };

export function createInitialRoomState(
  roomCode: string,
  defaultTrackId: string,
  nowMs = Date.now(),
): SyncRoomState {
  return {
    roomCode,
    hostId: null,
    listeners: [],
    playback: {
      trackId: defaultTrackId,
      isPlaying: false,
      positionSec: 0,
      updatedAtMs: nowMs,
    },
    queue: [],
    reactions: [],
  };
}

export function applySyncEvent(state: SyncRoomState, event: SyncEvent): SyncRoomState {
  switch (event.type) {
    case 'room:state':
      return event.state;

    case 'user:joined': {
      const exists = state.listeners.some((l) => l.id === event.listener.id);
      if (exists) {
        return {
          ...state,
          listeners: state.listeners.map((l) =>
            l.id === event.listener.id ? event.listener : l,
          ),
        };
      }
      return {
        ...state,
        hostId: state.hostId ?? (event.listener.isHost ? event.listener.id : null),
        listeners: [...state.listeners, event.listener],
      };
    }

    case 'user:left': {
      const filtered = state.listeners
        .filter((l) => l.id !== event.listenerId)
        .map((l) => ({ ...l, isHost: l.id === event.newHostId }));
      return {
        ...state,
        hostId: event.newHostId,
        listeners: filtered,
      };
    }

    case 'playback:update':
      return {
        ...state,
        playback: event.playback,
      };

    case 'queue:added': {
      if (state.queue.includes(event.trackId)) return state;
      return {
        ...state,
        queue: [...state.queue, event.trackId],
      };
    }

    case 'room:reaction': {
      if (state.reactions.some((r) => r.id === event.reaction.id)) return state;
      return {
        ...state,
        reactions: [...state.reactions.slice(-14), event.reaction],
      };
    }

    default:
      return state;
  }
}

export function shouldHardSeek(
  localPosSec: number,
  targetPosSec: number,
  thresholdSec = 1.25,
): boolean {
  return Math.abs(localPosSec - targetPosSec) > thresholdSec;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
}
