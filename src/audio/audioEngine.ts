import {
  calculateCrossfadeGains,
  calculatePlaybackRate,
  clamp,
  type DeckSettings,
  type MashupRecipe,
  type Track,
} from './mixLogic';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface DeckAudioNodes {
  input: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filter: BiquadFilterNode;
  deckGain: GainNode;
  crossfadeGain: GainNode;
  echoSend: GainNode;
  customBufferSource: AudioBufferSourceNode | null;
  mediaElement: HTMLAudioElement | null;
  mediaSource: MediaElementAudioSourceNode | null;
  activeStreamUrl: string | null;
  pendingSeekSec: number | null;
}

export class VibinAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private deckANodes: DeckAudioNodes | null = null;
  private deckBNodes: DeckAudioNodes | null = null;

  private customBuffers: { A: AudioBuffer | null; B: AudioBuffer | null } = { A: null, B: null };
  private stepTimer: number | null = null;
  private currentStep = 0;

  private isPlaying = false;
  private masterVolume = 0.85;
  private currentTrackA: Track | null = null;
  private currentTrackB: Track | null = null;
  private recipe: MashupRecipe | null = null;
  private mode: 'single' | 'mixer' = 'single';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.8;

      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.36;
      this.echoFeedback = this.ctx.createGain();
      this.echoFeedback.gain.value = 0.35;
      this.echoWet = this.ctx.createGain();
      this.echoWet.gain.value = 0.15;

      this.echoDelay.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);
      this.echoDelay.connect(this.echoWet);
      this.echoWet.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.deckANodes = this.createDeckNodes();
      this.deckBNodes = this.createDeckNodes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createDeckNodes(): DeckAudioNodes {
    const ctx = this.ctx!;
    const input = ctx.createGain();
    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 240;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1100;
    eqMid.Q.value = 0.9;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 3600;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 18000;
    filter.Q.value = 1.6;

    const deckGain = ctx.createGain();
    const crossfadeGain = ctx.createGain();
    const echoSend = ctx.createGain();
    echoSend.gain.value = 0.25;

    input.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(filter);
    filter.connect(deckGain);
    deckGain.connect(crossfadeGain);
    crossfadeGain.connect(this.masterGain!);
    crossfadeGain.connect(echoSend);
    echoSend.connect(this.echoDelay!);

    return {
      input,
      eqLow,
      eqMid,
      eqHigh,
      filter,
      deckGain,
      crossfadeGain,
      echoSend,
      customBufferSource: null,
      mediaElement: null,
      mediaSource: null,
      activeStreamUrl: null,
      pendingSeekSec: null,
    };
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = clamp(vol, 0, 1);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  public async loadCustomAudioFile(deck: 'A' | 'B', file: File): Promise<number | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.customBuffers[deck] = decoded;
    if (this.isPlaying) {
      this.restartCustomBuffers();
    }
    return Math.round(decoded.duration);
  }

  public clearCustomAudioFile(deck: 'A' | 'B'): void {
    this.customBuffers[deck] = null;
    this.stopDeckBuffer(deck);
  }

  public hasCustomAudioFile(deck: 'A' | 'B'): boolean {
    return this.customBuffers[deck] !== null;
  }

  public seek(positionSec: number): void {
    const safeSec = Math.max(0, positionSec);
    if (this.deckANodes?.mediaElement && this.currentTrackA?.audioUrl) {
      const el = this.deckANodes.mediaElement;
      const fallbackDur = this.currentTrackA.durationSec || 180;
      const target = safeSec % Math.max(1, el.duration || fallbackDur);
      if (el.readyState >= 1) {
        try {
          el.currentTime = target;
          this.deckANodes.pendingSeekSec = null;
        } catch {
          this.deckANodes.pendingSeekSec = target;
        }
      } else {
        this.deckANodes.pendingSeekSec = target;
      }
    }
    if (this.deckBNodes?.mediaElement && this.currentTrackB?.audioUrl) {
      const el = this.deckBNodes.mediaElement;
      const fallbackDur = this.currentTrackB.durationSec || 180;
      const target = safeSec % Math.max(1, el.duration || fallbackDur);
      if (el.readyState >= 1) {
        try {
          el.currentTime = target;
          this.deckBNodes.pendingSeekSec = null;
        } catch {
          this.deckBNodes.pendingSeekSec = target;
        }
      } else {
        this.deckBNodes.pendingSeekSec = target;
      }
    }
  }

  public getStreamPositionSec(): number | null {
    if (
      this.mode === 'single' &&
      this.currentTrackA?.audioUrl &&
      this.deckANodes?.mediaElement &&
      this.deckANodes.mediaElement.readyState >= 1 &&
      Number.isFinite(this.deckANodes.mediaElement.currentTime)
    ) {
      return this.deckANodes.mediaElement.currentTime;
    }
    return null;
  }

  public configureSingleTrack(track: Track): void {
    this.mode = 'single';
    this.currentTrackA = track;
    this.currentTrackB = null;
    if (track.isJam && track.mashupRecipe) {
      this.recipe = track.mashupRecipe;
    } else {
      this.recipe = {
        deckA: {
          trackId: track.id,
          gain: 0.95,
          eqLow: 0,
          eqMid: 0,
          eqHigh: 0,
          filterCutoff: 1,
          stems: { drums: true, bass: true, melody: true },
        },
        deckB: {
          trackId: track.id,
          gain: 0,
          eqLow: 0,
          eqMid: 0,
          eqHigh: 0,
          filterCutoff: 1,
          stems: { drums: false, bass: false, melody: false },
        },
        crossfader: -1,
        masterBpm: track.bpm,
        echoMix: 0.14,
      };
    }
    this.syncStreamElements();
    this.applyRecipeNodes();
  }

  public configureMixer(trackA: Track | null, trackB: Track | null, recipe: MashupRecipe): void {
    this.mode = 'mixer';
    this.currentTrackA = trackA;
    this.currentTrackB = trackB;
    this.recipe = recipe;
    this.syncStreamElements();
    this.applyRecipeNodes();
  }

  private syncDeckStreamElement(
    nodes: DeckAudioNodes | null,
    track: Track | null,
    hasCustom: boolean,
    active: boolean,
    masterBpm: number,
  ): void {
    if (!nodes || !this.ctx) return;
    const url = active && !hasCustom ? (track?.audioUrl ?? null) : null;

    if (!url) {
      if (nodes.mediaElement) {
        nodes.mediaElement.pause();
        nodes.activeStreamUrl = null;
      }
      return;
    }

    if (!nodes.mediaElement) {
      const audio = new Audio();
      audio.crossOrigin = 'anonymous';
      audio.loop = true;
      audio.preload = 'auto';
      audio.addEventListener('loadedmetadata', () => {
        if (nodes.pendingSeekSec !== null) {
          try {
            const maxDur = Number.isFinite(audio.duration) && audio.duration > 1 ? audio.duration : 180;
            audio.currentTime = Math.min(maxDur - 0.25, Math.max(0, nodes.pendingSeekSec));
          } catch {
            // Ignore seek failure
          }
          nodes.pendingSeekSec = null;
        }
      });
      const source = this.ctx.createMediaElementSource(audio);
      source.connect(nodes.input);
      nodes.mediaElement = audio;
      nodes.mediaSource = source;
    }

    if (nodes.activeStreamUrl !== url) {
      nodes.activeStreamUrl = url;
      nodes.pendingSeekSec = null;
      nodes.mediaElement.src = url;
      nodes.mediaElement.load();
    }

    const rate =
      this.mode === 'mixer' && track
        ? calculatePlaybackRate(track.bpm || 120, masterBpm)
        : 1;
    nodes.mediaElement.playbackRate = rate;

    if (this.isPlaying) {
      void nodes.mediaElement.play().catch(() => {});
    } else {
      nodes.mediaElement.pause();
    }
  }

  private syncStreamElements(): void {
    const masterBpm = this.recipe?.masterBpm ?? this.currentTrackA?.bpm ?? 120;
    const isDualActive = this.mode === 'mixer' || Boolean(this.currentTrackA?.isJam);
    this.syncDeckStreamElement(
      this.deckANodes,
      this.currentTrackA,
      Boolean(this.customBuffers.A),
      Boolean(this.currentTrackA?.audioUrl),
      masterBpm,
    );
    this.syncDeckStreamElement(
      this.deckBNodes,
      this.currentTrackB,
      Boolean(this.customBuffers.B),
      isDualActive && Boolean(this.currentTrackB?.audioUrl),
      masterBpm,
    );
  }

  public applyRecipeNodes(): void {
    if (!this.ctx || !this.recipe || !this.deckANodes || !this.deckBNodes || !this.echoWet) {
      return;
    }
    const now = this.ctx.currentTime;
    const { gainA, gainB } = calculateCrossfadeGains(this.recipe.crossfader);

    this.applyDeckSettings(this.deckANodes, this.recipe.deckA, gainA, now);
    this.applyDeckSettings(this.deckBNodes, this.recipe.deckB, gainB, now);
    this.echoWet.gain.setTargetAtTime(clamp(this.recipe.echoMix, 0, 0.8), now, 0.04);
  }

  private applyDeckSettings(
    nodes: DeckAudioNodes,
    settings: DeckSettings,
    xfadeGain: number,
    now: number,
  ): void {
    nodes.deckGain.gain.setTargetAtTime(clamp(settings.gain, 0, 1.2), now, 0.03);
    nodes.crossfadeGain.gain.setTargetAtTime(xfadeGain, now, 0.03);
    nodes.eqLow.gain.setTargetAtTime(clamp(settings.eqLow, -12, 12), now, 0.04);
    nodes.eqMid.gain.setTargetAtTime(clamp(settings.eqMid, -12, 12), now, 0.04);
    nodes.eqHigh.gain.setTargetAtTime(clamp(settings.eqHigh, -12, 12), now, 0.04);

    const freq = 220 * Math.pow(18000 / 220, clamp(settings.filterCutoff, 0.02, 1));
    nodes.filter.frequency.setTargetAtTime(freq, now, 0.04);
  }

  public play(): void {
    this.ensureContext();
    if (this.isPlaying) {
      this.syncStreamElements();
      return;
    }
    this.isPlaying = true;
    this.applyRecipeNodes();
    this.syncStreamElements();
    this.restartCustomBuffers();
    this.scheduleLoop();
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
    this.deckANodes?.mediaElement?.pause();
    this.deckBNodes?.mediaElement?.pause();
    this.stopDeckBuffer('A');
    this.stopDeckBuffer('B');
  }

  public setPlaying(playing: boolean): void {
    if (playing) {
      this.play();
    } else {
      this.pause();
    }
  }

  private stopDeckBuffer(deck: 'A' | 'B'): void {
    const nodes = deck === 'A' ? this.deckANodes : this.deckBNodes;
    if (nodes?.customBufferSource) {
      try {
        nodes.customBufferSource.stop();
        nodes.customBufferSource.disconnect();
      } catch {
        // Ignore
      }
      nodes.customBufferSource = null;
    }
  }

  private restartCustomBuffers(): void {
    if (!this.ctx || !this.isPlaying) return;
    if (this.customBuffers.A && this.deckANodes) {
      this.stopDeckBuffer('A');
      const src = this.ctx.createBufferSource();
      src.buffer = this.customBuffers.A;
      src.loop = true;
      src.connect(this.deckANodes.input);
      src.start();
      this.deckANodes.customBufferSource = src;
    }
    if (
      this.customBuffers.B &&
      this.deckBNodes &&
      (this.mode === 'mixer' || this.currentTrackA?.isJam)
    ) {
      this.stopDeckBuffer('B');
      const src = this.ctx.createBufferSource();
      src.buffer = this.customBuffers.B;
      src.loop = true;
      src.connect(this.deckBNodes.input);
      src.start();
      this.deckBNodes.customBufferSource = src;
    }
  }

  private scheduleLoop(): void {
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
    }
    const tick = () => {
      if (!this.isPlaying) return;
      this.triggerStep(this.currentStep);
      this.currentStep = (this.currentStep + 1) % 16;
      const bpm = this.recipe?.masterBpm ?? this.currentTrackA?.bpm ?? 124;
      const stepMs = (60 / clamp(bpm, 60, 180) / 4) * 1000;
      this.stepTimer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  private triggerStep(step: number): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.recipe) return;
    const now = this.ctx.currentTime;

    // Only synthesize Deck A if it has neither a custom file nor an audio stream URL
    if (
      this.currentTrackA &&
      this.deckANodes &&
      !this.customBuffers.A &&
      !this.currentTrackA.audioUrl
    ) {
      this.triggerDeckSynth(this.currentTrackA, this.recipe.deckA, this.deckANodes.input, step, now);
    }

    if (
      this.currentTrackB &&
      this.deckBNodes &&
      !this.customBuffers.B &&
      !this.currentTrackB.audioUrl &&
      (this.mode === 'mixer' || this.currentTrackA?.isJam)
    ) {
      this.triggerDeckSynth(this.currentTrackB, this.recipe.deckB, this.deckBNodes.input, step, now);
    }
  }

  private triggerDeckSynth(
    track: Track,
    deck: DeckSettings,
    dest: AudioNode,
    step: number,
    now: number,
  ): void {
    const { synthPreset } = track;
    const ctx = this.ctx!;

    if (deck.stems.drums) {
      const kickHits =
        synthPreset.kickStyle === 'four-on-floor'
          ? step % 4 === 0
          : synthPreset.kickStyle === 'ukg'
            ? step === 0 || step === 6 || step === 10
            : synthPreset.kickStyle === 'breakbeat'
              ? step === 0 || step === 3 || step === 10
              : step === 0 || step === 8;

      if (kickHits) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(132, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        g.gain.setValueAtTime(0.45, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.2);
      }

      if (step === 4 || step === 12) {
        this.triggerNoiseHit(dest, now, 1800, 0.16, 0.11);
      }
      if (step % 2 === 1) {
        this.triggerNoiseHit(dest, now, 7500, 0.06, 0.045);
      }
    }

    if (deck.stems.bass && step % 2 === 0) {
      const idx = (step / 2) % synthPreset.bassPattern.length;
      const semitone = synthPreset.bassPattern[idx];
      const freq = midiToFreq(synthPreset.rootMidi + semitone);
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = synthPreset.waveform === 'sine' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.18);

      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filter);
      filter.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    if (deck.stems.melody) {
      if (step === 0 || step === 8) {
        const chordIntervals = [0, synthPreset.scale[2] ?? 3, synthPreset.scale[4] ?? 7];
        for (const interval of chordIntervals) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(midiToFreq(synthPreset.rootMidi + 12 + interval), now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
          osc.connect(g);
          g.connect(dest);
          osc.start(now);
          osc.stop(now + 0.58);
        }
      }

      if (step % 2 === 0) {
        const leadIdx = (step / 2) % synthPreset.leadPattern.length;
        const noteOffset = synthPreset.leadPattern[leadIdx];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = synthPreset.waveform;
        osc.frequency.setValueAtTime(midiToFreq(synthPreset.rootMidi + 24 + noteOffset), now);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    }
  }

  private triggerNoiseHit(
    dest: AudioNode,
    now: number,
    freq: number,
    gainVal: number,
    duration: number,
  ): void {
    const ctx = this.ctx!;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = freq;

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(g);
    g.connect(dest);
    noise.start(now);
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }
}

export const audioEngine = new VibinAudioEngine();
