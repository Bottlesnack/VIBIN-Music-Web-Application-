import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySyncEvent,
  createInitialRoomState,
  normalizeRoomCode,
  shouldHardSeek,
} from './syncLogic';

test('applySyncEvent handles user join and leave idempotently', () => {
  let state = createInitialRoomState('NEON-01', 'track-1', 1000);
  const alice = { id: 'u1', name: 'Alice', color: '#00F0FF', isHost: true };
  const bob = { id: 'u2', name: 'Bob', color: '#FF2E93', isHost: false };

  state = applySyncEvent(state, { type: 'user:joined', listener: alice });
  state = applySyncEvent(state, { type: 'user:joined', listener: alice }); // duplicate
  state = applySyncEvent(state, { type: 'user:joined', listener: bob });

  assert.equal(state.listeners.length, 2);
  assert.equal(state.hostId, 'u1');

  state = applySyncEvent(state, { type: 'user:left', listenerId: 'u1', newHostId: 'u2' });
  assert.equal(state.listeners.length, 1);
  assert.equal(state.listeners[0].isHost, true);
  assert.equal(state.hostId, 'u2');
});

test('applySyncEvent updates playback and deduplicates reactions/queue', () => {
  let state = createInitialRoomState('NEON-01', 'track-1', 1000);

  state = applySyncEvent(state, {
    type: 'playback:update',
    playback: { trackId: 'track-3', isPlaying: true, positionSec: 18.5, updatedAtMs: 2500 },
    actorName: 'Alice',
  });
  assert.equal(state.playback.trackId, 'track-3');
  assert.equal(state.playback.isPlaying, true);
  assert.equal(state.playback.positionSec, 18.5);

  state = applySyncEvent(state, { type: 'queue:added', trackId: 'track-5' });
  state = applySyncEvent(state, { type: 'queue:added', trackId: 'track-5' });
  assert.deepEqual(state.queue, ['track-5']);

  const reaction = { id: 'r1', senderName: 'Alice', emoji: '⚡', timestampMs: 3000 };
  state = applySyncEvent(state, { type: 'room:reaction', reaction });
  state = applySyncEvent(state, { type: 'room:reaction', reaction });
  assert.equal(state.reactions.length, 1);
});

test('shouldHardSeek detects drift beyond threshold', () => {
  assert.equal(shouldHardSeek(10.0, 10.4, 1.25), false);
  assert.equal(shouldHardSeek(10.0, 12.2, 1.25), true);
});

test('normalizeRoomCode strips invalid chars and uppercases', () => {
  assert.equal(normalizeRoomCode(' neon 99! '), 'NEON99');
  assert.equal(normalizeRoomCode('vibe-01'), 'VIBE-01');
});
