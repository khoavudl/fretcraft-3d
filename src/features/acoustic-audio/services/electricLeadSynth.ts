import { getMidi } from '@/features/music-theory';
import type { NoteTechnique } from '@/shared';

export interface ElectricLeadOptions {
  durationMs?: number;
  technique?: NoteTechnique;
  velocity?: number;
}

const ELECTRIC_SOUNDFONT_BASE =
  'https://gleitz.github.io/midi-js-soundfonts/MusyngKite/overdriven_guitar-mp3';

const ELECTRIC_ANCHORS: ReadonlyArray<{ midi: number; file: string }> = [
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

interface ActiveLeadVoice {
  stopAt: (when: number) => void;
  gain: GainNode;
}

function makeOverdriveCurve(drive: number = 14): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}

/**
 * Monophonic Electric Guitar Overdrive Lead synth with singing sustain,
 * bend/slide pitch ramps, guitar-cab presence EQ, and tape delay.
 */
export class ElectricLeadSynthEngine {
  private ctx: AudioContext | null = null;
  private inputBus: GainNode | null = null;
  private sampleMap = new Map<number, AudioBuffer>();
  private preloading = false;
  private activeVoice: ActiveLeadVoice | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.setupLeadChain(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.preloading) {
      this.preloading = true;
      void this.preloadSamples(this.ctx);
    }
    return this.ctx;
  }

  private setupLeadChain(ctx: AudioContext): void {
    const input = ctx.createGain();
    input.gain.value = 1.0;

    // Gentle tube overdrive stage
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeOverdriveCurve(6.5);
    shaper.oversample = '2x';

    // Guitar cabinet presence + speaker rolloff
    const midPresence = ctx.createBiquadFilter();
    midPresence.type = 'peaking';
    midPresence.frequency.value = 2350;
    midPresence.Q.value = 1.3;
    midPresence.gain.value = 4.2;

    const cabLowpass = ctx.createBiquadFilter();
    cabLowpass.type = 'lowpass';
    cabLowpass.frequency.value = 4300;
    cabLowpass.Q.value = 0.7;

    // Subtle singing tape delay
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.31;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.24;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2400;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.26;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.88;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.62;

    input.connect(shaper);
    shaper.connect(midPresence);
    midPresence.connect(cabLowpass);

    cabLowpass.connect(dryGain);
    dryGain.connect(masterGain);

    cabLowpass.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(wetGain);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    wetGain.connect(masterGain);

    masterGain.connect(ctx.destination);
    this.inputBus = input;
  }

  private async preloadSamples(ctx: AudioContext): Promise<void> {
    await Promise.allSettled(
      ELECTRIC_ANCHORS.map(async ({ midi, file }) => {
        try {
          const res = await fetch(`${ELECTRIC_SOUNDFONT_BASE}/${file}.mp3`);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.sampleMap.set(midi, decoded);
        } catch {
          // Offline fallback uses dual-oscillator tube overdrive synth
        }
      }),
    );
  }

  private findClosestSample(midi: number): { anchorMidi: number; buffer: AudioBuffer } | null {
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
    const buffer = this.sampleMap.get(bestMidi);
    return buffer ? { anchorMidi: bestMidi, buffer } : null;
  }

  public stop(): void {
    if (!this.ctx || !this.activeVoice) return;
    const now = this.ctx.currentTime;
    try {
      this.activeVoice.gain.gain.cancelScheduledValues(now);
      this.activeVoice.gain.gain.setValueAtTime(
        Math.max(0.0001, this.activeVoice.gain.gain.value),
        now,
      );
      this.activeVoice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      this.activeVoice.stopAt(now + 0.055);
    } catch {
      // Ignore already-stopped nodes
    }
    this.activeVoice = null;
  }

  public playNote(
    stringIndex: number,
    fret: number,
    options: ElectricLeadOptions = {},
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.inputBus) return;

    this.stop();

    const now = ctx.currentTime;
    const durationSec = Math.max(0.42, (options.durationMs ?? 520) / 1000);
    const releaseSec = 0.095;
    const totalSec = durationSec + releaseSec;
    const midi = getMidi(stringIndex, fret);
    const velocity = Math.max(0.25, Math.min(1.0, options.velocity ?? 0.85));
    const technique = options.technique ?? 'normal';

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(velocity * 0.72, now + 0.012);
    voiceGain.gain.setValueAtTime(velocity * 0.64, now + durationSec * 0.78);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + totalSec);
    voiceGain.connect(this.inputBus);

    const sample = this.findClosestSample(midi);
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample.buffer;
      const baseRate = Math.pow(2, (midi - sample.anchorMidi) / 12);
      src.playbackRate.setValueAtTime(baseRate, now);

      let vibLfo: OscillatorNode | null = null;
      if (technique === 'bend') {
        const bendTarget = baseRate * Math.pow(2, 2 / 12);
        src.playbackRate.linearRampToValueAtTime(bendTarget, now + Math.min(0.22, durationSec * 0.45));
      } else if (technique === 'slide') {
        src.playbackRate.setValueAtTime(baseRate * Math.pow(2, -1 / 12), now);
        src.playbackRate.linearRampToValueAtTime(baseRate, now + 0.085);
      } else if (technique === 'vibrato') {
        vibLfo = ctx.createOscillator();
        const vibGain = ctx.createGain();
        vibLfo.type = 'sine';
        vibLfo.frequency.value = 5.5;
        vibGain.gain.setValueAtTime(0, now);
        vibGain.gain.linearRampToValueAtTime(16, now + 0.14);
        vibLfo.connect(vibGain);
        vibGain.connect(src.detune);
        vibLfo.start(now);
        vibLfo.stop(now + totalSec + 0.02);
      }

      src.connect(voiceGain);
      src.start(now);
      src.stop(now + totalSec + 0.02);

      this.activeVoice = {
        gain: voiceGain,
        stopAt: (when) => {
          src.stop(when);
          vibLfo?.stop(when);
        },
      };
      return;
    }

    // Fallback: Warm Dual-Oscillator Tube Overdrive Synth
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.003, now);

    let vibLfo: OscillatorNode | null = null;
    if (technique === 'bend') {
      const targetFreq = freq * Math.pow(2, 2 / 12);
      const bendSec = Math.min(0.22, durationSec * 0.45);
      osc1.frequency.linearRampToValueAtTime(targetFreq, now + bendSec);
      osc2.frequency.linearRampToValueAtTime(targetFreq * 1.003, now + bendSec);
    } else if (technique === 'slide') {
      osc1.frequency.setValueAtTime(freq * Math.pow(2, -1 / 12), now);
      osc2.frequency.setValueAtTime(freq * Math.pow(2, -1 / 12), now);
      osc1.frequency.linearRampToValueAtTime(freq, now + 0.085);
      osc2.frequency.linearRampToValueAtTime(freq * 1.003, now + 0.085);
    } else if (technique === 'vibrato') {
      vibLfo = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vibLfo.type = 'sine';
      vibLfo.frequency.value = 5.5;
      vibGain.gain.setValueAtTime(0, now);
      vibGain.gain.linearRampToValueAtTime(freq * 0.0085, now + 0.14);
      vibLfo.connect(vibGain);
      vibGain.connect(osc1.frequency);
      vibGain.connect(osc2.frequency);
      vibLfo.start(now);
      vibLfo.stop(now + totalSec + 0.02);
    }

    const mix1 = ctx.createGain();
    mix1.gain.value = 0.55;
    const mix2 = ctx.createGain();
    mix2.gain.value = 0.45;

    osc1.connect(mix1);
    osc2.connect(mix2);
    mix1.connect(voiceGain);
    mix2.connect(voiceGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + totalSec + 0.02);
    osc2.stop(now + totalSec + 0.02);

    this.activeVoice = {
      gain: voiceGain,
      stopAt: (when) => {
        osc1.stop(when);
        osc2.stop(when);
        vibLfo?.stop(when);
      },
    };
  }
}

export const electricLeadSynth = new ElectricLeadSynthEngine();
