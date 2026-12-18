import type { PitchClass } from '@/shared';

export interface YinOptions {
  rmsThreshold?: number;
  threshold?: number;
  minFreq?: number;
  maxFreq?: number;
}

export interface YinPitchResult {
  freq: number;
  midi: number;
  roundedMidi: number;
  pitchClass: PitchClass;
  cents: number;
  clarity: number;
  rms: number;
}

export interface MicPitchStartOptions {
  onPitch?: (result: YinPitchResult | null) => void;
  onStableNote?: (result: YinPitchResult) => void;
  onError?: (message: string) => void;
  stabilityMs?: number;
  cooldownMs?: number;
  rmsThreshold?: number;
}

export function computeRms(buffer: Float32Array): number {
  if (buffer.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    const v = buffer[i];
    sum += v * v;
  }
  return Math.sqrt(sum / buffer.length);
}

export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToPitchClass(midi: number): PitchClass {
  return (((midi % 12) + 12) % 12) as PitchClass;
}

/**
 * Monophonic pitch detector using the YIN algorithm with RMS noise gate
 * and parabolic interpolation around the CMNDF minimum.
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  options: YinOptions = {},
): YinPitchResult | null {
  const rmsThreshold = options.rmsThreshold ?? 0.015;
  const threshold = options.threshold ?? 0.14;
  const minFreq = options.minFreq ?? 72;
  const maxFreq = options.maxFreq ?? 1150;

  const rms = computeRms(buffer);
  if (rms < rmsThreshold) return null;

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 2, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau) return null;

  const diff = new Float32Array(maxTau + 2);
  for (let tau = 1; tau <= maxTau + 1; tau++) {
    let sum = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  const cmndf = new Float32Array(maxTau + 2);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau + 1; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate === -1) return null;

  const s0 = cmndf[tauEstimate - 1];
  const s1 = cmndf[tauEstimate];
  const s2 = cmndf[tauEstimate + 1];
  const denom = 2 * s1 - s2 - s0;
  const shift = denom !== 0 ? (s2 - s0) / (2 * denom) : 0;
  const betterTau = tauEstimate + Math.max(-0.5, Math.min(0.5, shift));
  if (betterTau <= 0) return null;

  const freq = sampleRate / betterTau;
  if (freq < minFreq || freq > maxFreq || !Number.isFinite(freq)) return null;

  const midi = freqToMidi(freq);
  const roundedMidi = Math.round(midi);
  const cents = Math.round((midi - roundedMidi) * 100);

  return {
    freq,
    midi,
    roundedMidi,
    pitchClass: midiToPitchClass(roundedMidi),
    cents,
    clarity: Math.max(0, Math.min(1, 1 - s1)),
    rms,
  };
}

export class PitchStabilityTracker {
  private candidatePc: PitchClass | null = null;
  private candidateStartMs = 0;
  private lastEmittedMs = -Infinity;
  private lastEmittedPc: PitchClass | null = null;
  private readonly stabilityMs: number;
  private readonly cooldownMs: number;

  constructor(stabilityMs: number = 100, cooldownMs: number = 650) {
    this.stabilityMs = stabilityMs;
    this.cooldownMs = cooldownMs;
  }

  public reset(): void {
    this.candidatePc = null;
    this.candidateStartMs = 0;
    this.lastEmittedMs = -Infinity;
    this.lastEmittedPc = null;
  }

  public push(result: YinPitchResult | null, nowMs: number): YinPitchResult | null {
    if (!result) {
      this.candidatePc = null;
      this.candidateStartMs = 0;
      return null;
    }

    if (this.candidatePc !== result.pitchClass) {
      this.candidatePc = result.pitchClass;
      this.candidateStartMs = nowMs;
      return null;
    }

    const heldMs = nowMs - this.candidateStartMs;
    if (heldMs < this.stabilityMs) {
      return null;
    }

    const sinceLastEmit = nowMs - this.lastEmittedMs;
    if (this.lastEmittedPc === result.pitchClass && sinceLastEmit < this.cooldownMs) {
      this.candidateStartMs = nowMs;
      return null;
    }

    this.lastEmittedMs = nowMs;
    this.lastEmittedPc = result.pitchClass;
    this.candidateStartMs = nowMs;
    return result;
  }
}

export class MicPitchDetector {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private running = false;
  private tracker = new PitchStabilityTracker(100, 650);

  public isRunning(): boolean {
    return this.running;
  }

  public async start(options: MicPitchStartOptions): Promise<boolean> {
    this.stop();
    if (typeof window === 'undefined' || !navigator?.mediaDevices?.getUserMedia) {
      options.onError?.('Trình duyệt không hỗ trợ thu âm qua Microphone.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      this.stream = stream;
      this.ctx = ctx;
      this.analyser = analyser;
      this.source = source;
      this.buffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.tracker = new PitchStabilityTracker(
        options.stabilityMs ?? 100,
        options.cooldownMs ?? 650,
      );
      this.running = true;

      const rmsThreshold = options.rmsThreshold ?? 0.015;
      const loop = () => {
        if (!this.running || !this.analyser || !this.buffer || !this.ctx) return;
        this.analyser.getFloatTimeDomainData(this.buffer);
        const pitch = detectPitchYin(this.buffer, this.ctx.sampleRate, { rmsThreshold });
        options.onPitch?.(pitch);

        const stable = this.tracker.push(pitch, performance.now());
        if (stable) {
          options.onStableNote?.(stable);
        }
        this.rafId = window.requestAnimationFrame(loop);
      };
      this.rafId = window.requestAnimationFrame(loop);
      return true;
    } catch {
      this.stop();
      options.onError?.('Không truy cập được Microphone. Hãy kiểm tra quyền thu âm hoặc chuyển sang Rảnh tay.');
      return false;
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        // Ignore
      }
      this.source = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore
      }
      this.ctx = null;
    }
    this.analyser = null;
    this.buffer = null;
    this.tracker.reset();
  }
}

export const micPitchDetector = new MicPitchDetector();
