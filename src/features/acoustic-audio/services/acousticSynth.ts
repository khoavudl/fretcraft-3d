import { getMidi } from '@/features/music-theory';

export interface PluckEvent {
  stringIndex: number;
  fret: number;
}

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const SOUNDFONT_BASE =
  'https://gleitz.github.io/midi-js-soundfonts/MusyngKite/acoustic_guitar_steel-mp3';

const ANCHOR_SAMPLES: ReadonlyArray<{ midi: number; file: string }> = [
  { midi: 40, file: 'E2' },
  { midi: 43, file: 'G2' },
  { midi: 46, file: 'Bb2' },
  { midi: 49, file: 'Db3' },
  { midi: 52, file: 'E3' },
  { midi: 55, file: 'G3' },
  { midi: 58, file: 'Bb3' },
  { midi: 61, file: 'Db4' },
  { midi: 64, file: 'E4' },
  { midi: 67, file: 'G4' },
  { midi: 70, file: 'Bb4' },
  { midi: 73, file: 'Db5' },
  { midi: 76, file: 'E5' },
  { midi: 79, file: 'G5' },
  { midi: 82, file: 'Bb5' },
];

class AcousticSynthEngine {
  private ctx: AudioContext | null = null;
  private dryBus: AudioNode | null = null;
  private sampleMap = new Map<number, AudioBuffer>();
  private samplesPreloading = false;
  private synthCache = new Map<string, AudioBuffer>();
  private activeVoices = new Map<number, ActiveVoice>();
  private scheduledTimers: ReturnType<typeof setTimeout>[] = [];
  private roundRobinCounter = 0;
  private squeakBuffer: AudioBuffer | null = null;
  private externalSqueakBuffers = new WeakMap<AudioContext, AudioBuffer>();

  private ensureContext(preloadSamples: boolean = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.setupAudioChain(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (preloadSamples && !this.samplesPreloading) {
      this.samplesPreloading = true;
      void this.preloadAnchorSamples(this.ctx);
    }
    return this.ctx;
  }

  private createRoomImpulse(ctx: AudioContext): AudioBuffer {
    const sr = ctx.sampleRate;
    const duration = 2.0;
    const len = Math.floor(sr * duration);
    const ir = ctx.createBuffer(2, len, sr);

    const earlyTaps = [0.006, 0.011, 0.017, 0.023, 0.031];
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 2.8) * (1 - Math.exp(-t * 140));
        const noise = Math.random() * 2 - 1;
        // Progressive high-frequency absorption in warm wooden room
        const alpha = Math.max(0.08, 0.35 - t * 0.14);
        lp = lp + alpha * (noise - lp);
        data[i] = lp * env * 0.42;
      }
      for (let k = 0; k < earlyTaps.length; k++) {
        const idx = Math.floor((earlyTaps[k] + ch * 0.0018) * sr);
        if (idx < len) {
          data[idx] += (k % 2 === 0 ? 1 : -1) * (0.32 - k * 0.045);
        }
      }
    }
    return ir;
  }

  private setupAudioChain(ctx: AudioContext): void {
    const inputSum = ctx.createGain();
    inputSum.gain.value = 1.0;

    // Dreadnought acoustic body resonance EQ
    const bodyLow = ctx.createBiquadFilter();
    bodyLow.type = 'peaking';
    bodyLow.frequency.value = 108;
    bodyLow.Q.value = 1.7;
    bodyLow.gain.value = 3.6;

    const bodyMid = ctx.createBiquadFilter();
    bodyMid.type = 'peaking';
    bodyMid.frequency.value = 235;
    bodyMid.Q.value = 2.0;
    bodyMid.gain.value = 2.0;

    const airShelf = ctx.createBiquadFilter();
    airShelf.type = 'highshelf';
    airShelf.frequency.value = 3600;
    airShelf.gain.value = 1.8;

    const warmthCap = ctx.createBiquadFilter();
    warmthCap.type = 'lowpass';
    warmthCap.frequency.value = 9500;

    // Parallel stereo studio reverb
    const convolver = ctx.createConvolver();
    convolver.buffer = this.createRoomImpulse(ctx);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.86;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.28;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -13;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.0;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.18;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;

    inputSum.connect(bodyLow);
    bodyLow.connect(bodyMid);
    bodyMid.connect(airShelf);
    airShelf.connect(warmthCap);

    warmthCap.connect(dryGain);
    warmthCap.connect(convolver);
    convolver.connect(wetGain);

    dryGain.connect(compressor);
    wetGain.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.dryBus = inputSum;
  }

  private async preloadAnchorSamples(ctx: AudioContext): Promise<void> {
    await Promise.allSettled(
      ANCHOR_SAMPLES.map(async ({ midi, file }) => {
        try {
          const res = await fetch(`${SOUNDFONT_BASE}/${file}.mp3`);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.sampleMap.set(midi, decoded);
        } catch {
          // Offline or blocked: dual-mode Karplus-Strong fallback handles playback
        }
      }),
    );
  }

  private findAnchorRoundRobin(
    midi: number,
  ): { anchorMidi: number; buffer: AudioBuffer } | null {
    const candidates: Array<{ anchorMidi: number; dist: number; buffer: AudioBuffer }> = [];
    for (const [anchorMidi, buffer] of this.sampleMap.entries()) {
      const dist = Math.abs(midi - anchorMidi);
      if (dist <= 3) {
        candidates.push({ anchorMidi, dist, buffer });
      }
    }
    if (candidates.length === 0) {
      // Fallback to wider <= 4 semitones if needed
      let bestMidi = -1;
      let bestDist = Infinity;
      for (const anchorMidi of this.sampleMap.keys()) {
        const dist = Math.abs(midi - anchorMidi);
        if (dist < bestDist) {
          bestDist = dist;
          bestMidi = anchorMidi;
        }
      }
      if (bestMidi === -1 || bestDist > 4) return null;
      const buf = this.sampleMap.get(bestMidi);
      return buf ? { anchorMidi: bestMidi, buffer: buf } : null;
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const pickIdx =
      candidates.length > 1 && this.roundRobinCounter % 2 === 1 ? 1 : 0;
    const chosen = candidates[pickIdx];
    return { anchorMidi: chosen.anchorMidi, buffer: chosen.buffer };
  }

  /**
   * Upgraded Dual-Mode Karplus-Strong fallback with pitch-compensated loop damping,
   * dual detuned delay lines (+0.6Hz acoustic beating), and smooth raised-cosine pluck.
   */
  private getOrCreateSynthBuffer(
    ctx: AudioContext,
    midi: number,
    stringIndex: number,
  ): AudioBuffer {
    const key = `${midi}:${stringIndex}`;
    const cached = this.synthCache.get(key);
    if (cached) return cached;

    const sr = ctx.sampleRate;
    const isBass = stringIndex <= 3;
    const duration = isBass ? 4.4 : 3.6;
    const totalSamples = Math.floor(sr * duration);
    const buffer = ctx.createBuffer(1, totalSamples, sr);
    const out = buffer.getChannelData(0);

    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const buildLine = (targetFreq: number, pickPos: number, brightBase: number) => {
      const exactPeriod = sr / targetFreq;
      const delayLen = Math.max(8, Math.floor(exactPeriod));
      const frac = exactPeriod - delayLen;
      const ring = new Float32Array(delayLen + 2);
      const raw = new Float32Array(delayLen + 2);

      // Smooth raised-cosine window over noise for organic pick excitation
      for (let i = 0; i < raw.length; i++) {
        const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (raw.length - 1)));
        raw[i] = (Math.random() * 2 - 1) * (0.45 + 0.55 * win);
      }
      const pickOffset = Math.max(2, Math.round(delayLen * pickPos));
      let lp = 0;
      const initAlpha = isBass ? 0.28 : 0.42;
      for (let i = 0; i < ring.length; i++) {
        const comb = i >= pickOffset ? raw[i] - 0.78 * raw[i - pickOffset] : raw[i];
        lp = lp + initAlpha * (comb - lp);
        ring[i] = lp * 0.95;
      }

      const pitchNorm = Math.min(1, Math.max(0, (midi - 40) / 44));
      const brightness = Math.min(0.93, brightBase + pitchNorm * 0.14);
      const decayPerPeriod = Math.pow(0.0012, 1 / (targetFreq * duration * 0.9));
      const feedback = Math.min(0.9992, Math.max(0.982, decayPerPeriod));

      const lineOut = new Float32Array(totalSamples);
      let ptr = 0;
      let prev = ring[delayLen - 1];
      for (let i = 0; i < totalSamples; i++) {
        const nxtPtr = (ptr + 1) % delayLen;
        const cur = ring[ptr];
        const nxt = ring[nxtPtr];
        const interp = cur + frac * (nxt - cur);
        const filtered = feedback * (brightness * interp + (1 - brightness) * prev);
        prev = filtered;
        lineOut[i] = interp;
        ring[ptr] = filtered;
        ptr = nxtPtr;
      }
      return lineOut;
    };

    const lineA = buildLine(freq, 0.16, isBass ? 0.72 : 0.8);
    const lineB = buildLine(freq + 0.55, 0.21, isBass ? 0.68 : 0.76);
    const tailLen = Math.floor(sr * 0.18);
    const tailStart = totalSamples - tailLen;

    for (let i = 0; i < totalSamples; i++) {
      const attackEnv = i < sr * 0.004 ? i / (sr * 0.004) : 1;
      const tailEnv = i > tailStart ? Math.max(0, (totalSamples - i) / tailLen) : 1;
      out[i] = (0.58 * lineA[i] + 0.42 * lineB[i]) * attackEnv * tailEnv;
    }

    if (this.synthCache.size > 96) {
      const firstKey = this.synthCache.keys().next().value;
      if (firstKey) this.synthCache.delete(firstKey);
    }
    this.synthCache.set(key, buffer);
    return buffer;
  }

  public pluck(
    stringIndex: number,
    fret: number,
    velocity: number = 0.85,
    voiceChannel: number = stringIndex,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const existing = this.activeVoices.get(voiceChannel);
    if (existing) {
      try {
        existing.gain.gain.cancelScheduledValues(now);
        existing.gain.gain.setValueAtTime(Math.max(0.0001, existing.gain.gain.value), now);
        existing.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        existing.source.stop(now + 0.05);
      } catch {
        // Ignore already-stopped source
      }
    }

    const midi = getMidi(stringIndex, fret);
    const source = ctx.createBufferSource();
    this.roundRobinCounter = (this.roundRobinCounter + 1) % 10000;
    const matched = this.findAnchorRoundRobin(midi);
    const microDetuneCents = (Math.random() - 0.5) * 5; // +-2.5 cents organic pitch variance

    if (matched) {
      source.buffer = matched.buffer;
      source.playbackRate.value = Math.pow(
        2,
        (midi - matched.anchorMidi) / 12 + microDetuneCents / 1200,
      );
    } else {
      source.buffer = this.getOrCreateSynthBuffer(ctx, midi, stringIndex);
      source.playbackRate.value = Math.pow(2, microDetuneCents / 1200);
    }

    // Per-pluck pick-position timbre variation (4800..7600 Hz lowpass)
    const pickFilter = ctx.createBiquadFilter();
    pickFilter.type = 'lowpass';
    pickFilter.frequency.value = 4800 + Math.random() * 2800;

    const gain = ctx.createGain();
    const baseScale = matched ? 0.92 : 0.56;
    const velocityHumanized = velocity * (0.89 + Math.random() * 0.22); // +-11%
    const vol = Math.min(1.05, Math.max(0.22, velocityHumanized)) * baseScale;
    const attackSec = 0.0025 + Math.random() * 0.0035; // 2.5..6 ms
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + attackSec);

    // Subtle stereo spread across strings (-0.18 Low E6 -> +0.18 High e1)
    const panner = ctx.createStereoPanner();
    panner.pan.value = -0.18 + (stringIndex / 5) * 0.36;

    source.connect(pickFilter);
    pickFilter.connect(gain);
    gain.connect(panner);
    panner.connect(this.dryBus);
    source.start(now);

    this.activeVoices.set(voiceChannel, { source, gain });
    source.onended = () => {
      if (this.activeVoices.get(voiceChannel)?.source === source) {
        this.activeVoices.delete(voiceChannel);
      }
    };
  }

  private createSqueakBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((Math.PI * i) / len);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    return buf;
  }

  public playFretSqueak(intensity: number = 0.45, externalCtx?: AudioContext | null): void {
    const useExternal = Boolean(externalCtx && externalCtx.state !== 'closed');
    const ctx = useExternal ? externalCtx! : this.ensureContext(false);
    if (!ctx) return;

    const destination: AudioNode | null = useExternal ? ctx.destination : this.dryBus;
    if (!destination) return;

    let buffer: AudioBuffer;
    if (useExternal) {
      let cached = this.externalSqueakBuffers.get(ctx);
      if (!cached) {
        cached = this.createSqueakBuffer(ctx);
        this.externalSqueakBuffers.set(ctx, cached);
      }
      buffer = cached;
    } else {
      if (!this.squeakBuffer) {
        this.squeakBuffer = this.createSqueakBuffer(ctx);
      }
      buffer = this.squeakBuffer;
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 5.5;
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.linearRampToValueAtTime(3400, now + 0.06);

    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.01, Math.min(0.12, 0.045 * intensity)), now);

    src.connect(bp);
    bp.connect(g);
    g.connect(destination);
    src.start(now);
  }

  public clearScheduled(): void {
    for (const id of this.scheduledTimers) {
      globalThis.clearTimeout(id);
    }
    this.scheduledTimers = [];
  }

  public playMetronomeClick(accent: boolean, volume: number = 0.28): void {
    const ctx = this.ensureContext(false);
    if (!ctx || !this.dryBus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1000 : 760, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.02, Math.min(0.6, volume)), now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    osc.connect(gain);
    gain.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public strum(
    notes: PluckEvent[],
    options?: {
      direction?: 'down' | 'up';
      spreadMs?: number;
      velocityScale?: number;
      clearExisting?: boolean;
      onNotePluck?: (ev: PluckEvent) => void;
    },
  ): void {
    if (typeof window === 'undefined') return;
    if (options?.clearExisting !== false) {
      this.clearScheduled();
    }
    if (notes.length === 0) return;

    const direction = options?.direction ?? 'down';
    const spreadMs = options?.spreadMs ?? 36;
    const velocityScale = options?.velocityScale ?? 1;
    const ordered = [...notes].sort((a, b) =>
      direction === 'down'
        ? a.stringIndex - b.stringIndex
        : b.stringIndex - a.stringIndex,
    );

    ordered.forEach((ev, idx) => {
      const humanJitter = idx === 0 ? 0 : (Math.random() - 0.5) * 7;
      const delay = Math.max(0, idx * spreadMs + humanJitter);
      const velocity = (0.88 - idx * 0.035 + (Math.random() - 0.5) * 0.04) * velocityScale;
      const timer = globalThis.setTimeout(() => {
        this.pluck(ev.stringIndex, ev.fret, velocity);
        options?.onNotePluck?.(ev);
      }, delay);
      this.scheduledTimers.push(timer);
    });
  }

  public arpeggio(
    notes: PluckEvent[],
    options?: {
      stepMs?: number;
      velocityScale?: number;
      clearExisting?: boolean;
      onNotePluck?: (ev: PluckEvent) => void;
    },
  ): void {
    this.strum(notes, {
      direction: 'down',
      spreadMs: options?.stepMs ?? 215,
      velocityScale: options?.velocityScale,
      clearExisting: options?.clearExisting,
      onNotePluck: options?.onNotePluck,
    });
  }
}

export const acousticSynth = new AcousticSynthEngine();
