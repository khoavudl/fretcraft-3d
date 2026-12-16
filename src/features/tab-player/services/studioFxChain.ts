import type { StudioFxPreset } from '../types';

export interface RoomImpulseData {
  left: Float32Array;
  right: Float32Array;
}

export interface StudioFxController {
  setPreset(preset: StudioFxPreset): void;
  dispose(): void;
}

type NativeConnectFn = (
  this: AudioNode,
  destination: AudioNode | AudioParam,
  outputIndex?: number,
  inputIndex?: number,
) => AudioNode | void;

const destinationRedirectMap = new WeakMap<AudioDestinationNode, AudioNode>();
let nativeConnect: NativeConnectFn | null = null;

function ensureDestinationInterceptor(): NativeConnectFn {
  if (nativeConnect) return nativeConnect;

  const original = AudioNode.prototype.connect as unknown as NativeConnectFn;
  nativeConnect = original;

  AudioNode.prototype.connect = function patchedConnect(
    this: AudioNode,
    destination: AudioNode | AudioParam,
    outputIndex?: number,
    inputIndex?: number,
  ): AudioNode | void {
    if (
      typeof AudioDestinationNode !== 'undefined' &&
      destination instanceof AudioDestinationNode
    ) {
      const fxInput = destinationRedirectMap.get(destination);
      if (fxInput && this !== fxInput) {
        return original.call(
          this,
          fxInput,
          outputIndex ?? 0,
          inputIndex ?? 0,
        );
      }
    }

    if (destination instanceof AudioParam) {
      return outputIndex !== undefined
        ? original.call(this, destination, outputIndex)
        : original.call(this, destination);
    }

    if (inputIndex !== undefined) {
      return original.call(this, destination, outputIndex ?? 0, inputIndex);
    }
    if (outputIndex !== undefined) {
      return original.call(this, destination, outputIndex);
    }
    return original.call(this, destination);
  } as AudioNode['connect'];

  return original;
}

/**
 * Deterministically builds a warm stereo wooden-room impulse response with
 * early reflections, exponential decay, and one-pole high-frequency damping.
 */
export function buildRoomImpulseData(
  sampleRate: number,
  durationSec = 0.85,
  decay = 2.8,
): RoomImpulseData {
  const length = Math.max(1, Math.round(sampleRate * durationSec));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  // Deterministic LCG PRNG so impulse generation is repeatable across runs
  let seedL = 0x12345678;
  let seedR = 0x87654321;
  const nextRandL = () => {
    seedL = (Math.imul(seedL, 1664525) + 1013904223) >>> 0;
    return (seedL / 0xffffffff) * 2 - 1;
  };
  const nextRandR = () => {
    seedR = (Math.imul(seedR, 1664525) + 1013904223) >>> 0;
    return (seedR / 0xffffffff) * 2 - 1;
  };

  // Subtle early reflections (in ms) simulating a small wooden studio room
  const earlyTapsL: ReadonlyArray<[number, number]> = [
    [0.007, 0.55],
    [0.015, 0.4],
    [0.024, 0.3],
    [0.036, 0.22],
  ];
  const earlyTapsR: ReadonlyArray<[number, number]> = [
    [0.009, 0.52],
    [0.018, 0.38],
    [0.027, 0.28],
    [0.041, 0.2],
  ];

  for (const [sec, amp] of earlyTapsL) {
    const idx = Math.round(sec * sampleRate);
    if (idx >= 0 && idx < length) left[idx] += amp;
  }
  for (const [sec, amp] of earlyTapsR) {
    const idx = Math.round(sec * sampleRate);
    if (idx >= 0 && idx < length) right[idx] += amp;
  }

  // Smooth exponential tail with one-pole low-pass damping (~wooden absorption)
  let lpL = 0;
  let lpR = 0;
  const dampAlpha = 0.35;
  const preDelaySamples = Math.round(0.004 * sampleRate);

  for (let i = preDelaySamples; i < length; i++) {
    const t = i / length;
    const env = Math.pow(1 - t, decay) * 0.22;
    lpL = lpL + dampAlpha * (nextRandL() - lpL);
    lpR = lpR + dampAlpha * (nextRandR() - lpR);
    left[i] += lpL * env;
    right[i] += lpR * env;
  }

  return { left, right };
}

function buildImpulseBuffer(
  ctx: AudioContext,
  durationSec: number,
  decay: number,
): AudioBuffer {
  const irData = buildRoomImpulseData(ctx.sampleRate, durationSec, decay);
  const irBuffer = ctx.createBuffer(2, irData.left.length, ctx.sampleRate);
  irBuffer.copyToChannel(new Float32Array(irData.left), 0);
  irBuffer.copyToChannel(new Float32Array(irData.right), 1);
  return irBuffer;
}

interface PresetParams {
  bypass: number;
  processed: number;
  dry: number;
  room: number;
  hall: number;
  delay: number;
  fb: number;
}

const PRESET_CONFIG: Record<StudioFxPreset, PresetParams> = {
  dry: {
    bypass: 1,
    processed: 0,
    dry: 0.94,
    room: 0,
    hall: 0,
    delay: 0,
    fb: 0,
  },
  studio: {
    bypass: 0,
    processed: 1,
    dry: 0.94,
    room: 0.2,
    hall: 0,
    delay: 0.09,
    fb: 0.1,
  },
  live: {
    bypass: 0,
    processed: 1,
    dry: 0.88,
    room: 0,
    hall: 0.28,
    delay: 0.15,
    fb: 0.18,
  },
};

/**
 * Attaches a GarageBand-style Studio Channel Strip (warm EQ, bus compressor,
 * high-passed Room/Hall Reverb, and warm stereo slapback delay) onto a
 * specific AudioContext's destination.
 */
export function attachStudioFx(
  ctx: AudioContext,
  initialPreset: StudioFxPreset = 'studio',
): StudioFxController {
  const originalConnect = ensureDestinationInterceptor();

  const fxInput = ctx.createGain();
  const fxOutput = ctx.createGain();
  const bypassGain = ctx.createGain();
  const processedGain = ctx.createGain();

  // EQ chain: clean sub-rumble, warm acoustic body, tame harsh MIDI mid, add air
  const highPass = ctx.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = 45;
  highPass.Q.value = 0.7;

  const warmLowShelf = ctx.createBiquadFilter();
  warmLowShelf.type = 'lowshelf';
  warmLowShelf.frequency.value = 170;
  warmLowShelf.gain.value = 2.2;

  const deHarshMid = ctx.createBiquadFilter();
  deHarshMid.type = 'peaking';
  deHarshMid.frequency.value = 2800;
  deHarshMid.Q.value = 1.3;
  deHarshMid.gain.value = -2.5;

  const airHighShelf = ctx.createBiquadFilter();
  airHighShelf.type = 'highshelf';
  airHighShelf.frequency.value = 7500;
  airHighShelf.gain.value = 2.0;

  // Gentle glue bus compressor
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 18;
  compressor.ratio.value = 2.5;
  compressor.attack.value = 0.012;
  compressor.release.value = 0.18;

  // Parallel buses into makeupGain: Dry, Studio Room, Live Hall, Warm Stereo Echo
  const dryBus = ctx.createGain();

  const roomSend = ctx.createGain();
  const roomHp = ctx.createBiquadFilter();
  roomHp.type = 'highpass';
  roomHp.frequency.value = 250;
  const roomConvolver = ctx.createConvolver();
  roomConvolver.buffer = buildImpulseBuffer(ctx, 0.85, 2.8);

  const hallSend = ctx.createGain();
  const hallHp = ctx.createBiquadFilter();
  hallHp.type = 'highpass';
  hallHp.frequency.value = 260;
  const hallConvolver = ctx.createConvolver();
  hallConvolver.buffer = buildImpulseBuffer(ctx, 1.65, 2.2);

  const delaySend = ctx.createGain();
  const delayHp = ctx.createBiquadFilter();
  delayHp.type = 'highpass';
  delayHp.frequency.value = 280;
  const delayLp = ctx.createBiquadFilter();
  delayLp.type = 'lowpass';
  delayLp.frequency.value = 3600;

  const delayL = ctx.createDelay(0.5);
  delayL.delayTime.value = 0.095;
  const fbL = ctx.createGain();

  const delayR = ctx.createDelay(0.5);
  delayR.delayTime.value = 0.135;
  const fbR = ctx.createGain();

  const hasStereoPanner = typeof ctx.createStereoPanner === 'function';
  const panL = hasStereoPanner ? ctx.createStereoPanner() : null;
  if (panL) panL.pan.value = -0.55;
  const panR = hasStereoPanner ? ctx.createStereoPanner() : null;
  if (panR) panR.pan.value = 0.55;

  const makeupGain = ctx.createGain();
  makeupGain.gain.value = 1.12;

  // Wire bypass path
  originalConnect.call(fxInput, bypassGain);
  originalConnect.call(bypassGain, fxOutput);

  // Wire EQ + compressor main bus
  originalConnect.call(fxInput, highPass);
  originalConnect.call(highPass, warmLowShelf);
  originalConnect.call(warmLowShelf, deHarshMid);
  originalConnect.call(deHarshMid, airHighShelf);
  originalConnect.call(airHighShelf, compressor);

  // 1. Dry bus
  originalConnect.call(compressor, dryBus);
  originalConnect.call(dryBus, makeupGain);

  // 2. Studio Room reverb (high-passed at 250 Hz to keep Bass/Kick tight)
  originalConnect.call(compressor, roomSend);
  originalConnect.call(roomSend, roomHp);
  originalConnect.call(roomHp, roomConvolver);
  originalConnect.call(roomConvolver, makeupGain);

  // 3. Live Hall reverb
  originalConnect.call(compressor, hallSend);
  originalConnect.call(hallSend, hallHp);
  originalConnect.call(hallHp, hallConvolver);
  originalConnect.call(hallConvolver, makeupGain);

  // 4. Warm Stereo Slapback / Echo
  originalConnect.call(compressor, delaySend);
  originalConnect.call(delaySend, delayHp);
  originalConnect.call(delayHp, delayLp);

  originalConnect.call(delayLp, delayL);
  originalConnect.call(delayL, fbL);
  originalConnect.call(fbL, delayL);
  if (panL) {
    originalConnect.call(delayL, panL);
    originalConnect.call(panL, makeupGain);
  } else {
    originalConnect.call(delayL, makeupGain);
  }

  originalConnect.call(delayLp, delayR);
  originalConnect.call(delayR, fbR);
  originalConnect.call(fbR, delayR);
  if (panR) {
    originalConnect.call(delayR, panR);
    originalConnect.call(panR, makeupGain);
  } else {
    originalConnect.call(delayR, makeupGain);
  }

  originalConnect.call(makeupGain, processedGain);
  originalConnect.call(processedGain, fxOutput);

  // Final native connection to hardware destination (never intercepted)
  originalConnect.call(fxOutput, ctx.destination);
  destinationRedirectMap.set(ctx.destination, fxInput);

  const allNodes: AudioNode[] = [
    fxInput,
    fxOutput,
    bypassGain,
    processedGain,
    highPass,
    warmLowShelf,
    deHarshMid,
    airHighShelf,
    compressor,
    dryBus,
    roomSend,
    roomHp,
    roomConvolver,
    hallSend,
    hallHp,
    hallConvolver,
    delaySend,
    delayHp,
    delayLp,
    delayL,
    fbL,
    delayR,
    fbR,
    makeupGain,
    ...(panL ? [panL] : []),
    ...(panR ? [panR] : []),
  ];

  const applyPreset = (preset: StudioFxPreset, immediate: boolean) => {
    const cfg = PRESET_CONFIG[preset];
    if (immediate) {
      bypassGain.gain.value = cfg.bypass;
      processedGain.gain.value = cfg.processed;
      dryBus.gain.value = cfg.dry;
      roomSend.gain.value = cfg.room;
      hallSend.gain.value = cfg.hall;
      delaySend.gain.value = cfg.delay;
      fbL.gain.value = cfg.fb;
      fbR.gain.value = cfg.fb;
      return;
    }
    const now = ctx.currentTime;
    const tc = 0.03;
    bypassGain.gain.setTargetAtTime(cfg.bypass, now, tc);
    processedGain.gain.setTargetAtTime(cfg.processed, now, tc);
    dryBus.gain.setTargetAtTime(cfg.dry, now, tc);
    roomSend.gain.setTargetAtTime(cfg.room, now, tc);
    hallSend.gain.setTargetAtTime(cfg.hall, now, tc);
    delaySend.gain.setTargetAtTime(cfg.delay, now, tc);
    fbL.gain.setTargetAtTime(cfg.fb, now, tc);
    fbR.gain.setTargetAtTime(cfg.fb, now, tc);
  };

  applyPreset(initialPreset, true);

  let disposed = false;

  return {
    setPreset(preset: StudioFxPreset) {
      if (disposed) return;
      applyPreset(preset, false);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (destinationRedirectMap.get(ctx.destination) === fxInput) {
        destinationRedirectMap.delete(ctx.destination);
      }
      for (const node of allNodes) {
        try {
          node.disconnect();
        } catch {
          // ignore already-disconnected nodes
        }
      }
    },
  };
}
