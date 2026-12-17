import { getIntervalLabel, getNoteName } from '@/features/music-theory';
import { NUM_FRETS, NUM_STRINGS, OPEN_MIDI } from '@/shared';
import type {
  AccidentalMode,
  ActiveTabNote,
  BendPointNorm,
  FretboardOverlay,
  NoteMarker,
  NoteTechnique,
  PitchClass,
  TabBeatVfxPayload,
  TechniqueArc,
  UpcomingTabNote,
} from '@/shared';

export interface BeatNoteInput {
  string: number; // alphaTab 1-based from lowest string: 1 = Low E (stringIndex 0) .. 6 = High e (stringIndex 5)
  fret: number;
  isDead?: boolean;
  isPalmMute?: boolean;
  isLetRing?: boolean;
  isHammerPullOrigin?: boolean;
  hammerPullDestination?: BeatNoteInput | null;
  hammerPullOrigin?: BeatNoteInput | null;
  slideOutType?: number;
  slideTarget?: BeatNoteInput | null;
  vibrato?: number;
  isHarmonic?: boolean;
  bendPoints?: ReadonlyArray<{ offset?: number; value: number }> | null;
}

export interface BeatInput {
  notes: readonly BeatNoteInput[];
  nextBeat?: BeatInput | null;
}

export interface StringEffectCue {
  stringIndex: number;
  fret: number;
  bendSemitones?: number;
  vibrato?: boolean;
  muted?: boolean;
}

export interface BeatMappingOptions {
  capo?: number;
  tuningHighToLow?: readonly number[];
  lookaheadBeats?: number;
}

export interface BeatOverlayResult {
  overlay: FretboardOverlay;
  stringEffects: StringEffectCue[];
}

function getOpenMidi(stringIndex: number, tuningHighToLow?: readonly number[]): number {
  if (tuningHighToLow && tuningHighToLow.length > 0) {
    const idx = tuningHighToLow.length - 1 - stringIndex;
    if (idx >= 0 && idx < tuningHighToLow.length) {
      return tuningHighToLow[idx];
    }
  }
  return OPEN_MIDI[stringIndex] ?? 40;
}

function resolveMidiAndPc(
  stringIndex: number,
  rawFret: number,
  tuningHighToLow?: readonly number[],
): { midi: number; pc: PitchClass } {
  const midi = getOpenMidi(stringIndex, tuningHighToLow) + rawFret;
  const pc = (((midi % 12) + 12) % 12) as PitchClass;
  return { midi, pc };
}

function normalizeCapo(capo?: number): number {
  return capo && capo > 0 ? Math.round(capo) : 0;
}

function toStringIndex(alphaTabString: number): number | null {
  const s = alphaTabString - 1;
  return s >= 0 && s < NUM_STRINGS ? s : null;
}

function clampFret(fret: number): number {
  return Math.max(0, Math.min(NUM_FRETS, fret));
}

function getBendSemitones(note: BeatNoteInput): number {
  if (!note.bendPoints || note.bendPoints.length === 0) return 0;
  const maxQuarterTones = Math.max(...note.bendPoints.map((p) => p.value));
  return maxQuarterTones / 2;
}

function formatBendLabel(baseLabel: string, semitones: number): string {
  if (semitones >= 2) return `${baseLabel}↑1`;
  if (semitones >= 1) return `${baseLabel}↑½`;
  return `${baseLabel}↑`;
}

export function mapBeatToOverlay(
  currentBeat: BeatInput | null | undefined,
  nextBeat: BeatInput | null | undefined,
  accidentalMode: AccidentalMode = 'sharp',
  rootPc: PitchClass = 0,
  options?: BeatMappingOptions,
): BeatOverlayResult {
  const capo = normalizeCapo(options?.capo);
  const tuning = options?.tuningHighToLow;
  const markers: NoteMarker[] = [];
  const techniqueArcs: TechniqueArc[] = [];
  const stringEffects: StringEffectCue[] = [];
  const activeCells = new Set<string>();

  if (!currentBeat) {
    return {
      overlay: { markers, mutedStrings: [], barres: [], techniqueArcs },
      stringEffects,
    };
  }

  for (const note of currentBeat.notes) {
    const s = toStringIndex(note.string);
    if (s === null) continue;
    const rawFret = note.fret + capo;
    const f = clampFret(rawFret);
    const cellId = `${s}:${f}`;
    activeCells.add(cellId);

    const { midi, pc } = resolveMidiAndPc(s, rawFret, tuning);
    const noteName = getNoteName(pc, accidentalMode);
    const bendSemitones = getBendSemitones(note);
    const hasVibrato = (note.vibrato ?? 0) > 0;
    const hasSlide = (note.slideOutType ?? 0) > 0 && note.slideTarget != null;

    let technique: NoteTechnique = 'normal';
    let role: NoteMarker['role'] = 'root';
    let customLabel: string | undefined;

    if (note.isDead) {
      technique = 'dead';
      role = 'wrong';
      customLabel = 'X';
    } else if (bendSemitones > 0) {
      technique = 'bend';
      role = 'slide';
      customLabel = formatBendLabel(noteName, bendSemitones);
    } else if (hasSlide && note.slideTarget) {
      technique = 'slide';
      role = 'slide';
      const ts = toStringIndex(note.slideTarget.string);
      if (ts !== null) {
        techniqueArcs.push({
          from: [s, f],
          to: [ts, clampFret(note.slideTarget.fret + capo)],
          kind: 'slide',
        });
      }
    } else if (note.isHammerPullOrigin && note.hammerPullDestination) {
      const destFret = clampFret(note.hammerPullDestination.fret + capo);
      const kind = destFret >= f ? 'hammer' : 'pull';
      technique = kind;
      role = 'chord';
      const ts = toStringIndex(note.hammerPullDestination.string);
      if (ts !== null) {
        techniqueArcs.push({
          from: [s, f],
          to: [ts, destFret],
          kind,
        });
      }
    } else if (note.hammerPullOrigin) {
      const origFret = clampFret(note.hammerPullOrigin.fret + capo);
      const kind = f >= origFret ? 'hammer' : 'pull';
      technique = kind;
      role = 'chord';
      customLabel = kind === 'hammer' ? `H·${noteName}` : `P·${noteName}`;
    } else if (hasVibrato) {
      technique = 'vibrato';
      role = 'root';
      customLabel = `${noteName}~`;
    } else if (note.isPalmMute) {
      technique = 'palm-mute';
      role = 'natural';
    } else if (note.isHarmonic) {
      technique = 'harmonic';
      role = 'chord';
      customLabel = `◇${noteName}`;
    }

    markers.push({
      stringIndex: s,
      fret: f,
      midi,
      pitchClass: pc,
      noteName,
      intervalLabel: getIntervalLabel(pc, rootPc),
      role,
      customLabel,
      technique,
      bendSemitones: bendSemitones > 0 ? bendSemitones : undefined,
    });

    stringEffects.push({
      stringIndex: s,
      fret: f,
      bendSemitones: bendSemitones > 0 ? bendSemitones : undefined,
      vibrato: hasVibrato,
      muted: Boolean(note.isDead || note.isPalmMute),
    });
  }

  // Look-ahead ghost markers for the upcoming beat
  if (nextBeat) {
    for (const note of nextBeat.notes) {
      const s = toStringIndex(note.string);
      if (s === null) continue;
      const rawFret = note.fret + capo;
      const f = clampFret(rawFret);
      if (activeCells.has(`${s}:${f}`)) continue;

      const { midi, pc } = resolveMidiAndPc(s, rawFret, tuning);
      const noteName = getNoteName(pc, accidentalMode);
      markers.push({
        stringIndex: s,
        fret: f,
        midi,
        pitchClass: pc,
        noteName,
        intervalLabel: getIntervalLabel(pc, rootPc),
        role: 'scale',
        customLabel: note.isDead ? 'X' : noteName,
        isGhost: true,
      });
    }
  }

  return {
    overlay: {
      markers,
      mutedStrings: [],
      barres: [],
      techniqueArcs,
    },
    stringEffects,
  };
}

export function mapBeatToVfxPayload(
  currentBeat: BeatInput | null | undefined,
  nextBeat: BeatInput | null | undefined,
  beatId: number,
  durationMs: number,
  accidentalMode: AccidentalMode = 'sharp',
  keyRootPc?: PitchClass,
  options?: BeatMappingOptions,
): TabBeatVfxPayload {
  const capo = normalizeCapo(options?.capo);
  const tuning = options?.tuningHighToLow;
  const maxSteps = Math.max(1, options?.lookaheadBeats ?? 5);
  const activeNotes: ActiveTabNote[] = [];
  const upcomingNotes: UpcomingTabNote[] = [];
  const activeCells = new Set<string>();

  if (currentBeat) {
    for (const note of currentBeat.notes) {
      const s = toStringIndex(note.string);
      if (s === null) continue;
      const rawFret = note.fret + capo;
      const f = clampFret(rawFret);
      activeCells.add(`${s}:${f}`);
      const { pc } = resolveMidiAndPc(s, rawFret, tuning);
      const noteName = getNoteName(pc, accidentalMode);
      const hasBend = Boolean(note.bendPoints && note.bendPoints.some((p) => p.value > 0));
      const hasSlide = (note.slideOutType ?? 0) > 0 && note.slideTarget != null;
      const hasVibrato = (note.vibrato ?? 0) > 0;

      let technique: NoteTechnique = 'normal';
      let bendPoints: BendPointNorm[] | undefined;
      let slideToFret: number | undefined;
      let hammerPullFromFret: number | undefined;
      let hammerPullToFret: number | undefined;
      let hammerPullKind: 'hammer' | 'pull' | undefined;

      if (note.isDead) {
        technique = 'dead';
      } else if (hasBend && note.bendPoints) {
        technique = 'bend';
        bendPoints = note.bendPoints.map((p, idx) => ({
          t:
            p.offset !== undefined
              ? Math.max(0, Math.min(1, p.offset / 60))
              : note.bendPoints!.length > 1
                ? idx / (note.bendPoints!.length - 1)
                : 0.35,
          semitones: p.value / 2,
        }));
      } else if (hasSlide && note.slideTarget) {
        technique = 'slide';
        slideToFret = clampFret(note.slideTarget.fret + capo);
      } else if (note.isHammerPullOrigin && note.hammerPullDestination) {
        const destFret = clampFret(note.hammerPullDestination.fret + capo);
        hammerPullKind = destFret >= f ? 'hammer' : 'pull';
        technique = hammerPullKind;
        hammerPullFromFret = f;
        hammerPullToFret = destFret;
      } else if (note.hammerPullOrigin) {
        const origFret = clampFret(note.hammerPullOrigin.fret + capo);
        hammerPullKind = f >= origFret ? 'hammer' : 'pull';
        technique = hammerPullKind;
        hammerPullFromFret = origFret;
        hammerPullToFret = f;
      } else if (hasVibrato) {
        technique = 'vibrato';
      } else if (note.isPalmMute) {
        technique = 'palm-mute';
      } else if (note.isHarmonic) {
        technique = 'harmonic';
      }

      activeNotes.push({
        stringIndex: s,
        fret: f,
        noteName,
        technique,
        bendPoints,
        slideToFret,
        hammerPullFromFret,
        hammerPullToFret,
        hammerPullKind,
        vibrato: hasVibrato,
        isDead: Boolean(note.isDead),
        isPalmMute: Boolean(note.isPalmMute),
        isLetRing: Boolean(note.isLetRing),
        isRoot: keyRootPc !== undefined ? pc === keyRootPc : undefined,
      });
    }
  }

  const seenUpcomingCells = new Set<string>();
  let cursor: BeatInput | null | undefined = nextBeat;
  let stepIndex = 0;
  let hops = 0;

  while (cursor && stepIndex < maxSteps && hops < 16) {
    hops += 1;
    if (cursor.notes.length > 0) {
      stepIndex += 1;
      for (const note of cursor.notes) {
        const s = toStringIndex(note.string);
        if (s === null) continue;
        const rawFret = note.fret + capo;
        const f = clampFret(rawFret);
        const cellId = `${s}:${f}`;

        if (stepIndex >= 2 && (activeCells.has(cellId) || seenUpcomingCells.has(cellId))) {
          continue;
        }
        seenUpcomingCells.add(cellId);

        const { pc } = resolveMidiAndPc(s, rawFret, tuning);
        upcomingNotes.push({
          stringIndex: s,
          fret: f,
          noteName: note.isDead ? 'X' : getNoteName(pc, accidentalMode),
          stepIndex,
        });
      }
    }
    cursor = cursor.nextBeat;
  }

  return {
    beatId,
    durationMs,
    activeNotes,
    upcomingNotes,
  };
}
