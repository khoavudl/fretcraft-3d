import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  acousticSynth,
  backingLoop,
  clampBackingBpm,
  electricLeadSynth,
  getBackingPreset,
  type BackingLoopPresetId,
  type BackingLoopStyle,
  type BackingTickEvent,
  type PluckEvent,
} from '@/features/acoustic-audio';
import type { GuitarSceneManager, StudioTheme } from '@/features/fretboard-3d';
import {
  getIntervalLabel,
  getMidi,
  getNoteName,
  getNoteNameWithOctave,
  getPitchClass,
  getTheoryTip,
  solveFretboardOverlay,
  solveJamOverlay,
} from '@/features/music-theory';
import {
  JAM_EXERCISES,
  getJamExerciseById,
  type JamExerciseDef,
  type JamSubMode,
} from '../data/jamExercises';
import {
  readPreferences,
  savePreferences,
  type AccidentalMode,
  type CameraPreset,
  type ChordQuality,
  type ColorToneLayer,
  type CombinedMode,
  type FretRangePreset,
  type LabelMode,
  type LearningStageId,
  type LearningState,
  type PentatonicBox,
  type PentatonicScaleMode,
  type PitchClass,
  type PluckedNoteInfo,
  type TabBeatVfxPayload,
  type TabNoteLabelMode,
  type TriadInversionSelection,
  type TriadStringSet,
  type VoicingGroup,
} from '@/shared';

const INITIAL_STATE: LearningState = {
  stage: 'naturals',
  rootPc: 0, // C
  quality: 'major',
  accidentalMode: 'sharp',
  labelMode: 'note',
  cameraPreset: 'pov',
  fretRange: '0-5',
  naturalsOnly: true,
  showOctaveLinks: true,
  voicingGroup: '6-string',
  triadInversion: 0,
  triadStringSet: '3-2-1',
  cagedSelection: 'ALL',
  pentatonicMode: 'minor',
  pentatonicBox: 1,
  showCagedOnPenta: true,
  combinedMode: 'extended',
  showChordTonesInCombined: true,
  colorTones: 'none',
  hudHidden: false,
};

export function useLearningState(options?: {
  isJamActive?: boolean;
  isLookupActive?: boolean;
  onSpaceOverride?: () => void;
}) {
  const isJamActive = options?.isJamActive ?? false;
  const isLookupActive = options?.isLookupActive ?? false;
  const onSpaceOverride = options?.onSpaceOverride;
  const [state, setState] = useState<LearningState>(() => {
    const prefs = readPreferences();
    return {
      ...INITIAL_STATE,
      ...(prefs.cameraPreset ? { cameraPreset: prefs.cameraPreset } : {}),
      ...(prefs.accidentalMode ? { accidentalMode: prefs.accidentalMode } : {}),
      ...(prefs.labelMode ? { labelMode: prefs.labelMode } : {}),
    };
  });
  const [lastPlucked, setLastPlucked] = useState<PluckedNoteInfo | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<PluckedNoteInfo | null>(null);
  const sceneRef = useRef<GuitarSceneManager | null>(null);

  const [jamSubMode, setJamSubModeState] = useState<JamSubMode>('improvise');
  const [activeJamExerciseId, setActiveJamExerciseId] = useState<string>(JAM_EXERCISES[0].id);
  const [jamLoopPlaying, setJamLoopPlaying] = useState(false);
  const [jamPresetId, setJamPresetId] = useState<BackingLoopPresetId>('am-f-c-g');
  const [jamBpm, setJamBpm] = useState(78);
  const [jamStyle, setJamStyle] = useState<BackingLoopStyle>('strum');
  const [jamPositionLock, setJamPositionLock] = useState(false);
  const [jamFretWindow, setJamFretWindow] = useState<[number, number]>([5, 8]);
  const [jamTick, setJamTick] = useState<BackingTickEvent | null>(null);
  const [jamBarsDone, setJamBarsDone] = useState(0);
  const [jamActiveStepIndex, setJamActiveStepIndex] = useState(-1);
  const [jamLeadAudioEnabled, setJamLeadAudioEnabled] = useState(true);
  const [jamLeadTone, setJamLeadTone] = useState<'acoustic' | 'electric'>('acoustic');
  const [jamRhythmEnabled, setJamRhythmEnabled] = useState(true);
  const [studioTheme, setStudioTheme] = useState<StudioTheme>('loft');
  const lastBarRef = useRef<number>(-1);
  const subBeatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beatSeqRef = useRef<number>(0);

  const jamSubModeRef = useRef(jamSubMode);
  jamSubModeRef.current = jamSubMode;
  const activeExIdRef = useRef(activeJamExerciseId);
  activeExIdRef.current = activeJamExerciseId;
  const jamBpmRef = useRef(jamBpm);
  jamBpmRef.current = jamBpm;
  const jamLeadAudioRef = useRef(jamLeadAudioEnabled);
  jamLeadAudioRef.current = jamLeadAudioEnabled;
  const jamLeadToneRef = useRef(jamLeadTone);
  jamLeadToneRef.current = jamLeadTone;
  const accidentalModeRef = useRef(state.accidentalMode);
  accidentalModeRef.current = state.accidentalMode;

  const overlay = useMemo(() => {
    if (isJamActive) {
      const preset = getBackingPreset(jamPresetId);
      return solveJamOverlay({
        keyRootPc: preset.keyRootPc,
        scaleMode: preset.scaleMode,
        colorTones: state.colorTones ?? 'none',
        activeChord:
          jamLoopPlaying && jamTick && !jamTick.isCountIn ? jamTick.currentChord : null,
        fretWindow: jamPositionLock ? jamFretWindow : null,
        accidentalMode: state.accidentalMode,
      });
    }
    return solveFretboardOverlay(state);
  }, [
    isJamActive,
    jamFretWindow,
    jamLoopPlaying,
    jamPositionLock,
    jamPresetId,
    jamTick,
    state,
  ]);

  const theoryTip = useMemo(() => getTheoryTip(state), [state]);

  const clearJamSubBeat = useCallback(() => {
    if (subBeatTimerRef.current !== null) {
      globalThis.clearTimeout(subBeatTimerRef.current);
      subBeatTimerRef.current = null;
    }
  }, []);

  const stopJamLoop = useCallback(() => {
    clearJamSubBeat();
    backingLoop.stop();
    electricLeadSynth.stop();
    sceneRef.current?.clearTabVfx();
    sceneRef.current?.setChordMood(null);
    setJamLoopPlaying(false);
    setJamTick(null);
    setJamActiveStepIndex(-1);
    lastBarRef.current = -1;
    beatSeqRef.current = 0;
  }, [clearJamSubBeat]);

  const triggerExerciseStep = useCallback(
    (ex: JamExerciseDef, stepIdx: number, stepDurationMs: number) => {
      setJamActiveStepIndex(stepIdx);
      const step = ex.steps[stepIdx];
      const upcoming: Array<{
        stringIndex: number;
        fret: number;
        noteName: string;
        stepIndex?: number;
      }> = [];
      for (let offset = 1; offset <= 3 && upcoming.length < 2; offset++) {
        const nxt = ex.steps[(stepIdx + offset) % ex.steps.length];
        if (nxt?.note) {
          const pc = getPitchClass(nxt.note.stringIndex, nxt.note.fret);
          upcoming.push({
            stringIndex: nxt.note.stringIndex,
            fret: nxt.note.fret,
            noteName: getNoteName(pc, accidentalModeRef.current),
            stepIndex: upcoming.length,
          });
        }
      }

      const activeNotes = step?.note
        ? [
            {
              stringIndex: step.note.stringIndex,
              fret: step.note.fret,
              noteName: getNoteName(
                getPitchClass(step.note.stringIndex, step.note.fret),
                accidentalModeRef.current,
              ),
              technique: step.note.technique ?? ('normal' as const),
              vibrato: step.note.technique === 'vibrato',
            },
          ]
        : [];

      beatSeqRef.current += 1;
      sceneRef.current?.triggerTabBeat({
        beatId: beatSeqRef.current,
        durationMs: stepDurationMs,
        activeNotes,
        upcomingNotes: upcoming,
      });

      if (step?.note && jamLeadAudioRef.current) {
        let holdSteps = 0;
        for (let offset = 1; offset <= 6; offset++) {
          const nxt = ex.steps[(stepIdx + offset) % ex.steps.length];
          if (nxt?.note === null) holdSteps += 1;
          else break;
        }
        const sustainMs = Math.max(420, (1 + holdSteps) * stepDurationMs);

        if (jamLeadToneRef.current === 'electric') {
          electricLeadSynth.playNote(step.note.stringIndex, step.note.fret, {
            durationMs: sustainMs,
            technique: step.note.technique,
            velocity: 0.85,
          });
        } else {
          // Dedicated lead voice channel (>= 100) avoids voice stealing by backing chords
          acousticSynth.pluck(
            step.note.stringIndex,
            step.note.fret,
            0.9,
            100 + step.note.stringIndex,
          );
        }
      }
    },
    [],
  );

  const handleJamTick = useCallback(
    (tick: BackingTickEvent) => {
      clearJamSubBeat();
      setJamTick(tick);

      if (tick.isCountIn) {
        setJamActiveStepIndex(-1);
        sceneRef.current?.clearTabVfx();
        return;
      }

      if (tick.beatInBar === 0 && tick.barIndex !== lastBarRef.current) {
        lastBarRef.current = tick.barIndex;
        setJamBarsDone((b) => b + 1);
      }

      const q = tick.currentChord.quality;
      sceneRef.current?.setChordMood(q);
      if (tick.beatInBar === 0 || tick.beatInBar === 2) {
        const moodHex =
          q === 'major' || q === 'maj7'
            ? 0xffc663
            : q === 'minor' || q === 'm7'
              ? 0x4eb8cc
              : 0xf07855;
        sceneRef.current?.pulseSoundwave(moodHex, tick.beatInBar === 0 ? 1.15 : 0.72);
      }

      if (jamSubModeRef.current !== 'exercise') return;

      const ex = getJamExerciseById(activeExIdRef.current);
      if (ex.steps.length === 0) return;

      const subSteps = ex.stepsPerBar === 8 ? 2 : 1;
      const beatMs = Math.round(60000 / jamBpmRef.current);
      const stepDurationMs = Math.round(beatMs / subSteps);
      const rawStepBase = (tick.barIndex * 4 + tick.beatInBar) * subSteps;
      const stepIdx0 = rawStepBase % ex.steps.length;

      triggerExerciseStep(ex, stepIdx0, stepDurationMs);

      if (subSteps === 2) {
        const stepIdx1 = (stepIdx0 + 1) % ex.steps.length;
        subBeatTimerRef.current = globalThis.setTimeout(() => {
          triggerExerciseStep(ex, stepIdx1, stepDurationMs);
        }, stepDurationMs);
      }
    },
    [clearJamSubBeat, triggerExerciseStep],
  );

  const auditionJamNote = useCallback((stringIndex: number, fret: number) => {
    if (jamLeadToneRef.current === 'electric') {
      electricLeadSynth.playNote(stringIndex, fret, { durationMs: 650, velocity: 0.9 });
    } else {
      acousticSynth.pluck(stringIndex, fret, 0.9, 100 + stringIndex);
    }
    sceneRef.current?.vibrateString(stringIndex, fret);
  }, []);

  const toggleJamLoop = useCallback(() => {
    if (jamLoopPlaying) {
      stopJamLoop();
      return;
    }
    setJamLoopPlaying(true);
    setJamBarsDone(0);
    lastBarRef.current = -1;
    backingLoop.start({
      presetId: jamPresetId,
      bpm: jamBpm,
      countIn: true,
      style: jamStyle,
      rhythmSection: jamRhythmEnabled,
      onTick: handleJamTick,
    });
  }, [handleJamTick, jamBpm, jamLoopPlaying, jamPresetId, jamRhythmEnabled, jamStyle, stopJamLoop]);

  const selectJamPreset = useCallback(
    (presetId: BackingLoopPresetId) => {
      const preset = getBackingPreset(presetId);
      setJamPresetId(presetId);
      setJamBpm(preset.defaultBpm);
      setJamBarsDone(0);
      lastBarRef.current = -1;
      setState((prev) => ({
        ...prev,
        rootPc: preset.keyRootPc,
        pentatonicMode: preset.scaleMode,
      }));
      if (jamLoopPlaying) {
        backingLoop.start({
          presetId,
          bpm: preset.defaultBpm,
          countIn: true,
          style: jamStyle,
          rhythmSection: jamRhythmEnabled,
          onTick: handleJamTick,
        });
      }
    },
    [handleJamTick, jamLoopPlaying, jamRhythmEnabled, jamStyle],
  );

  const applyExerciseConfig = useCallback(
    (exerciseId: string) => {
      const ex = getJamExerciseById(exerciseId);
      const preset = getBackingPreset(ex.presetId);
      setActiveJamExerciseId(ex.id);
      setJamPresetId(ex.presetId);
      setJamBpm(ex.bpm);
      setJamStyle(ex.style);
      setJamPositionLock(ex.positionLock);
      setJamFretWindow(ex.fretWindow);
      setJamLeadTone(ex.leadTone ?? 'acoustic');
      setJamBarsDone(0);
      lastBarRef.current = -1;
      setState((prev) => ({
        ...prev,
        rootPc: preset.keyRootPc,
        pentatonicMode: preset.scaleMode,
        colorTones: ex.colorTones,
      }));
      if (jamLoopPlaying) {
        backingLoop.start({
          presetId: ex.presetId,
          bpm: ex.bpm,
          countIn: true,
          style: ex.style,
          rhythmSection: jamRhythmEnabled,
          onTick: handleJamTick,
        });
      }
    },
    [handleJamTick, jamLoopPlaying, jamRhythmEnabled],
  );

  const toggleJamRhythm = useCallback(() => {
    setJamRhythmEnabled((prev) => {
      const next = !prev;
      if (jamLoopPlaying) {
        backingLoop.setRhythmSection(next);
      }
      return next;
    });
  }, [jamLoopPlaying]);

  const setJamSubMode = useCallback(
    (mode: JamSubMode) => {
      clearJamSubBeat();
      sceneRef.current?.clearTabVfx();
      setJamActiveStepIndex(-1);
      setJamSubModeState(mode);
      if (mode === 'exercise') {
        applyExerciseConfig(activeJamExerciseId);
      }
    },
    [activeJamExerciseId, applyExerciseConfig, clearJamSubBeat],
  );

  const changeJamBpm = useCallback(
    (nextBpm: number) => {
      const clamped = clampBackingBpm(nextBpm);
      setJamBpm(clamped);
      if (jamLoopPlaying) {
        backingLoop.setBpm(clamped);
      }
    },
    [jamLoopPlaying],
  );

  const changeJamStyle = useCallback(
    (style: BackingLoopStyle) => {
      setJamStyle(style);
      if (jamLoopPlaying) {
        backingLoop.setStyle(style);
      }
    },
    [jamLoopPlaying],
  );

  useEffect(() => {
    if (!isJamActive && jamLoopPlaying) {
      stopJamLoop();
    }
  }, [isJamActive, jamLoopPlaying, stopJamLoop]);

  const toNoteInfo = useCallback(
    (stringIndex: number, fret: number): PluckedNoteInfo => {
      const midi = getMidi(stringIndex, fret);
      const pc = getPitchClass(stringIndex, fret);
      return {
        stringIndex,
        fret,
        midi,
        noteNameWithOctave: getNoteNameWithOctave(midi, state.accidentalMode),
        noteName: getNoteName(pc, state.accidentalMode),
        intervalLabel: getIntervalLabel(pc, state.rootPc),
      };
    },
    [state.accidentalMode, state.rootPc],
  );

  const toggleStudioTheme = useCallback(() => {
    setStudioTheme((prev) => (prev === 'loft' ? 'stage' : 'loft'));
  }, []);

  const handleFretClick = useCallback(
    (stringIndex: number, fret: number) => {
      acousticSynth.pluck(stringIndex, fret);
      sceneRef.current?.vibrateString(stringIndex, fret);
      setLastPlucked(toNoteInfo(stringIndex, fret));
    },
    [toNoteInfo],
  );

  const handleFretHover = useCallback(
    (hit: { stringIndex: number; fret: number } | null) => {
      setHoveredInfo(hit ? toNoteInfo(hit.stringIndex, hit.fret) : null);
    },
    [toNoteInfo],
  );

  const getPlayableNotes = useCallback((): PluckEvent[] => {
    if (state.stage === 'voicings') {
      return overlay.markers
        .map((m) => ({ stringIndex: m.stringIndex, fret: m.fret }))
        .sort((a, b) => a.stringIndex - b.stringIndex);
    }
    if (state.stage === 'caged-penta' || state.stage === 'combined') {
      return [...overlay.markers]
        .sort((a, b) => a.midi - b.midi)
        .slice(0, 12)
        .map((m) => ({ stringIndex: m.stringIndex, fret: m.fret }));
    }
    if (state.stage === 'octaves') {
      return [...overlay.markers]
        .sort((a, b) => a.midi - b.midi)
        .map((m) => ({ stringIndex: m.stringIndex, fret: m.fret }));
    }
    // Stage 1: play open strings E-A-D-G-B-E
    return [0, 1, 2, 3, 4, 5].map((s) => ({ stringIndex: s, fret: 0 }));
  }, [overlay.markers, state.stage]);

  const triggerStrum = useCallback(() => {
    const notes = getPlayableNotes();
    const isScaleStage =
      state.stage === 'caged-penta' ||
      state.stage === 'combined' ||
      state.stage === 'octaves';
    acousticSynth.strum(notes, {
      direction: 'down',
      spreadMs: isScaleStage ? 140 : 42,
      onNotePluck: (ev) => {
        sceneRef.current?.vibrateString(ev.stringIndex, ev.fret);
        setLastPlucked(toNoteInfo(ev.stringIndex, ev.fret));
      },
    });
  }, [getPlayableNotes, state.stage, toNoteInfo]);

  const triggerArpeggio = useCallback(() => {
    const notes = getPlayableNotes();
    acousticSynth.arpeggio(notes, {
      stepMs: 210,
      onNotePluck: (ev) => {
        sceneRef.current?.vibrateString(ev.stringIndex, ev.fret);
        setLastPlucked(toNoteInfo(ev.stringIndex, ev.fret));
      },
    });
  }, [getPlayableNotes, toNoteInfo]);

  const setStage = useCallback((stage: LearningStageId) => {
    setState((prev) => {
      const next: LearningState = { ...prev, stage };
      if (stage === 'caged-penta' || stage === 'combined') {
        next.rootPc = prev.stage === 'naturals' ? 9 : prev.rootPc; // Default A minor
      }
      if (stage === 'voicings' && prev.stage === 'naturals') {
        next.rootPc = 0; // Default C
      }
      return next;
    });
  }, []);

  const setCameraPreset = useCallback((cameraPreset: CameraPreset) => {
    savePreferences({ cameraPreset });
    setState((prev) => ({ ...prev, cameraPreset }));
  }, []);

  const setRootPc = useCallback((rootPc: PitchClass) => {
    setState((prev) => ({ ...prev, rootPc }));
  }, []);

  const setQuality = useCallback((quality: ChordQuality) => {
    setState((prev) => ({ ...prev, quality }));
  }, []);

  const setAccidentalMode = useCallback((accidentalMode: AccidentalMode) => {
    savePreferences({ accidentalMode });
    setState((prev) => ({ ...prev, accidentalMode }));
  }, []);

  const setLabelMode = useCallback((labelMode: LabelMode) => {
    savePreferences({ labelMode });
    setState((prev) => ({ ...prev, labelMode }));
  }, []);

  const setFretRange = useCallback((fretRange: FretRangePreset) => {
    setState((prev) => ({ ...prev, fretRange }));
  }, []);

  const setNaturalsOnly = useCallback((naturalsOnly: boolean) => {
    setState((prev) => ({ ...prev, naturalsOnly }));
  }, []);

  const setShowOctaveLinks = useCallback((showOctaveLinks: boolean) => {
    setState((prev) => ({ ...prev, showOctaveLinks }));
  }, []);

  const setVoicingGroup = useCallback((voicingGroup: VoicingGroup) => {
    setState((prev) => ({ ...prev, voicingGroup }));
  }, []);

  const setTriadInversion = useCallback((triadInversion: TriadInversionSelection) => {
    setState((prev) => ({ ...prev, triadInversion }));
  }, []);

  const setTriadStringSet = useCallback((triadStringSet: TriadStringSet) => {
    setState((prev) => ({ ...prev, triadStringSet }));
  }, []);

  const setColorTones = useCallback((colorTones: ColorToneLayer) => {
    setState((prev) => ({ ...prev, colorTones }));
  }, []);

  const setPentatonicMode = useCallback((pentatonicMode: PentatonicScaleMode) => {
    setState((prev) => ({ ...prev, pentatonicMode }));
  }, []);

  const setPentatonicBox = useCallback((pentatonicBox: 'ALL' | PentatonicBox) => {
    setState((prev) => ({ ...prev, pentatonicBox }));
  }, []);

  const setShowCagedOnPenta = useCallback((showCagedOnPenta: boolean) => {
    setState((prev) => ({ ...prev, showCagedOnPenta }));
  }, []);

  const setCombinedMode = useCallback((combinedMode: CombinedMode) => {
    setState((prev) => ({ ...prev, combinedMode }));
  }, []);

  const setShowChordTonesInCombined = useCallback((showChordTonesInCombined: boolean) => {
    setState((prev) => ({ ...prev, showChordTonesInCombined }));
  }, []);

  const toggleHudHidden = useCallback(() => {
    setState((prev) => ({ ...prev, hudHidden: !prev.hudHidden }));
  }, []);

  const handleSceneReady = useCallback((manager: GuitarSceneManager) => {
    sceneRef.current = manager;
  }, []);

  const vibrateString = useCallback((stringIndex: number, fret: number) => {
    sceneRef.current?.vibrateString(stringIndex, fret);
  }, []);

  const applyStringEffect = useCallback(
    (
      stringIndex: number,
      fret: number,
      effect?: { bendSemitones?: number; vibrato?: boolean; muted?: boolean },
    ) => {
      sceneRef.current?.applyStringEffect(stringIndex, fret, effect);
    },
    [],
  );

  const triggerTabBeat = useCallback((payload: TabBeatVfxPayload) => {
    sceneRef.current?.triggerTabBeat(payload);
  }, []);

  const setTabLabelMode = useCallback((mode: TabNoteLabelMode) => {
    sceneRef.current?.setTabLabelMode(mode);
  }, []);

  const clearTabVfx = useCallback(() => {
    sceneRef.current?.clearTabVfx();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === '1') setCameraPreset('pov');
      else if (e.key === '2') setCameraPreset('front');
      else if (e.key === '3') setCameraPreset('studio');
      else if (e.key === 'h' || e.key === 'H') toggleHudHidden();
      else if (e.code === 'Space') {
        if (isJamActive) {
          e.preventDefault();
          toggleJamLoop();
        } else if (isLookupActive) {
          e.preventDefault();
          triggerStrum();
        } else {
          onSpaceOverride?.();
        }
      } else if (isJamActive && e.key === 'ArrowUp') {
        e.preventDefault();
        changeJamBpm(jamBpm + 5);
      } else if (isJamActive && e.key === 'ArrowDown') {
        e.preventDefault();
        changeJamBpm(jamBpm - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    changeJamBpm,
    isJamActive,
    isLookupActive,
    jamBpm,
    onSpaceOverride,
    setCameraPreset,
    toggleHudHidden,
    toggleJamLoop,
    triggerStrum,
  ]);

  return {
    state,
    overlay,
    theoryTip,
    lastPlucked,
    hoveredInfo,
    handleFretClick,
    handleFretHover,
    handleSceneReady,
    vibrateString,
    applyStringEffect,
    triggerTabBeat,
    setTabLabelMode,
    clearTabVfx,
    triggerStrum,
    triggerArpeggio,
    setStage,
    setCameraPreset,
    setRootPc,
    setQuality,
    setAccidentalMode,
    setLabelMode,
    setFretRange,
    setNaturalsOnly,
    setShowOctaveLinks,
    setVoicingGroup,
    setTriadInversion,
    setTriadStringSet,
    setPentatonicMode,
    setPentatonicBox,
    setShowCagedOnPenta,
    setCombinedMode,
    setShowChordTonesInCombined,
    setColorTones,
    toggleHudHidden,
    jamSubMode,
    activeJamExerciseId,
    jamLoopPlaying,
    jamPresetId,
    jamBpm,
    jamStyle,
    jamPositionLock,
    jamFretWindow,
    jamTick,
    jamBarsDone,
    jamActiveStepIndex,
    jamLeadAudioEnabled,
    jamLeadTone,
    jamRhythmEnabled,
    studioTheme,
    toggleStudioTheme,
    setJamSubMode,
    selectJamExercise: applyExerciseConfig,
    toggleJamLoop,
    selectJamPreset,
    changeJamBpm,
    changeJamStyle,
    setJamPositionLock,
    setJamFretWindow,
    setJamLeadAudioEnabled,
    setJamLeadTone,
    toggleJamRhythm,
    auditionJamNote,
  };
}
