import type { PitchClass } from '@/shared';

/**
 * Lightweight Web Audio drum kit (Kick, Snare, Hi-Hat) + electric bass backing engine
 * for Jam mode. Safe no-op in Node/SSR environments.
 */
export class RhythmSectionSynth {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.bus = this.ctx.createGain();
      this.bus.gain.value = 0.72;
      this.bus.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public stop(): void {
    for (const id of this.timers) {
      globalThis.clearTimeout(id);
    }
    this.timers = [];
  }

  public playKick(volume: number = 0.65): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.085);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.bus);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playSnare(volume: number = 0.34): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.1;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(volume, now + 0.003);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    noiseSrc.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(this.bus);
    noiseSrc.start(now);
    noiseSrc.stop(now + 0.14);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(185, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(110, now + 0.06);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(volume * 0.65, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.bus);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.1);
  }

  public playHiHat(volume: number = 0.14): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7600;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.bus);
    src.start(now);
    src.stop(now + 0.045);
  }

  public playBass(rootPc: PitchClass, durationMs: number, volume: number = 0.42): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus) return;
    const now = ctx.currentTime;
    const durSec = Math.max(0.18, Math.min(1.6, durationMs / 1000));

    // Keep bass in warm playable range E1/F1..Eb2 (MIDI 28..39 -> shifted to 36..47 for laptop speakers)
    const midi = 36 + ((rootPc % 12 + 12) % 12);
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(freq, now);

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'sawtooth';
    oscHarm.frequency.setValueAtTime(freq, now);

    const harmMix = ctx.createGain();
    harmMix.gain.value = 0.25;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + durSec * 0.6);
    lp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.setValueAtTime(volume * 0.78, now + durSec * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    oscSub.connect(lp);
    oscHarm.connect(harmMix);
    harmMix.connect(lp);
    lp.connect(gain);
    gain.connect(this.bus);

    oscSub.start(now);
    oscHarm.start(now);
    oscSub.stop(now + durSec + 0.02);
    oscHarm.stop(now + durSec + 0.02);
  }

  public playBeat(beatInBar: number, beatMs: number, rootPc: PitchClass): void {
    if (typeof window === 'undefined') return;
    const hatOffDelay = Math.max(40, Math.round(beatMs / 2));

    if (beatInBar === 0) {
      this.playKick(0.68);
      this.playHiHat(0.16);
      this.playBass(rootPc, beatMs * 1.85, 0.44);
    } else if (beatInBar === 1) {
      this.playSnare(0.35);
      this.playHiHat(0.13);
    } else if (beatInBar === 2) {
      this.playKick(0.58);
      this.playHiHat(0.15);
      const fifthPc = (((rootPc + 7) % 12) + 12) % 12 as PitchClass;
      this.playBass(fifthPc, beatMs * 1.4, 0.34);
    } else {
      this.playSnare(0.35);
      this.playHiHat(0.13);
    }

    const id = globalThis.setTimeout(() => {
      this.playHiHat(0.09);
    }, hatOffDelay);
    this.timers.push(id);
  }
}

export const rhythmSectionSynth = new RhythmSectionSynth();
