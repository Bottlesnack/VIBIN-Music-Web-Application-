import React, { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Drum,
  Music2,
  Pause,
  Play,
  Save,
  Search,
  Sparkles,
  Trophy,
  Upload,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  calculateCrossfadeGains,
  formatCompactCount,
  formatTime,
  validateJamTitle,
  type DeckSettings,
  type GlobalDeckSearchResult,
  type MashupRecipe,
  type StemType,
  type Track,
} from '../audio/mixLogic';
import { audioEngine } from '../audio/audioEngine';
import { PopToolButton } from './PopToolButton';

interface MixerViewProps {
  availableTracks: Track[];
  recipe: MashupRecipe;
  isPreviewPlaying: boolean;
  onChangeRecipe: (next: MashupRecipe) => void;
  onTogglePreview: () => void;
  onSaveJam: (title: string, recipe: MashupRecipe) => Promise<boolean>;
  onGoToMyJams: () => void;
  onLoadTrackToDeck: (deck: 'A' | 'B', track: Track) => void;
}

export const MixerView: React.FC<MixerViewProps> = ({
  availableTracks,
  recipe,
  isPreviewPlaying,
  onChangeRecipe,
  onTogglePreview,
  onSaveJam,
  onGoToMyJams,
  onLoadTrackToDeck,
}) => {
  const [jamTitle, setJamTitle] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [customFileNames, setCustomFileNames] = useState<{ A?: string; B?: string }>({});
  const [deckSearch, setDeckSearch] = useState<{ A: string; B: string }>({ A: '', B: '' });
  const [deckSearching, setDeckSearching] = useState<{ A: boolean; B: boolean }>({
    A: false,
    B: false,
  });
  const [deckSearchError, setDeckSearchError] = useState<{ A?: string; B?: string }>({});
  const [deckSearchResults, setDeckSearchResults] = useState<{
    A: GlobalDeckSearchResult | null;
    B: GlobalDeckSearchResult | null;
  }>({ A: null, B: null });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const trackA =
    recipe.deckA.trackSnapshot && recipe.deckA.trackSnapshot.id === recipe.deckA.trackId
      ? recipe.deckA.trackSnapshot
      : availableTracks.find((t) => t.id === recipe.deckA.trackId) ?? availableTracks[0];
  const trackB =
    recipe.deckB.trackSnapshot && recipe.deckB.trackSnapshot.id === recipe.deckB.trackId
      ? recipe.deckB.trackSnapshot
      : availableTracks.find((t) => t.id === recipe.deckB.trackId) ?? availableTracks[1] ?? availableTracks[0];
  const xfade = calculateCrossfadeGains(recipe.crossfader);

  useEffect(() => {
    let animId = 0;
    let alive = true;
    const bins = new Uint8Array(64);
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const hasLive = audioEngine.getFrequencyData(bins);
          const count = 42;
          const gap = 3;
          const bw = (w - gap * (count - 1)) / count;

          for (let i = 0; i < count; i++) {
            const val = hasLive
              ? bins[i % bins.length] / 255
              : isPreviewPlaying
                ? 0.25 + 0.55 * Math.abs(Math.sin(Date.now() / 180 + i * 0.38))
                : 0.1 + 0.08 * Math.abs(Math.sin(i * 0.5));
            const bh = Math.max(4, val * (h - 6));
            const x = i * (bw + gap);
            const y = h - bh;
            const ratio = i / count;
            const grad = ctx.createLinearGradient(x, y, x, h);
            grad.addColorStop(0, ratio < 0.5 ? '#FFFFFF' : '#FFE4E8');
            grad.addColorStop(1, 'rgba(255, 255, 255, 0.16)');
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, bw, bh);
          }
        }
      }
      if (alive && isPreviewPlaying) {
        animId = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => {
      alive = false;
      cancelAnimationFrame(animId);
    };
  }, [isPreviewPlaying]);

  const updateDeck = (deckKey: 'deckA' | 'deckB', patch: Partial<DeckSettings>) => {
    onChangeRecipe({
      ...recipe,
      [deckKey]: { ...recipe[deckKey], ...patch },
    });
  };

  const toggleStem = (deckKey: 'deckA' | 'deckB', stem: StemType) => {
    const deck = recipe[deckKey];
    updateDeck(deckKey, {
      stems: {
        ...deck.stems,
        [stem]: !deck.stems[stem],
      },
    });
  };

  const applyMashupPreset = (preset: 'drums-a-melody-b' | 'blend-all' | 'drop-swap') => {
    if (preset === 'drums-a-melody-b') {
      onChangeRecipe({
        ...recipe,
        deckA: {
          ...recipe.deckA,
          stems: { drums: true, bass: true, melody: false },
          eqLow: 2,
          eqHigh: -2,
        },
        deckB: {
          ...recipe.deckB,
          stems: { drums: false, bass: false, melody: true },
          eqLow: -6,
          eqHigh: 3,
        },
        crossfader: 0,
      });
    } else if (preset === 'blend-all') {
      onChangeRecipe({
        ...recipe,
        deckA: { ...recipe.deckA, stems: { drums: true, bass: true, melody: true }, eqLow: 0, eqHigh: 0 },
        deckB: { ...recipe.deckB, stems: { drums: true, bass: false, melody: true }, eqLow: -4, eqHigh: 1 },
        crossfader: 0,
      });
    } else {
      onChangeRecipe({
        ...recipe,
        deckA: { ...recipe.deckA, stems: { drums: false, bass: false, melody: true }, eqLow: -5, eqHigh: 2 },
        deckB: { ...recipe.deckB, stems: { drums: true, bass: true, melody: false }, eqLow: 3, eqHigh: -1 },
        crossfader: 0.15,
      });
    }
  };

  const handleFileUpload = async (deck: 'A' | 'B', file: File | undefined) => {
    if (!file) return;
    try {
      await audioEngine.loadCustomAudioFile(deck, file);
      setCustomFileNames((prev) => ({ ...prev, [deck]: file.name }));
    } catch {
      setSaveError(`Could not decode "${file.name}". Try an MP3 or WAV file.`);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavedNotice(null);
    const validation = validateJamTitle(jamTitle);
    if (!validation.valid) {
      setSaveError(validation.error ?? 'Invalid mashup title.');
      return;
    }
    setIsSaving(true);
    const ok = await onSaveJam(validation.trimmed, recipe);
    setIsSaving(false);
    if (ok) {
      setSavedNotice(`Saved "${validation.trimmed}" to MY JAMS.`);
      setJamTitle('');
    } else {
      setSaveError('Failed to save mashup. Please try again.');
    }
  };

  const handleQuickDeckSearch = async (deckLetter: 'A' | 'B', e: React.FormEvent) => {
    e.preventDefault();
    const q = deckSearch[deckLetter].trim();
    if (!q) return;
    setDeckSearching((prev) => ({ ...prev, [deckLetter]: true }));
    setDeckSearchError((prev) => ({ ...prev, [deckLetter]: undefined }));
    try {
      const res = await fetch(`/api/music/global-search-deck?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setDeckSearchError((prev) => ({
          ...prev,
          [deckLetter]: 'Could not reach global song search right now.',
        }));
        return;
      }
      const data = (await res.json()) as GlobalDeckSearchResult;
      setDeckSearchResults((prev) => ({ ...prev, [deckLetter]: data }));
      if (!data.matchedTrack && data.results.length === 0) {
        setDeckSearchError((prev) => ({
          ...prev,
          [deckLetter]: `No global songs matched "${q}". Try another title or artist.`,
        }));
      }
    } catch {
      setDeckSearchError((prev) => ({
        ...prev,
        [deckLetter]: 'Global search failed. Please check connection and try again.',
      }));
    } finally {
      setDeckSearching((prev) => ({ ...prev, [deckLetter]: false }));
    }
  };

  const handleSelectTrackForDeck = (deckLetter: 'A' | 'B', chosen: Track) => {
    audioEngine.clearCustomAudioFile(deckLetter);
    setCustomFileNames((prev) => ({ ...prev, [deckLetter]: undefined }));
    onLoadTrackToDeck(deckLetter, chosen);
  };

  const renderDeck = (
    deckLetter: 'A' | 'B',
    deckKey: 'deckA' | 'deckB',
    track: Track,
    neon: 'cyan' | 'magenta',
  ) => {
    const deck = recipe[deckKey];
    const borderClass = neon === 'cyan' ? 'border-white/35' : 'border-white/35';
    const titleColor = neon === 'cyan' ? 'text-white' : 'text-white';
    const sliderClass = neon === 'cyan' ? 'neon-slider' : 'neon-slider magenta';
    const searchResult = deckSearchResults[deckLetter];

    const stemConfig: { key: StemType; label: string; icon: React.ReactNode }[] = [
      { key: 'drums', label: 'Drums', icon: <Drum className="w-4 h-4" /> },
      { key: 'bass', label: 'Bass', icon: <Waves className="w-4 h-4" /> },
      { key: 'melody', label: 'Melody', icon: <Music2 className="w-4 h-4" /> },
    ];

    return (
      <section
        aria-label={`Mixer Deck ${deckLetter}`}
        className={`rounded-2xl border ${borderClass} bg-[#0E0407]/90 p-5 space-y-4`}
      >
        {/* Deck Header + Track Picker */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={track.coverUrl}
              alt={track.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/src/assets/images/cover_neon_drift_1797435165053.jpg';
              }}
              className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <p className={`text-xs font-semibold ${titleColor}`}>
                Deck {deckLetter} <span className="text-slate-400">· {track.bpm} BPM</span>
              </p>
              <p className="text-sm font-semibold text-white truncate">
                {customFileNames[deckLetter] ?? `${track.title} — ${track.artist}`}
              </p>
            </div>
          </div>

          <PopToolButton
            neon={neon}
            onClick={() => onChangeRecipe({ ...recipe, masterBpm: track.bpm })}
            icon={<Zap className="w-3.5 h-3.5" />}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.07] text-slate-200 hover:bg-white/15 border border-white/10 whitespace-nowrap cursor-pointer flex items-center gap-1.5"
          >
            <span>Sync BPM</span>
          </PopToolButton>
        </div>

        {/* Global Song & Artist Search (replaces dropdown selector) */}
        <div className="space-y-3">
          <form
            onSubmit={(e) => handleQuickDeckSearch(deckLetter, e)}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1 flex items-center min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                aria-label={`Search any song or artist globally for Deck ${deckLetter}`}
                value={deckSearch[deckLetter]}
                onChange={(e) =>
                  setDeckSearch((prev) => ({ ...prev, [deckLetter]: e.target.value }))
                }
                placeholder={`Search any song globally for Deck ${deckLetter}...`}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#16070C] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/75"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PopToolButton
                type="submit"
                neon={neon}
                disabled={deckSearching[deckLetter]}
                icon={<Search className="w-3.5 h-3.5" />}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                  neon === 'cyan'
                    ? 'neon-white-btn'
                    : 'neon-white-btn'
                }`}
              >
                <span>{deckSearching[deckLetter] ? 'Searching...' : 'Search'}</span>
              </PopToolButton>

              <label className="tool-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/15 text-xs font-medium text-slate-200 hover:bg-white/12 cursor-pointer whitespace-nowrap">
                <span className="tool-icon">
                  <Upload className="w-3.5 h-3.5" />
                </span>
                <span>Upload</span>
                <input
                  type="file"
                  accept="audio/*"
                  aria-label={`Upload local audio file to Deck ${deckLetter}`}
                  onChange={(e) => handleFileUpload(deckLetter, e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
            </div>
          </form>

          {deckSearchError[deckLetter] && (
            <p role="alert" className="text-xs text-rose-400">
              {deckSearchError[deckLetter]}
            </p>
          )}

          {searchResult && (searchResult.matchedTrack || searchResult.artistTopSong) && (
            <div
              data-testid={`deck-${deckLetter}-search-results`}
              className={`rounded-xl border ${
                neon === 'cyan' ? 'border-white/35' : 'border-white/35'
              } bg-[#080205]/95 p-3.5 space-y-3`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                  Global match for &ldquo;{searchResult.query}&rdquo;
                </p>
                <button
                  type="button"
                  aria-label={`Clear Deck ${deckLetter} search results`}
                  onClick={() =>
                    setDeckSearchResults((prev) => ({ ...prev, [deckLetter]: null }))
                  }
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Entered / Matched Song */}
              {searchResult.matchedTrack && (
                <div className="rounded-lg bg-white/[0.04] border border-white/10 p-2.5 flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-gradient-to-br from-rose-500/20 via-white/10 to-rose-400/20 flex items-center justify-center">
                    <Disc3 className="w-4 h-4 text-white" aria-hidden="true" />
                    <img
                      src={searchResult.matchedTrack.coverUrl}
                      alt={searchResult.matchedTrack.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-medium text-white uppercase tracking-wide">
                      Song You Searched
                    </p>
                    <p className="text-xs font-semibold text-white truncate">
                      {searchResult.matchedTrack.title}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {searchResult.matchedTrack.artist} ·{' '}
                      <span className="font-mono-tabular">
                        {formatTime(searchResult.matchedTrack.durationSec)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTrackForDeck(deckLetter, searchResult.matchedTrack!)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      neon === 'cyan'
                        ? 'bg-white/12 text-white border border-white/35 hover:bg-white/12'
                        : 'bg-white/12 text-white border border-white/35 hover:bg-white/12'
                    }`}
                  >
                    Load
                  </button>
                </div>
              )}

              {/* Artist Name & #1 Top Song Spotlight */}
              {searchResult.artistTopSong && searchResult.artistName && (
                <div className="rounded-lg bg-white/[0.10] border border-white/35 p-2.5 flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-gradient-to-br from-rose-500/20 via-white/10 to-rose-400/20 flex items-center justify-center">
                    <Disc3 className="w-4 h-4 text-white" aria-hidden="true" />
                    <img
                      src={searchResult.artistTopSong.coverUrl}
                      alt={searchResult.artistTopSong.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-medium text-white uppercase tracking-wide flex items-center gap-1 min-w-0">
                      <Trophy className="w-3 h-3 shrink-0" />
                      <span className="truncate">Top Song · {searchResult.artistName}</span>
                    </p>
                    <p className="text-xs font-semibold text-white truncate">
                      {searchResult.artistTopSong.title}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {formatCompactCount(searchResult.artistTopSong.playCount)} plays ·{' '}
                      <span className="font-mono-tabular">
                        {formatTime(searchResult.artistTopSong.durationSec)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectTrackForDeck(deckLetter, searchResult.artistTopSong!)
                    }
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold neon-white-btn whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Load Top
                  </button>
                </div>
              )}

              {/* Additional Matches & Artist Hits */}
              {searchResult.results.length > 1 && (
                <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">
                    More matches
                  </p>
                  {searchResult.results
                    .filter(
                      (item) =>
                        item.id !== searchResult.matchedTrack?.id &&
                        item.id !== searchResult.artistTopSong?.id,
                    )
                    .slice(0, 6)
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTrackForDeck(deckLetter, item)}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.06] text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-slate-200 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {item.artist} · {formatTime(item.durationSec)}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono-tabular text-white shrink-0">
                          Load
                        </span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Stem Isolation Switches */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">Stem Isolation</p>
            {(track.audioUrl || customFileNames[deckLetter]) && (
              <span className="text-[11px] text-slate-500">
                Studio Originals only · use EQ/Filter below
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {stemConfig.map((s) => {
              const active = deck.stems[s.key];
              return (
                <PopToolButton
                  key={s.key}
                  neon={neon}
                  onClick={() => toggleStem(deckKey, s.key)}
                  aria-pressed={active}
                  aria-label={`Deck ${deckLetter} ${s.label} stem`}
                  icon={s.icon}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                    active
                      ? neon === 'cyan'
                        ? 'bg-white/15 border-white text-white'
                        : 'bg-white/15 border-white text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <span>{s.label}</span>
                </PopToolButton>
              );
            })}
          </div>
        </div>

        {/* Gain, Filter & 3-Band EQ */}
        <div className="grid grid-cols-2 gap-x-5 gap-y-3 pt-1">
          <label className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Volume</span>
              <span className="font-mono-tabular">{Math.round(deck.gain * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={`Deck ${deckLetter} volume`}
              min={0}
              max={1}
              step={0.01}
              value={deck.gain}
              onChange={(e) => updateDeck(deckKey, { gain: Number(e.target.value) })}
              className={`${sliderClass} w-full`}
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Filter Sweep</span>
              <span className="font-mono-tabular">{Math.round(deck.filterCutoff * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label={`Deck ${deckLetter} filter cutoff`}
              min={0.05}
              max={1}
              step={0.01}
              value={deck.filterCutoff}
              onChange={(e) => updateDeck(deckKey, { filterCutoff: Number(e.target.value) })}
              className={`${sliderClass} w-full`}
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Low EQ</span>
              <span className="font-mono-tabular">{deck.eqLow > 0 ? `+${deck.eqLow}` : deck.eqLow} dB</span>
            </div>
            <input
              type="range"
              aria-label={`Deck ${deckLetter} low EQ`}
              min={-12}
              max={12}
              step={1}
              value={deck.eqLow}
              onChange={(e) => updateDeck(deckKey, { eqLow: Number(e.target.value) })}
              className={`${sliderClass} w-full`}
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Mid EQ</span>
              <span className="font-mono-tabular">{deck.eqMid > 0 ? `+${deck.eqMid}` : deck.eqMid} dB</span>
            </div>
            <input
              type="range"
              aria-label={`Deck ${deckLetter} mid EQ`}
              min={-12}
              max={12}
              step={1}
              value={deck.eqMid}
              onChange={(e) => updateDeck(deckKey, { eqMid: Number(e.target.value) })}
              className={`${sliderClass} w-full`}
            />
          </label>

          <label className="space-y-1 col-span-2">
            <div className="flex justify-between text-xs text-slate-300">
              <span>High EQ</span>
              <span className="font-mono-tabular">{deck.eqHigh > 0 ? `+${deck.eqHigh}` : deck.eqHigh} dB</span>
            </div>
            <input
              type="range"
              aria-label={`Deck ${deckLetter} high EQ`}
              min={-12}
              max={12}
              step={1}
              value={deck.eqHigh}
              onChange={(e) => updateDeck(deckKey, { eqHigh: Number(e.target.value) })}
              className={`${sliderClass} w-full`}
            />
          </label>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Studio Header & Presets */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white tracking-tight">Mix Studio</h1>
          <p className="text-sm text-slate-400 mt-1">
            Blend stems, crossfade live in your browser, and save your mashup to MY JAMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PopToolButton
            neon="cyan"
            onClick={() => applyMashupPreset('drums-a-melody-b')}
            icon={<Sparkles className="w-3.5 h-3.5" />}
            className="px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/12 text-slate-200 hover:bg-white/12 cursor-pointer flex items-center gap-1.5"
          >
            <span>Beat A + Melody B</span>
          </PopToolButton>
          <PopToolButton
            neon="magenta"
            onClick={() => applyMashupPreset('drop-swap')}
            icon={<Sparkles className="w-3.5 h-3.5" />}
            className="px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/12 text-slate-200 hover:bg-white/12 cursor-pointer flex items-center gap-1.5"
          >
            <span>Drop Swap</span>
          </PopToolButton>
          <PopToolButton
            neon="lime"
            onClick={() => applyMashupPreset('blend-all')}
            icon={<Sparkles className="w-3.5 h-3.5" />}
            className="px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/12 text-slate-200 hover:bg-white/12 cursor-pointer flex items-center gap-1.5"
          >
            <span>Full Blend</span>
          </PopToolButton>
        </div>
      </div>

      {/* Dual Decks */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {renderDeck('A', 'deckA', trackA, 'cyan')}
        {renderDeck('B', 'deckB', trackB, 'magenta')}
      </div>

      {/* Center Master Console & Save to MY JAMS */}
      <section
        aria-label="Master Mashup Console"
        className="rounded-2xl border border-white/12 bg-[#0C0407]/95 p-6 space-y-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-center">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <PopToolButton
                neon="lime"
                onClick={onTogglePreview}
                icon={
                  isPreviewPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )
                }
                className="neon-white-btn inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                <span>{isPreviewPlaying ? 'Pause Mashup Preview' : 'Preview Live Mashup'}</span>
              </PopToolButton>

              <div className="text-right">
                <p className="text-xs text-slate-400">Master Tempo</p>
                <p className="text-lg font-mono-tabular font-semibold text-white">
                  {recipe.masterBpm} BPM
                </p>
              </div>
            </div>

            <canvas
              ref={canvasRef}
              width={640}
              height={76}
              data-testid="mixer-visualizer"
              aria-label="Live mashup audio spectrum"
              className="w-full h-20 rounded-xl bg-[#070811] border border-white/10"
            />
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-300">
                <span className="text-white">Deck A ({Math.round(xfade.gainA * 100)}%)</span>
                <span className="text-slate-400">Crossfader</span>
                <span className="text-white">Deck B ({Math.round(xfade.gainB * 100)}%)</span>
              </div>
              <input
                type="range"
                aria-label="Master crossfader"
                min={-1}
                max={1}
                step={0.01}
                value={recipe.crossfader}
                onChange={(e) =>
                  onChangeRecipe({ ...recipe, crossfader: Number(e.target.value) })
                }
                className="neon-slider w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-4">
              <label className="space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Master BPM</span>
                  <span className="font-mono-tabular">{recipe.masterBpm}</span>
                </div>
                <input
                  type="range"
                  aria-label="Master BPM"
                  min={80}
                  max={150}
                  step={1}
                  value={recipe.masterBpm}
                  onChange={(e) =>
                    onChangeRecipe({ ...recipe, masterBpm: Number(e.target.value) })
                  }
                  className="neon-slider w-full"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Echo FX</span>
                  <span className="font-mono-tabular">{Math.round(recipe.echoMix * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Master echo effect"
                  min={0}
                  max={0.7}
                  step={0.02}
                  value={recipe.echoMix}
                  onChange={(e) =>
                    onChangeRecipe({ ...recipe, echoMix: Number(e.target.value) })
                  }
                  className="neon-slider magenta w-full"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Save to MY JAMS Form */}
        <form
          onSubmit={handleSaveSubmit}
          className="pt-5 border-t border-white/10 flex flex-col md:flex-row items-stretch md:items-center gap-3"
        >
          <div className="flex-1">
            <label htmlFor="jam-title-input" className="sr-only">
              Mashup Title
            </label>
            <input
              id="jam-title-input"
              type="text"
              value={jamTitle}
              onChange={(e) => {
                setJamTitle(e.target.value);
                if (saveError) setSaveError(null);
              }}
              placeholder="Name your mashup (e.g. Midnight Neon Flip)..."
              className="w-full px-4 py-2.5 rounded-xl bg-[#121424] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/75"
            />
          </div>

          <PopToolButton
            type="submit"
            neon="magenta"
            disabled={isSaving}
            icon={<Save className="w-4 h-4" />}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold neon-white-btn disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <span>{isSaving ? 'Saving...' : 'Save to MY JAMS'}</span>
          </PopToolButton>
        </form>

        {saveError && (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {saveError}
          </p>
        )}

        {savedNotice && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-white/12 border border-white/35 text-xs text-white">
            <span>{savedNotice}</span>
            <PopToolButton
              neon="magenta"
              onClick={onGoToMyJams}
              icon={<Disc3 className="w-3.5 h-3.5" />}
              className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-white cursor-pointer"
            >
              <span>View in MY JAMS</span>
            </PopToolButton>
          </div>
        )}
      </section>
    </div>
  );
};
