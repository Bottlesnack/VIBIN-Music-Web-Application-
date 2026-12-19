import type { MashupRecipe, Track } from '../audio/mixLogic';

export const HERO_STUDIO_IMAGE = '/src/assets/images/hero_vibin_studio_1797435168279.jpg';
export const MY_JAMS_COVER_IMAGE = '/src/assets/images/cover_my_jams_1797435169391.jpg';

export const CATALOG_TRACKS: Track[] = [
  {
    id: 'vibin-neon-drift',
    title: 'Neon Drift',
    artist: 'Kairo Vance',
    genre: 'Synthwave',
    bpm: 124,
    musicalKey: 'Am',
    durationSec: 184,
    coverUrl: '/src/assets/images/cover_neon_drift_1797435165053.jpg',
    accentColor: 'cyan',
    synthPreset: {
      rootMidi: 45, // A2
      scale: [0, 2, 3, 5, 7, 8, 10],
      bassPattern: [0, 0, 5, 5, 3, 3, 7, 5],
      leadPattern: [7, 12, 10, 7, 5, 7, 3, 5],
      kickStyle: 'four-on-floor',
      waveform: 'sawtooth',
    },
  },
  {
    id: 'vibin-midnight-pulse',
    title: 'Midnight Pulse',
    artist: 'Lina Sora',
    genre: 'Future House',
    bpm: 126,
    musicalKey: 'Cm',
    durationSec: 196,
    coverUrl: '/src/assets/images/cover_midnight_pulse_1797435170358.jpg',
    accentColor: 'magenta',
    synthPreset: {
      rootMidi: 48, // C3
      scale: [0, 2, 3, 5, 7, 8, 10],
      bassPattern: [0, 0, 7, 0, 5, 5, 3, 7],
      leadPattern: [12, 10, 7, 12, 15, 12, 10, 7],
      kickStyle: 'four-on-floor',
      waveform: 'triangle',
    },
  },
  {
    id: 'vibin-cyber-velvet',
    title: 'Cyber Velvet',
    artist: 'Milo & Haze',
    genre: 'Future R&B',
    bpm: 96,
    musicalKey: 'Dm',
    durationSec: 172,
    coverUrl: '/src/assets/images/cover_cyber_velvet_1797435171245.jpg',
    accentColor: 'violet',
    synthPreset: {
      rootMidi: 50, // D3
      scale: [0, 2, 3, 5, 7, 9, 10],
      bassPattern: [0, 3, 5, 0, 7, 5, 3, 2],
      leadPattern: [7, 9, 12, 10, 7, 5, 7, 3],
      kickStyle: 'halftime',
      waveform: 'sine',
    },
  },
  {
    id: 'vibin-acid-horizon',
    title: 'Acid Horizon',
    artist: 'Vespera',
    genre: 'Electro Bass',
    bpm: 132,
    musicalKey: 'F#m',
    durationSec: 205,
    coverUrl: '/src/assets/images/cover_acid_horizon_1797435172266.jpg',
    accentColor: 'lime',
    synthPreset: {
      rootMidi: 42, // F#2
      scale: [0, 1, 3, 5, 7, 8, 11],
      bassPattern: [0, 0, 12, 0, 7, 8, 5, 3],
      leadPattern: [12, 11, 8, 7, 12, 15, 11, 8],
      kickStyle: 'breakbeat',
      waveform: 'square',
    },
  },
  {
    id: 'vibin-chrome-echo',
    title: 'Chrome Echoes',
    artist: 'Solis Nine',
    genre: 'Melodic Techno',
    bpm: 124,
    musicalKey: 'Em',
    durationSec: 212,
    coverUrl: '/src/assets/images/cover_neon_drift_1797435165053.jpg',
    accentColor: 'cyan',
    synthPreset: {
      rootMidi: 40, // E2
      scale: [0, 2, 3, 5, 7, 8, 10],
      bassPattern: [0, 0, 0, 7, 5, 5, 3, 2],
      leadPattern: [7, 8, 10, 12, 10, 8, 7, 5],
      kickStyle: 'four-on-floor',
      waveform: 'sawtooth',
    },
  },
  {
    id: 'vibin-afterglow-ukg',
    title: 'Afterglow 2AM',
    artist: 'Tala & Ryn',
    genre: 'UK Garage',
    bpm: 130,
    musicalKey: 'Gm',
    durationSec: 168,
    coverUrl: '/src/assets/images/cover_midnight_pulse_1797435170358.jpg',
    accentColor: 'magenta',
    synthPreset: {
      rootMidi: 43, // G2
      scale: [0, 2, 3, 5, 7, 9, 10],
      bassPattern: [0, 7, 5, 0, 3, 5, 7, 10],
      leadPattern: [10, 12, 15, 12, 10, 7, 9, 12],
      kickStyle: 'ukg',
      waveform: 'triangle',
    },
  },
  {
    id: 'vibin-starlight-tape',
    title: 'Starlight Cassette',
    artist: 'Noa Kade',
    genre: 'Lo-Fi Synth',
    bpm: 92,
    musicalKey: 'Bm',
    durationSec: 158,
    coverUrl: '/src/assets/images/cover_cyber_velvet_1797435171245.jpg',
    accentColor: 'violet',
    synthPreset: {
      rootMidi: 47, // B2
      scale: [0, 2, 3, 5, 7, 8, 10],
      bassPattern: [0, 5, 3, 7, 0, 3, 5, 2],
      leadPattern: [12, 10, 7, 5, 7, 10, 12, 14],
      kickStyle: 'halftime',
      waveform: 'sine',
    },
  },
  {
    id: 'vibin-subzero-rush',
    title: 'Subzero Rush',
    artist: 'Kuro & Lex',
    genre: 'Hyper Bass',
    bpm: 136,
    musicalKey: 'Am',
    durationSec: 178,
    coverUrl: '/src/assets/images/cover_acid_horizon_1797435172266.jpg',
    accentColor: 'lime',
    synthPreset: {
      rootMidi: 45,
      scale: [0, 2, 3, 5, 7, 8, 10],
      bassPattern: [0, 0, 10, 7, 0, 12, 8, 5],
      leadPattern: [15, 12, 10, 7, 12, 15, 17, 12],
      kickStyle: 'breakbeat',
      waveform: 'sawtooth',
    },
  },
];

export const STARTER_MASHUP_RECIPE: MashupRecipe = {
  deckA: {
    trackId: 'vibin-neon-drift',
    gain: 0.92,
    eqLow: 2,
    eqMid: 0,
    eqHigh: -1,
    filterCutoff: 0.9,
    stems: { drums: true, bass: true, melody: false },
  },
  deckB: {
    trackId: 'vibin-midnight-pulse',
    gain: 0.88,
    eqLow: -6,
    eqMid: 2,
    eqHigh: 3,
    filterCutoff: 0.95,
    stems: { drums: false, bass: false, melody: true },
  },
  crossfader: 0,
  masterBpm: 125,
  echoMix: 0.2,
};

export const STARTER_JAMS: Track[] = [
  {
    id: 'jam-starter-1',
    title: 'Neon Pulse Flip',
    artist: 'Kairo Vance × Lina Sora',
    genre: 'MY JAMS Mashup',
    bpm: 125,
    musicalKey: 'Am / Cm',
    durationSec: 196,
    coverUrl: MY_JAMS_COVER_IMAGE,
    accentColor: 'cyan',
    synthPreset: CATALOG_TRACKS[0].synthPreset,
    isJam: true,
    mashupRecipe: STARTER_MASHUP_RECIPE,
    createdAt: '2026-12-16T00:00:00.000Z',
  },
];

export interface MoodCollection {
  id: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  trackIds: string[];
  accent: 'cyan' | 'magenta' | 'violet' | 'lime';
}

export const MOOD_COLLECTIONS: MoodCollection[] = [
  {
    id: 'col-neon-drive',
    title: 'Midnight Drive',
    subtitle: 'Analog synthwave and driving 124 BPM grooves',
    coverUrl: '/src/assets/images/cover_neon_drift_1797435165053.jpg',
    trackIds: ['vibin-neon-drift', 'vibin-chrome-echo'],
    accent: 'cyan',
  },
  {
    id: 'col-club-pulse',
    title: 'Club Frequency',
    subtitle: 'Liquid house basslines and crisp garage percussion',
    coverUrl: '/src/assets/images/cover_midnight_pulse_1797435170358.jpg',
    trackIds: ['vibin-midnight-pulse', 'vibin-afterglow-ukg'],
    accent: 'magenta',
  },
  {
    id: 'col-velvet-chill',
    title: 'Velvet Afterhours',
    subtitle: 'Warm nocturnal R&B chords and tape-saturated keys',
    coverUrl: '/src/assets/images/cover_cyber_velvet_1797435171245.jpg',
    trackIds: ['vibin-cyber-velvet', 'vibin-starlight-tape'],
    accent: 'violet',
  },
  {
    id: 'col-acid-grid',
    title: 'Acid Grid',
    subtitle: 'High-energy breakbeats and laser-cut electro leads',
    coverUrl: '/src/assets/images/cover_acid_horizon_1797435172266.jpg',
    trackIds: ['vibin-acid-horizon', 'vibin-subzero-rush'],
    accent: 'lime',
  },
];
