import { describe, expect, it } from 'vitest';
import { Settings, importer, midi, synth } from '@coderline/alphatab';
import { formatTuning, pickDefaultGuitarTrack } from '../utils/trackSelector';
import {
  mapBeatToOverlay,
  mapBeatToVfxPayload,
  type BeatInput,
} from '../utils/beatToOverlay';
import { computeNextTrainerSpeed, resolveKeyRootPc } from '../utils/speedTrainer';
import { SAMPLE_TABS } from '../data/sampleTabs';

describe('trackSelector & tuning formatter', () => {
  it('skips percussion and bass to pick the 6-string guitar track', () => {
    const idx = pickDefaultGuitarTrack([
      {
        index: 0,
        name: 'Drumkit',
        isPercussion: true,
        stringCount: 0,
        tuningLabel: '',
        capo: 0,
      },
      {
        index: 1,
        name: 'Electric Bass',
        isPercussion: false,
        stringCount: 4,
        tuningLabel: 'E-A-D-G',
        capo: 0,
      },
      {
        index: 2,
        name: 'Steel Acoustic Guitar',
        isPercussion: false,
        stringCount: 6,
        tuningLabel: 'Chuẩn E-A-D-G-B-E',
        capo: 0,
      },
    ]);
    expect(idx).toBe(2);
  });

  it('formats standard, drop-D, and capo tunings accurately', () => {
    expect(formatTuning([64, 59, 55, 50, 45, 40], 0)).toBe('Chuẩn E-A-D-G-B-E');
    expect(formatTuning([64, 59, 55, 50, 45, 38], 2)).toBe('Drop D (D-A-D-G-B-E) · Capo 2');
  });
});

describe('beatToOverlay mapping', () => {
  it('maps alphaTab string 1..6 to stringIndex 0..5 with bend, slide, hammer/pull, dead, and ghost look-ahead', () => {
    const cur: BeatInput = {
      notes: [
        { string: 1, fret: 5, bendPoints: [{ value: 0 }, { value: 4 }] }, // String 6 (Low E) fret 5 -> A, full bend
        { string: 4, fret: 7, slideOutType: 2, slideTarget: { string: 4, fret: 9 } }, // String 3 (G) fret 7 -> slide to 9
        { string: 5, fret: 5, isHammerPullOrigin: true, hammerPullDestination: { string: 5, fret: 8 } }, // String 2 (B) hammer 5 -> 8
        { string: 6, fret: 0, isDead: true }, // String 1 (High e) dead note
      ],
    };
    const next: BeatInput = {
      notes: [{ string: 4, fret: 9 }],
    };

    const { overlay, stringEffects } = mapBeatToOverlay(cur, next, 'sharp');
    expect(overlay.markers).toHaveLength(5); // 4 active + 1 ghost
    expect(overlay.markers[0].stringIndex).toBe(0);
    expect(overlay.markers[0].customLabel).toBe('A↑1');
    expect(overlay.markers[3].stringIndex).toBe(5);
    expect(overlay.markers[3].customLabel).toBe('X');
    expect(overlay.markers[4].isGhost).toBe(true);
    expect(overlay.markers[4].stringIndex).toBe(3);
    expect(overlay.markers[4].fret).toBe(9);

    expect(overlay.techniqueArcs).toEqual([
      { from: [3, 7], to: [3, 9], kind: 'slide' },
      { from: [4, 5], to: [4, 8], kind: 'hammer' },
    ]);

    expect(stringEffects[0].bendSemitones).toBe(2);
    expect(stringEffects[3].muted).toBe(true);
  });

  it('parses all 4 built-in sample tabs cleanly via AlphaTexImporter', () => {
    expect(SAMPLE_TABS).toHaveLength(4);
    for (const tab of SAMPLE_TABS) {
      const imp = new importer.AlphaTexImporter();
      imp.initFromString(tab.alphaTex, new Settings());
      const score = imp.readScore();
      expect(score.tracks.length).toBeGreaterThanOrEqual(1);
      expect(score.tracks[0].staves[0].bars.length).toBeGreaterThanOrEqual(2);
      if (tab.id === 'multi-track-demo') {
        expect(score.tracks.length).toBe(3);
      }
    }
  });
});

describe('mapBeatToVfxPayload', () => {
  it('normalizes bend points, slide target, hammer-on arc, and upcoming look-ahead notes', () => {
    const cur: BeatInput = {
      notes: [
        {
          string: 5,
          fret: 10,
          bendPoints: [
            { offset: 0, value: 0 },
            { offset: 30, value: 4 },
            { offset: 60, value: 4 },
          ],
        },
        {
          string: 4,
          fret: 7,
          slideOutType: 2,
          slideTarget: { string: 4, fret: 9 },
        },
      ],
    };
    const next: BeatInput = {
      notes: [{ string: 4, fret: 9 }],
    };

    const payload = mapBeatToVfxPayload(cur, next, 42, 650, 'sharp');
    expect(payload.beatId).toBe(42);
    expect(payload.durationMs).toBe(650);
    expect(payload.activeNotes).toHaveLength(2);
    expect(payload.activeNotes[0].technique).toBe('bend');
    expect(payload.activeNotes[0].bendPoints).toEqual([
      { t: 0, semitones: 0 },
      { t: 0.5, semitones: 2 },
      { t: 1, semitones: 2 },
    ]);
    expect(payload.activeNotes[1].technique).toBe('slide');
    expect(payload.activeNotes[1].slideToFret).toBe(9);
    expect(payload.upcomingNotes).toEqual([
      { stringIndex: 3, fret: 9, noteName: 'E' },
    ]);
  });
});

describe('speedTrainer & resolveKeyRootPc', () => {
  it('increments speed cleanly and caps at target', () => {
    expect(computeNextTrainerSpeed(0.65, 1.0, 0.05)).toBe(0.7);
    expect(computeNextTrainerSpeed(0.95, 1.0, 0.05)).toBe(1.0);
    expect(computeNextTrainerSpeed(0.98, 1.0, 0.05)).toBe(1.0);
  });

  it('resolves Major & Minor key signatures to exact PitchClass', () => {
    expect(resolveKeyRootPc(0, 0)).toBe(0); // C Major
    expect(resolveKeyRootPc(0, 1)).toBe(9); // A Minor
    expect(resolveKeyRootPc(1, 0)).toBe(7); // G Major
    expect(resolveKeyRootPc(1, 1)).toBe(4); // E Minor
    expect(resolveKeyRootPc(-1, 0)).toBe(5); // F Major
    expect(resolveKeyRootPc(-1, 1)).toBe(2); // D Minor
  });
});

describe('multi-track AlphaSynth channel volume restoration', () => {
  it('restores Track 2 (channel 2) mixVolume after a 1-track score poisoned channel 2 as metronomeChannel', () => {
    const settings = new Settings();
    const loadTex = (tex: string) => {
      const imp = new importer.AlphaTexImporter();
      imp.initFromString(tex, settings);
      return imp.readScore();
    };
    const buildMidi = (score: ReturnType<typeof loadTex>) => {
      const mf = new midi.MidiFile();
      const handler = new midi.AlphaSynthMidiFileHandler(mf);
      const gen = new midi.MidiFileGenerator(score, settings, handler);
      gen.applyTranspositionPitches = false;
      gen.generate();
      return mf;
    };

    const singleTrackScore = loadTex(SAMPLE_TABS[0].alphaTex);
    const multiTrackScore = loadTex(SAMPLE_TABS[3].alphaTex); // 3 tracks: ch 0/1, 2/3, 4/5

    const mkEvent = () => {
      const listeners: Array<(...args: unknown[]) => void> = [];
      return {
        on(fn: (...args: unknown[]) => void) {
          listeners.push(fn);
          return () => {};
        },
        off() {},
        trigger(...args: unknown[]) {
          listeners.forEach((fn) => fn(...args));
        },
      };
    };

    const output = {
      sampleRate: 44100,
      ready: mkEvent(),
      samplesPlayed: mkEvent(),
      sampleRequest: mkEvent(),
      open() {},
      play() {},
      pause() {},
      destroy() {},
      addSamples() {},
      resetSamples() {},
      activate() {},
    };

    const player = new synth.AlphaSynth(output as unknown as synth.ISynthOutput, 4096);
    output.ready.trigger();
    const internalPlayer = player as unknown as {
      isSoundFontLoaded: boolean;
      synthesizer: { channelGetMixVolume: (ch: number) => number };
    };
    internalPlayer.isSoundFontLoaded = true;

    // 1. Load 1-track score first -> AlphaSynth assigns metronomeChannel = 2 with mixVolume 0
    player.loadMidiFile(buildMidi(singleTrackScore));

    // 2. Load 3-track score -> Track 2 uses primaryChannel 2, which is still stuck at mixVolume 0
    player.loadMidiFile(buildMidi(multiTrackScore));
    const track2Ch = multiTrackScore.tracks[1].playbackInfo.primaryChannel;
    expect(track2Ch).toBe(2);
    expect(internalPlayer.synthesizer.channelGetMixVolume(track2Ch)).toBe(0);

    // 3. Restoring volumes for all tracks in the score (as syncTrackVolumes does) unmutes Track 2
    for (const t of multiTrackScore.tracks) {
      const vol = Math.max(0, Math.min(1, (t.playbackInfo.volume ?? 16) / 16));
      player.setChannelVolume(t.playbackInfo.primaryChannel, vol);
      player.setChannelVolume(t.playbackInfo.secondaryChannel, vol);
    }

    expect(internalPlayer.synthesizer.channelGetMixVolume(track2Ch)).toBeGreaterThan(0.5);
  });
});
