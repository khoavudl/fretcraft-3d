import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acousticSynth, type PluckEvent } from '@/features/acoustic-audio';
import type { GuitarSceneManager } from '@/features/fretboard-3d';
import {
  getIntervalLabel,
  getMidi,
  getNoteName,
  getNoteNameWithOctave,
  getPitchClass,
  getTheoryTip,
  solveFretboardOverlay,
} from '@/features/music-theory';
import {
  readPreferences,
  savePreferences,
  type AccidentalMode,
  type CameraPreset,
  type ChordQuality,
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
  type TriadInversion,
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
  cagedSelection: 'ALL',
  pentatonicMode: 'minor',
  pentatonicBox: 1,
  showCagedOnPenta: true,
  combinedMode: 'extended',
  showChordTonesInCombined: true,
  hudHidden: false,
};

export function useLearningState(options?: {
  isExploreActive?: boolean;
  onSpaceOverride?: () => void;
}) {
  const isExploreActive = options?.isExploreActive ?? true;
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

  const overlay = useMemo(() => solveFretboardOverlay(state), [state]);
  const theoryTip = useMemo(() => getTheoryTip(state), [state]);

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

  const handleFretClick = useCallback(
    (stringIndex: number, fret: number) => {
      acousticSynth.pluck(stringIndex, fret);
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

  const setTriadInversion = useCallback((triadInversion: TriadInversion) => {
    setState((prev) => ({ ...prev, triadInversion }));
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
        e.preventDefault();
        if (isExploreActive) triggerStrum();
        else onSpaceOverride?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExploreActive, onSpaceOverride, setCameraPreset, toggleHudHidden, triggerStrum]);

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
    setPentatonicMode,
    setPentatonicBox,
    setShowCagedOnPenta,
    setCombinedMode,
    setShowChordTonesInCombined,
    toggleHudHidden,
  };
}
