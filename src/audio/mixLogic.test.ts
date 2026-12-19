import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCuratedLanguagePlaylist,
  buildJamTrack,
  calculateCrossfadeGains,
  calculatePlaybackRate,
  cleanTrackTitleForLyrics,
  computeSyncedPosition,
  filterPlaylistTracks,
  filterSimilarTracks,
  formatCompactCount,
  formatTime,
  formatTotalDuration,
  getActiveLyricIndex,
  isAllowedAudioStreamUrl,
  isValidAudiusTrackId,
  mapAudiusPlaylist,
  mapAudiusTrack,
  parseSyncedLyrics,
  sortTracksByPopularity,
  validateJamTitle,
  type MashupRecipe,
  type Track,
} from './mixLogic';

const sampleTrackA: Track = {
  id: 't1',
  title: 'Neon Drift',
  artist: 'Kairo Vance',
  genre: 'Synthwave',
  language: 'English',
  bpm: 124,
  musicalKey: 'Am',
  durationSec: 180,
  coverUrl: '/cover1.jpg',
  accentColor: 'cyan',
  synthPreset: {
    rootMidi: 45,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bassPattern: [0, 0, 3, 5],
    leadPattern: [7, 10, 12, 7],
    kickStyle: 'four-on-floor',
    waveform: 'sawtooth',
  },
};

const sampleTrackB: Track = {
  id: 't2',
  title: 'Midnight Pulse',
  artist: 'Lina Sora',
  genre: 'Future House',
  language: 'Hindi',
  bpm: 128,
  musicalKey: 'Cm',
  durationSec: 195,
  coverUrl: '/cover2.jpg',
  accentColor: 'magenta',
  synthPreset: {
    rootMidi: 48,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bassPattern: [0, 7, 5, 3],
    leadPattern: [12, 10, 7, 5],
    kickStyle: 'ukg',
    waveform: 'triangle',
  },
};

test('calculateCrossfadeGains produces equal-power curves', () => {
  const left = calculateCrossfadeGains(-1);
  assert.equal(left.gainA, 1);
  assert.ok(left.gainB < 0.001);

  const center = calculateCrossfadeGains(0);
  assert.ok(Math.abs(center.gainA - 0.7071) < 0.01);
  assert.ok(Math.abs(center.gainB - 0.7071) < 0.01);

  const right = calculateCrossfadeGains(1);
  assert.ok(right.gainA < 0.001);
  assert.equal(right.gainB, 1);
});

test('calculatePlaybackRate clamps extremes safely', () => {
  assert.equal(calculatePlaybackRate(120, 120), 1);
  assert.equal(calculatePlaybackRate(100, 125), 1.25);
  assert.equal(calculatePlaybackRate(60, 240), 2.0);
  assert.equal(calculatePlaybackRate(200, 50), 0.5);
});

test('computeSyncedPosition advances only when playing and wraps on track duration', () => {
  assert.equal(computeSyncedPosition(42, 1000, false, 6000, 180), 42);
  assert.equal(computeSyncedPosition(42, 1000, true, 6000, 180), 47);
  assert.equal(computeSyncedPosition(178, 1000, true, 6000, 180), 3);
});

test('validateJamTitle enforces non-empty length bounds', () => {
  assert.equal(validateJamTitle('   ').valid, false);
  assert.equal(validateJamTitle('A').valid, false);
  assert.equal(validateJamTitle('Neon Velvet Flip').valid, true);
  assert.equal(validateJamTitle('  Neon Velvet Flip  ').trimmed, 'Neon Velvet Flip');
});

test('buildJamTrack creates a valid MY JAMS mashup track with deck snapshots', () => {
  const recipe: MashupRecipe = {
    deckA: {
      trackId: 't1',
      gain: 0.9,
      eqLow: 2,
      eqMid: 0,
      eqHigh: -1,
      filterCutoff: 0.9,
      stems: { drums: true, bass: true, melody: false },
    },
    deckB: {
      trackId: 't2',
      gain: 0.85,
      eqLow: -6,
      eqMid: 2,
      eqHigh: 3,
      filterCutoff: 1,
      stems: { drums: false, bass: false, melody: true },
    },
    crossfader: 0,
    masterBpm: 126,
    echoMix: 0.25,
  };

  const jam = buildJamTrack({
    id: 'jam-1',
    title: 'Neon Velvet Flip',
    recipe,
    trackA: sampleTrackA,
    trackB: sampleTrackB,
    coverUrl: '/myjams.jpg',
  });

  assert.equal(jam.isJam, true);
  assert.equal(jam.artist, 'Kairo Vance × Lina Sora');
  assert.equal(jam.language, 'English × Hindi');
  assert.equal(jam.bpm, 126);
  assert.equal(jam.durationSec, 195);
  assert.equal(jam.genre, 'MY JAMS Mashup');
  assert.equal(jam.mashupRecipe?.deckA.trackSnapshot?.id, 't1');
});

test('formatTime formats mm:ss cleanly', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(195), '3:15');
});

test('isAllowedAudioStreamUrl permits Apple CDN and blocks SSRF targets', () => {
  assert.equal(
    isAllowedAudioStreamUrl('https://audio-ssl.itunes.apple.com/itunes-assets/test.m4a'),
    true,
  );
  assert.equal(isAllowedAudioStreamUrl('http://audio-ssl.itunes.apple.com/test.m4a'), false);
  assert.equal(isAllowedAudioStreamUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedAudioStreamUrl('https://evil.example.com/audio.mp3'), false);
});

test('isValidAudiusTrackId validates safe track IDs and rejects path traversal', () => {
  assert.equal(isValidAudiusTrackId('bpP18AM'), true);
  assert.equal(isValidAudiusTrackId('track_01-ab'), true);
  assert.equal(isValidAudiusTrackId('../etc'), false);
  assert.equal(isValidAudiusTrackId('ab'), false);
  assert.equal(isValidAudiusTrackId('bad/id'), false);
});

test('mapAudiusTrack maps full-length streamable tracks and filters short clips', () => {
  const shortClip = mapAudiusTrack(
    { id: 'abc123', title: 'Short', duration: 30, is_streamable: true },
    0,
    'Hindi',
    '/fallback.jpg',
    sampleTrackA.synthPreset,
  );
  assert.equal(shortClip, null);

  const fullTrack = mapAudiusTrack(
    {
      id: 'bpP18AM',
      title: 'Full Neon Song',
      genre: 'Electronic',
      duration: 245,
      bpm: 126,
      is_streamable: true,
      artwork: { '480x480': 'https://node.example/art.jpg' },
      user: { name: 'RIXX' },
    },
    1,
    'Global',
    '/fallback.jpg',
    sampleTrackA.synthPreset,
  );
  assert.ok(fullTrack);
  assert.equal(fullTrack.id, 'audius-bpP18AM');
  assert.equal(fullTrack.durationSec, 245);
  assert.equal(fullTrack.audioUrl, '/api/music/audius-stream/bpP18AM');
  assert.equal(fullTrack.artist, 'RIXX');
});

test('mapAudiusPlaylist maps valid community playlists and skips tiny ones', () => {
  const tiny = mapAudiusPlaylist(
    { id: 'pl1', playlist_name: 'Too Small', playlist_contents: [{ track_id: '1' }] },
    0,
    'Tamil',
    'Kollywood',
    '/fallback.jpg',
  );
  assert.equal(tiny, null);

  const valid = mapAudiusPlaylist(
    {
      id: 'DOPRl',
      playlist_name: 'Tamil Top Beats',
      is_album: true,
      playlist_contents: [{ track_id: '1' }, { track_id: '2' }, { track_id: '3' }],
      user: { name: 'DJ Aravind' },
    },
    1,
    'Tamil',
    'Kollywood',
    '/fallback.jpg',
  );
  assert.ok(valid);
  assert.equal(valid.isAlbum, true);
  assert.equal(valid.trackCount, 3);
  assert.equal(valid.audiusId, 'DOPRl');
  assert.equal(valid.coverUrl, '/fallback.jpg');
});

test('buildCuratedLanguagePlaylist and filterSimilarTracks behave deterministically', () => {
  const pl = buildCuratedLanguagePlaylist({
    id: 'curated-hindi',
    title: 'Hindi Trending Hits',
    subtitle: 'Top full-length Bollywood tracks',
    language: 'Hindi',
    genre: 'Bollywood',
    isAlbum: false,
    tracks: [sampleTrackA, sampleTrackB],
    fallbackCoverUrl: '/fallback.jpg',
  });
  assert.ok(pl);
  assert.equal(pl.trackCount, 2);
  assert.equal(pl.coverUrl, '/cover1.jpg');

  const similar = filterSimilarTracks([sampleTrackA, sampleTrackB, sampleTrackB], ['t1'], 5);
  assert.equal(similar.length, 1);
  assert.equal(similar[0].id, 't2');
});

test('cleanTrackTitleForLyrics strips remix and language clutter cleanly', () => {
  assert.equal(
    cleanTrackTitleForLyrics('Kaavaalaa from jailer tamil (Official Audio)'),
    'Kaavaalaa jailer',
  );
  assert.equal(cleanTrackTitleForLyrics('Tum Hi Ho [Slowed + Reverb]'), 'Tum Hi Ho');
  assert.equal(cleanTrackTitleForLyrics('Neon_Drift - Remix'), 'Neon Drift');
});

test('parseSyncedLyrics and getActiveLyricIndex track playback timestamps accurately', () => {
  const sampleLrc = [
    '[00:05.20] First neon line',
    '[00:12.500] Second pulse line',
    '[00:15.00]   ',
    '[00:22.00] Final chorus drop',
  ].join('\n');

  const lines = parseSyncedLyrics(sampleLrc);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].timeSec, 5.2);
  assert.equal(lines[1].timeSec, 12.5);
  assert.equal(lines[2].text, 'Final chorus drop');

  assert.equal(getActiveLyricIndex(lines, 1), -1);
  assert.equal(getActiveLyricIndex(lines, 5.3), 0);
  assert.equal(getActiveLyricIndex(lines, 18), 1);
  assert.equal(getActiveLyricIndex(lines, 25), 2);
});

test('formatCompactCount formats large counts concisely', () => {
  assert.equal(formatCompactCount(420), '420');
  assert.equal(formatCompactCount(19188), '19.2K');
  assert.equal(formatCompactCount(2500000), '2.5M');
  assert.equal(formatCompactCount(undefined), '—');
});

test('sortTracksByPopularity orders highest playCount tracks first without mutating input', () => {
  const input: Track[] = [
    { ...sampleTrackA, id: 'low', playCount: 150 },
    { ...sampleTrackB, id: 'high', playCount: 95000 },
    { ...sampleTrackA, id: 'none', playCount: undefined },
    { ...sampleTrackB, id: 'mid', playCount: 4200 },
  ];
  const sorted = sortTracksByPopularity(input);
  assert.deepEqual(
    sorted.map((t) => t.id),
    ['high', 'mid', 'low', 'none'],
  );
  assert.equal(input[0].id, 'low');
});

test('formatTotalDuration formats combined playlist lengths cleanly', () => {
  assert.equal(formatTotalDuration([]), '0 min');
  assert.equal(
    formatTotalDuration([
      { ...sampleTrackA, durationSec: 180 },
      { ...sampleTrackB, durationSec: 240 },
    ]),
    '7 min',
  );
  assert.equal(
    formatTotalDuration(Array.from({ length: 28 }, (_, i) => ({ ...sampleTrackA, id: `tr-${i}`, durationSec: 215 }))),
    '1 hr 40 min',
  );
});

test('filterPlaylistTracks filters across title, artist, genre, and language while keeping order', () => {
  const tracks: Track[] = [
    { ...sampleTrackA, id: '1', title: 'Tum Hi Ho', artist: 'Arijit Singh', genre: 'Bollywood', language: 'Hindi' },
    { ...sampleTrackB, id: '2', title: 'Kaavaalaa', artist: 'Anirudh', genre: 'Kollywood', language: 'Tamil' },
    { ...sampleTrackA, id: '3', title: 'Kesariya', artist: 'Arijit Singh', genre: 'Bollywood', language: 'Hindi' },
  ];
  assert.equal(filterPlaylistTracks(tracks, '').length, 3);
  assert.deepEqual(
    filterPlaylistTracks(tracks, 'arijit').map((t) => t.id),
    ['1', '3'],
  );
  assert.deepEqual(
    filterPlaylistTracks(tracks, 'tamil').map((t) => t.id),
    ['2'],
  );
  assert.equal(filterPlaylistTracks(tracks, 'nonexistent').length, 0);
});

