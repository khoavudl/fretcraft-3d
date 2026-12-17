import { describe, expect, it } from 'vitest';
import { Settings, importer, midi, synth } from '@coderline/alphatab';
import { readPreferences, savePreferences } from '@/shared';
import { formatTuning, pickDefaultGuitarTrack } from '../utils/trackSelector';
import {
  mapBeatToOverlay,
  mapBeatToVfxPayload,
  type BeatInput,
} from '../utils/beatToOverlay';
import {
  detectScoreBarChords,
  getChordDiagram,
  parseChordName,
  resolveBeatChord,
} from '../utils/chordDetector';
import {
  buildAbPlaybackRange,
  computeNextTrainerSpeed,
  resolveKeyRootPc,
} from '../utils/speedTrainer';
import { SAMPLE_TABS } from '../data/sampleTabs';
import { buildRoomImpulseData } from '../services/studioFxChain';
import {
  collectGuitarChannels,
  collectHammerPullPairs,
  humanizeMidiFile,
} from '../utils/midiHumanizer';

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
        program: 0,
      },
      {
        index: 1,
        name: 'Electric Bass',
        isPercussion: false,
        stringCount: 4,
        tuningLabel: 'E-A-D-G',
        capo: 0,
        program: 33,
      },
      {
        index: 2,
        name: 'Steel Acoustic Guitar',
        isPercussion: false,
        stringCount: 6,
        tuningLabel: 'Chuẩn E-A-D-G-B-E',
        capo: 0,
        program: 25,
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

  it('parses all built-in sample tabs cleanly (alphaTex or fileUrl)', () => {
    expect(SAMPLE_TABS).toHaveLength(5);
    for (const tab of SAMPLE_TABS) {
      expect(Boolean(tab.alphaTex || tab.fileUrl)).toBe(true);
      if (tab.alphaTex) {
        const imp = new importer.AlphaTexImporter();
        imp.initFromString(tab.alphaTex, new Settings());
        const score = imp.readScore();
        expect(score.tracks.length).toBeGreaterThanOrEqual(1);
        expect(score.tracks[0].staves[0].bars.length).toBeGreaterThanOrEqual(2);
        if (tab.id === 'multi-track-demo') {
          expect(score.tracks.length).toBe(3);
        }
      } else if (tab.fileUrl) {
        expect(tab.fileUrl).toMatch(/\.gp4$/);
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
      { stringIndex: 3, fret: 9, noteName: 'E', stepIndex: 1 },
    ]);
  });

  it('offsets physical frets, sounding note names, slide/hammer targets, and upcoming notes by track capo and tuning', () => {
    const standardTuning = [64, 59, 55, 50, 45, 40];
    const cur: BeatInput = {
      notes: [
        { string: 6, fret: 0 }, // High e open on Capo 7 -> fret 7, sounding B
        {
          string: 3,
          fret: 2,
          slideOutType: 2,
          slideTarget: { string: 3, fret: 4 },
        }, // D string fret 2 on Capo 7 -> fret 9 (B), slides to 11 (C#)
      ],
    };
    const next: BeatInput = {
      notes: [{ string: 4, fret: 0 }], // G string open on Capo 7 -> fret 7, sounding D
    };

    const payload = mapBeatToVfxPayload(cur, next, 7, 500, 'sharp', undefined, {
      capo: 7,
      tuningHighToLow: standardTuning,
    });
    expect(payload.activeNotes[0]).toMatchObject({
      stringIndex: 5,
      fret: 7,
      noteName: 'B',
    });
    expect(payload.activeNotes[1]).toMatchObject({
      stringIndex: 2,
      fret: 9,
      noteName: 'B',
      technique: 'slide',
      slideToFret: 11,
    });
    expect(payload.upcomingNotes).toEqual([
      { stringIndex: 3, fret: 7, noteName: 'D', stepIndex: 1 },
    ]);

    const dropDTuning = [64, 59, 55, 50, 45, 38];
    const { overlay, stringEffects } = mapBeatToOverlay(cur, next, 'sharp', 0, {
      capo: 2,
      tuningHighToLow: dropDTuning,
    });
    expect(overlay.markers[0]).toMatchObject({
      stringIndex: 5,
      fret: 2,
      noteName: 'F#',
    });
    expect(overlay.techniqueArcs).toEqual([
      { from: [2, 4], to: [2, 6], kind: 'slide' },
    ]);
    expect(stringEffects[0].fret).toBe(2);

    const dropDOpen = mapBeatToOverlay(
      { notes: [{ string: 1, fret: 0 }] },
      null,
      'sharp',
      0,
      { capo: 2, tuningHighToLow: dropDTuning },
    );
    expect(dropDOpen.overlay.markers[0]).toMatchObject({
      stringIndex: 0,
      fret: 2,
      midi: 40,
      noteName: 'E',
    });
  });

  it('collects multi-beat phrase lookahead, skips rests, and deduplicates step >= 2 cells', () => {
    const step5: BeatInput = { notes: [{ string: 5, fret: 8 }] };
    const step4: BeatInput = { notes: [{ string: 5, fret: 5 }], nextBeat: step5 };
    const step3: BeatInput = { notes: [{ string: 4, fret: 5 }], nextBeat: step4 }; // duplicate of active cell (4-1=3, fret 5)
    const restBeat: BeatInput = { notes: [], nextBeat: step3 };
    const step2: BeatInput = { notes: [{ string: 4, fret: 7 }], nextBeat: restBeat };
    const step1: BeatInput = { notes: [{ string: 4, fret: 7 }], nextBeat: step2 }; // overlaps step2 -> step2 skipped
    const cur: BeatInput = { notes: [{ string: 4, fret: 5 }], nextBeat: step1 };

    const phrasePayload = mapBeatToVfxPayload(cur, step1, 1, 400, 'sharp', undefined, {
      lookaheadBeats: 5,
    });
    expect(phrasePayload.upcomingNotes).toEqual([
      { stringIndex: 3, fret: 7, noteName: 'D', stepIndex: 1 },
      { stringIndex: 4, fret: 5, noteName: 'E', stepIndex: 4 },
      { stringIndex: 4, fret: 8, noteName: 'G', stepIndex: 5 },
    ]);

    const singlePayload = mapBeatToVfxPayload(cur, step1, 2, 400, 'sharp', undefined, {
      lookaheadBeats: 1,
    });
    expect(singlePayload.upcomingNotes).toEqual([
      { stringIndex: 3, fret: 7, noteName: 'D', stepIndex: 1 },
    ]);
  });
});

describe('chordDetector & mini chord diagrams', () => {
  it('parses chord names and builds open and movable barre diagrams', () => {
    expect(parseChordName('Am')).toEqual({ name: 'Am', rootPc: 9, quality: 'm' });
    expect(parseChordName('F#m7')).toEqual({ name: 'F#m7', rootPc: 6, quality: 'm7' });
    expect(parseChordName('C/G')).toEqual({ name: 'C/G', rootPc: 0, quality: '' });
    expect(parseChordName('not-a-chord')).toBeNull();

    const amDiag = getChordDiagram(9, 'm');
    expect(amDiag.baseFret).toBe(1);
    expect(amDiag.frets).toEqual([null, 0, 2, 2, 1, 0]);

    const bmDiag = getChordDiagram(11, 'm');
    expect(bmDiag.baseFret).toBe(1);
    expect(bmDiag.barre).toEqual({ fret: 2, fromString: 1, toString: 5 });
  });

  it('prefers explicit alphaTab chord annotations and infers chords from bar notes as fallback', () => {
    const settings = new Settings();
    const imp = new importer.AlphaTexImporter();
    imp.initFromString(
      `\\title "Chord Detect Test"
\\track "Guitar"
  \\instrument 25
  \\staff {tabs}
  (0.5 2.4 2.3 1.2 0.1).2{ch "Am"} 0.1.4 1.2.4 | (3.6 2.5 0.4 0.3 0.2 3.1).1 |`,
      settings,
    );
    const score = imp.readScore();
    const barChords = detectScoreBarChords(score);

    expect(barChords.get(0)?.name).toBe('Am');
    expect(barChords.get(0)?.source).toBe('explicit');

    expect(barChords.get(1)?.name).toBe('G');
    expect(barChords.get(1)?.source).toBe('detected');

    const bar1Beat0 = score.tracks[0].staves[0].bars[1].voices[0].beats[0];
    expect(resolveBeatChord(bar1Beat0, barChords)?.name).toBe('G');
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

  it('builds normalized A-B playback ranges from two tick points', () => {
    expect(buildAbPlaybackRange(1920, 5760)).toEqual({
      startTick: 1920,
      endTick: 5760,
    });
    expect(buildAbPlaybackRange(5760, 1920)).toEqual({
      startTick: 1920,
      endTick: 5760,
    });
    expect(buildAbPlaybackRange(960, 1000, 480)).toEqual({
      startTick: 960,
      endTick: 1440,
    });
    expect(buildAbPlaybackRange(-200, 100, 480)).toEqual({
      startTick: 0,
      endTick: 480,
    });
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

    const singleTrackScore = loadTex(SAMPLE_TABS[0].alphaTex!);
    const multiTrackScore = loadTex(SAMPLE_TABS[3].alphaTex!); // 3 tracks: ch 0/1, 2/3, 4/5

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

describe('studioFxChain buildRoomImpulseData', () => {
  it('generates bounded stereo wooden-room impulse data with decaying tail energy', () => {
    const sampleRate = 48000;
    const durationSec = 0.85;
    const { left, right } = buildRoomImpulseData(sampleRate, durationSec, 2.8);

    const expectedLen = Math.round(sampleRate * durationSec);
    expect(left).toHaveLength(expectedLen);
    expect(right).toHaveLength(expectedLen);

    // Stereo channels differ for subtle room width
    let diffCount = 0;
    let earlyEnergy = 0;
    let lateEnergy = 0;
    const earlySplit = Math.floor(expectedLen * 0.25);
    const lateStart = Math.floor(expectedLen * 0.75);

    for (let i = 0; i < expectedLen; i++) {
      expect(Number.isFinite(left[i])).toBe(true);
      expect(Number.isFinite(right[i])).toBe(true);
      expect(Math.abs(left[i])).toBeLessThanOrEqual(1);
      expect(Math.abs(right[i])).toBeLessThanOrEqual(1);
      if (left[i] !== right[i]) diffCount += 1;
      if (i < earlySplit) earlyEnergy += left[i] * left[i];
      if (i >= lateStart) lateEnergy += left[i] * left[i];
    }

    expect(diffCount).toBeGreaterThan(expectedLen * 0.5);
    expect(earlyEnergy).toBeGreaterThan(lateEnergy);
    expect(lateEnergy).toBeGreaterThan(0);

    // Live Hall impulse (1.65s, decay 2.2) is longer than Studio Room and also decays smoothly
    const liveHall = buildRoomImpulseData(sampleRate, 1.65, 2.2);
    const liveExpectedLen = Math.round(sampleRate * 1.65);
    expect(liveHall.left).toHaveLength(liveExpectedLen);
    expect(liveHall.left.length).toBeGreaterThan(left.length);

    let liveEarly = 0;
    let liveLate = 0;
    const liveEarlySplit = Math.floor(liveExpectedLen * 0.25);
    const liveLateStart = Math.floor(liveExpectedLen * 0.75);
    for (let i = 0; i < liveExpectedLen; i++) {
      expect(Number.isFinite(liveHall.left[i])).toBe(true);
      expect(Math.abs(liveHall.left[i])).toBeLessThanOrEqual(1);
      if (i < liveEarlySplit) liveEarly += liveHall.left[i] * liveHall.left[i];
      if (i >= liveLateStart) liveLate += liveHall.left[i] * liveHall.left[i];
    }
    expect(liveEarly).toBeGreaterThan(liveLate);
    expect(liveLate).toBeGreaterThan(0);
  });
});

describe('midiHumanizer True Sample Legato & Micro-Strum', () => {
  it('micro-strums simultaneous 3+ note guitar chords, preserves event monotonicity, and leaves drums untouched', () => {
    const settings = new Settings();
    const imp = new importer.AlphaTexImporter();
    imp.initFromString(
      `\\title "Chord & Drums"
\\track "Acoustic"
  \\instrument 25
  \\staff {tabs}
  (0.6 2.5 2.4 1.3 0.2 0.1).2 0.1.8 2.1.8 3.1.8 0.1.8 |
\\track "Drums"
  \\instrument 0
  \\staff {score}
  :4 C4 D4 E4 F4 |`,
      settings,
    );
    const score = imp.readScore();
    score.tracks[1].staves[0].isPercussion = true;
    score.tracks[1].playbackInfo.primaryChannel = 9;
    score.tracks[1].playbackInfo.secondaryChannel = 9;

    const guitarCh = collectGuitarChannels(score);
    expect(guitarCh.has(score.tracks[0].playbackInfo.primaryChannel)).toBe(true);
    expect(guitarCh.has(9)).toBe(false);

    const mf = new midi.MidiFile();
    const handler = new midi.AlphaSynthMidiFileHandler(mf);
    const gen = new midi.MidiFileGenerator(score, settings, handler);
    gen.applyTranspositionPitches = false;
    gen.generate();

    const drumTicksBefore = mf.tracks[0].events
      .filter((e) => e.type === midi.MidiEventType.NoteOn && (e as midi.NoteOnEvent).channel === 9)
      .map((e) => e.tick);

    humanizeMidiFile(mf, score);

    const events = mf.tracks[0].events;
    // Monotonic tick order & EndOfTrack last
    for (let i = 1; i < events.length; i++) {
      expect(events[i].tick).toBeGreaterThanOrEqual(events[i - 1].tick);
    }
    expect(events[events.length - 1].type).toBe(midi.MidiEventType.EndOfTrack);

    // First 6-note guitar chord should be micro-strummed across distinct ticks
    const firstChordNoteOns = events
      .filter(
        (e) =>
          e.type === midi.MidiEventType.NoteOn &&
          (e as midi.NoteOnEvent).channel === score.tracks[0].playbackInfo.primaryChannel,
      )
      .slice(0, 6) as midi.NoteOnEvent[];
    const uniqueChordTicks = new Set(firstChordNoteOns.map((e) => e.tick));
    expect(uniqueChordTicks.size).toBeGreaterThanOrEqual(4);

    // Every guitar NoteOn remains strictly before its paired NoteOff
    const active = new Map<string, number>();
    for (const ev of events) {
      if (ev.type === midi.MidiEventType.NoteOn) {
        const n = ev as midi.NoteOnEvent;
        active.set(`${n.channel}:${n.noteKey}`, n.tick);
      } else if (ev.type === midi.MidiEventType.NoteOff) {
        const n = ev as midi.NoteOffEvent;
        const onTick = active.get(`${n.channel}:${n.noteKey}`);
        if (onTick !== undefined) {
          expect(n.tick).toBeGreaterThan(onTick);
          active.delete(`${n.channel}:${n.noteKey}`);
        }
      }
    }

    // Percussion channel 9 untouched
    const drumTicksAfter = events
      .filter((e) => e.type === midi.MidiEventType.NoteOn && (e as midi.NoteOnEvent).channel === 9)
      .map((e) => e.tick);
    expect(drumTicksAfter).toEqual(drumTicksBefore);
  });

  it('converts a 4 H 6 P 4 hammer-on/pull-off chain into one sustained NoteOn with PerNotePitchBend transitions', () => {
    const settings = new Settings();
    const imp = new importer.AlphaTexImporter();
    imp.initFromString(
      `\\title "Legato Test"
\\track "Acoustic"
  \\instrument 24
  \\staff {tabs}
  4.3 {h}.8 6.3 {h}.8 4.3.4 |`,
      settings,
    );
    const score = imp.readScore();
    const pairs = collectHammerPullPairs(score);
    expect(pairs.size).toBeGreaterThanOrEqual(2);

    const mf = new midi.MidiFile();
    const handler = new midi.AlphaSynthMidiFileHandler(mf);
    const gen = new midi.MidiFileGenerator(score, settings, handler);
    gen.applyTranspositionPitches = false;
    gen.generate();

    const ch = score.tracks[0].playbackInfo.primaryChannel;
    const noteOnsBefore = mf.tracks[0].events.filter(
      (e) => e.type === midi.MidiEventType.NoteOn && (e as midi.NoteOnEvent).channel === ch,
    );
    expect(noteOnsBefore).toHaveLength(3);

    humanizeMidiFile(mf, score);

    const events = mf.tracks[0].events;
    const noteOnsAfter = events.filter(
      (e) => e.type === midi.MidiEventType.NoteOn && (e as midi.NoteOnEvent).channel === ch,
    ) as midi.NoteOnEvent[];
    const noteOffsAfter = events.filter(
      (e) => e.type === midi.MidiEventType.NoteOff && (e as midi.NoteOffEvent).channel === ch,
    ) as midi.NoteOffEvent[];
    const bendsAfter = events.filter(
      (e) =>
        e.type === midi.MidiEventType.PerNotePitchBend &&
        (e as midi.NoteBendEvent).channel === ch,
    ) as midi.NoteBendEvent[];

    // Hammered & pulled notes do not re-trigger NoteOn (zero fake pick attack)
    expect(noteOnsAfter).toHaveLength(1);
    expect(noteOffsAfter).toHaveLength(1);
    expect(noteOffsAfter[0].tick).toBeGreaterThan(noteOnsAfter[0].tick);

    // PerNotePitchBend carries pitch up +2 semitones then back to center (0)
    const center = 2147483648;
    const upBend = center + (center / 16) * 2;
    expect(bendsAfter.some((b) => Math.abs(b.value - upBend) < 1024)).toBe(true);
    expect(bendsAfter[bendsAfter.length - 1].value).toBe(center);

    // Event ordering stays monotonic
    for (let i = 1; i < events.length; i++) {
      expect(events[i].tick).toBeGreaterThanOrEqual(events[i - 1].tick);
    }
  });

  it('applies metric accents, alternate picking groove, and melodic peak contour to continuous 16th-note runs', () => {
    const settings = new Settings();
    const imp = new importer.AlphaTexImporter();
    imp.initFromString(
      `\\title "Continuous 16th Run"
\\track "Lead"
  \\instrument 25
  \\staff {tabs}
  0.1.16 2.1.16 3.1.16 5.1.16 7.1.16 5.1.16 3.1.16 2.1.16 |`,
      settings,
    );
    const score = imp.readScore();
    const mf = new midi.MidiFile();
    const handler = new midi.AlphaSynthMidiFileHandler(mf);
    const gen = new midi.MidiFileGenerator(score, settings, handler);
    gen.applyTranspositionPitches = false;
    gen.generate();

    humanizeMidiFile(mf, score);

    const events = mf.tracks[0].events;
    const ch = score.tracks[0].playbackInfo.primaryChannel;
    const noteOns = events.filter(
      (e) => e.type === midi.MidiEventType.NoteOn && (e as midi.NoteOnEvent).channel === ch,
    ) as midi.NoteOnEvent[];
    expect(noteOns).toHaveLength(8);

    // Downbeat (index 0) is noticeably stronger than off-beat 16th note (index 1)
    expect(noteOns[0].noteVelocity - noteOns[1].noteVelocity).toBeGreaterThanOrEqual(12);

    // Beat 2 downstroke (index 4, melodic peak fret 7) stands out vs adjacent off-beat notes (3 & 5)
    expect(noteOns[4].noteVelocity).toBeGreaterThan(noteOns[3].noteVelocity);
    expect(noteOns[4].noteVelocity).toBeGreaterThan(noteOns[5].noteVelocity);

    // Monotonic order, NoteOff > NoteOn, EndOfTrack last
    for (let i = 1; i < events.length; i++) {
      expect(events[i].tick).toBeGreaterThanOrEqual(events[i - 1].tick);
    }
    expect(events[events.length - 1].type).toBe(midi.MidiEventType.EndOfTrack);
    const active = new Map<string, number>();
    for (const ev of events) {
      if (ev.type === midi.MidiEventType.NoteOn) {
        const n = ev as midi.NoteOnEvent;
        active.set(`${n.channel}:${n.noteKey}`, n.tick);
      } else if (ev.type === midi.MidiEventType.NoteOff) {
        const n = ev as midi.NoteOffEvent;
        const onTick = active.get(`${n.channel}:${n.noteKey}`);
        if (onTick !== undefined) {
          expect(n.tick).toBeGreaterThan(onTick);
          active.delete(`${n.channel}:${n.noteKey}`);
        }
      }
    }
  });
});

describe('preferencesStorage', () => {
  it('safely reads/saves preferences, merges patches, and ignores corrupt JSON or invalid values', () => {
    // Safe fallback when window is absent (SSR / Node)
    expect(readPreferences()).toEqual({});

    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };

    try {
      expect(readPreferences()).toEqual({});

      savePreferences({ cameraPreset: 'studio', tabTheme: 'light' });
      expect(readPreferences()).toEqual({ cameraPreset: 'studio', tabTheme: 'light' });

      // Partial patch merges with existing values
      savePreferences({
        mixMode: 'backing',
        studioFxPreset: 'live',
        tabLayoutMode: 'strip',
        lookaheadMode: 'single',
      });
      expect(readPreferences()).toEqual({
        cameraPreset: 'studio',
        tabTheme: 'light',
        mixMode: 'backing',
        studioFxPreset: 'live',
        tabLayoutMode: 'strip',
        lookaheadMode: 'single',
      });

      // Corrupt JSON returns empty object safely
      store.set('fretcraft-3d:prefs:v1', '{not-valid-json');
      expect(readPreferences()).toEqual({});

      // Invalid values are stripped
      store.set(
        'fretcraft-3d:prefs:v1',
        JSON.stringify({
          cameraPreset: 'invalid',
          tabTheme: 'dark',
          mixMode: 'solo',
          tabLayoutMode: 'bogus',
          lookaheadMode: 'phrase',
        }),
      );
      expect(readPreferences()).toEqual({
        tabTheme: 'dark',
        mixMode: 'solo',
        lookaheadMode: 'phrase',
      });
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});
