import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  acousticSynth,
  backingLoop,
  clampBackingBpm,
  micPitchDetector,
  type BackingTickEvent,
  type YinPitchResult,
} from '@/features/acoustic-audio';
import {
  getNoteName,
  getPitchClass,
  solveFretboardOverlay,
  solveJamOverlay,
} from '@/features/music-theory';
import {
  cellKey,
  generateEarToFretboardQuestion,
  generateFindNoteQuestion,
  generateGuideToneDrillQuestion,
  generateIntervalHuntQuestion,
  generateNameNoteQuestion,
  generateOctaveHuntQuestion,
  getDailyReviewCells,
  loadHeatmap,
  recordAttempt,
  saveHeatmap,
  solveQuizOverlay,
  type HeatmapData,
  type QuizFeedback,
  type QuizQuestion,
  type QuizSettings,
} from '@/features/practice-quiz';
import { STRING_LABELS } from '@/shared';
import type {
  CameraPreset,
  FretboardOverlay,
  LearningState,
  PitchClass,
} from '@/shared';
import { ALL_LESSONS, getLessonById, getUnitById } from '../data/curriculumData';
import type {
  LessonDef,
  LessonDrillConfig,
  LessonStepKind,
  PracticeInputMode,
} from '../types';
import {
  completeLesson,
  getPathSummary,
  loadLearningProgress,
  passUnitSkipTest,
  saveLearningProgress,
} from '../utils/progressStorage';

type SessionMode =
  | { kind: 'lesson'; lesson: LessonDef }
  | { kind: 'daily-review'; title: string; drill: LessonDrillConfig; cells: Array<{ stringIndex: number; fret: number }> }
  | { kind: 'skip-test'; unitId: number; title: string; drill: LessonDrillConfig };

const BASE_LEARNING_STATE: LearningState = {
  stage: 'naturals',
  rootPc: 9,
  quality: 'minor',
  accidentalMode: 'sharp',
  labelMode: 'note',
  cameraPreset: 'pov',
  fretRange: '0-5',
  naturalsOnly: true,
  showOctaveLinks: false,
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

function buildQuestionForDrill(
  drill: LessonDrillConfig,
  heatmap: HeatmapData,
  reviewCells?: Array<{ stringIndex: number; fret: number }>,
  questionIndex: number = 0,
  prevQuestion?: QuizQuestion,
): QuizQuestion {
  const settings: QuizSettings = {
    level: drill.kind,
    fretPreset: drill.fretPreset,
    enabledStrings: drill.enabledStrings,
    naturalsOnly: drill.naturalsOnly,
    accidentalMode: 'sharp',
  };

  if (reviewCells && reviewCells.length > 0) {
    const cell = reviewCells[questionIndex % reviewCells.length];
    const pc = getPitchClass(cell.stringIndex, cell.fret);
    return {
      kind: 'find-note',
      targetString: cell.stringIndex,
      targetFret: cell.fret,
      targetPc: pc,
      targetName: getNoteName(pc, 'sharp'),
    };
  }

  switch (drill.kind) {
    case 'find-note': {
      const prevKey =
        prevQuestion?.kind === 'find-note'
          ? cellKey(prevQuestion.targetString, prevQuestion.targetFret)
          : undefined;
      return generateFindNoteQuestion(settings, heatmap, prevKey);
    }
    case 'name-note': {
      const prevKey =
        prevQuestion?.kind === 'name-note'
          ? cellKey(prevQuestion.targetString, prevQuestion.targetFret)
          : undefined;
      return generateNameNoteQuestion(settings, heatmap, prevKey);
    }
    case 'octave-hunt': {
      const prevPc =
        prevQuestion?.kind === 'octave-hunt' ? prevQuestion.targetPc : undefined;
      return generateOctaveHuntQuestion(settings, heatmap, prevPc);
    }
    case 'interval-hunt': {
      const prevKey =
        prevQuestion?.kind === 'interval-hunt'
          ? cellKey(prevQuestion.rootString, prevQuestion.rootFret)
          : undefined;
      return generateIntervalHuntQuestion({
        fretWindow: drill.fretWindow,
        rootStrings: drill.enabledStrings,
        intervals: drill.intervals,
        prevKey,
      });
    }
    case 'ear-to-fretboard': {
      const prevKey =
        prevQuestion?.kind === 'ear-to-fretboard'
          ? cellKey(prevQuestion.targetString, prevQuestion.targetFret)
          : undefined;
      return generateEarToFretboardQuestion({
        keyRootPc: drill.keyRootPc,
        scaleMode: drill.scaleMode,
        fretWindow: drill.fretWindow,
        extraIntervals: drill.extraIntervals,
        prevKey,
      });
    }
    case 'guide-tone-drill': {
      const prevChordLabel =
        prevQuestion?.kind === 'guide-tone-drill' ? prevQuestion.chordLabel : undefined;
      return generateGuideToneDrillQuestion({
        fretWindow: drill.fretWindow,
        chords: drill.chords,
        timeLimitMs: drill.timeLimitMs,
        prevChordLabel,
      });
    }
  }
}

function playQuestionAudio(
  question: QuizQuestion,
  vibrateString?: (s: number, f: number) => void,
): void {
  if (question.kind === 'find-note' || question.kind === 'name-note') {
    acousticSynth.pluck(question.targetString, question.targetFret);
    vibrateString?.(question.targetString, question.targetFret);
  } else if (question.kind === 'octave-hunt') {
    acousticSynth.pluck(question.anchorString, question.anchorFret);
    vibrateString?.(question.anchorString, question.anchorFret);
  } else if (question.kind === 'interval-hunt') {
    acousticSynth.pluck(question.rootString, question.rootFret);
    vibrateString?.(question.rootString, question.rootFret);
  } else if (question.kind === 'ear-to-fretboard') {
    const rootNote = question.boxPositions.find(
      (p) => getPitchClass(p.stringIndex, p.fret) === question.keyRootPc,
    );
    if (rootNote) {
      acousticSynth.pluck(rootNote.stringIndex, rootNote.fret, 0.72);
    }
    globalThis.setTimeout(() => {
      acousticSynth.pluck(question.targetString, question.targetFret, 0.9);
      vibrateString?.(question.targetString, question.targetFret);
    }, 260);
  } else if (question.kind === 'guide-tone-drill') {
    const first = question.validTargets[0];
    if (first) {
      acousticSynth.pluck(first.stringIndex, first.fret);
      vibrateString?.(first.stringIndex, first.fret);
    }
  }
}

export function useLearningPath(options: {
  isActive: boolean;
  onVibrateString?: (stringIndex: number, fret: number) => void;
  onForceCameraPreset?: (preset: CameraPreset) => void;
}) {
  const { isActive, onVibrateString, onForceCameraPreset } = options;
  const [progress, setProgress] = useState(() => loadLearningProgress());
  const [heatmap, setHeatmap] = useState<HeatmapData>(() => loadHeatmap());
  const [session, setSession] = useState<SessionMode | null>(null);
  const [step, setStep] = useState<LessonStepKind>('concept');

  // Drill states
  const [questionIndex, setQuestionIndex] = useState(0);
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [feedback, setFeedback] = useState<QuizFeedback>(null);
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [drillResults, setDrillResults] = useState<Array<{ correct: boolean; ms: number }>>([]);
  const [handsFreePaused, setHandsFreePaused] = useState(false);
  const [handsFreeCountdown, setHandsFreeCountdown] = useState<number>(3);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micLiveNote, setMicLiveNote] = useState<string | null>(null);
  const questionStartRef = useRef<number>(Date.now());
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Jam states
  const [jamPlaying, setJamPlaying] = useState(false);
  const [jamBpm, setJamBpm] = useState(78);
  const [jamTick, setJamTick] = useState<BackingTickEvent | null>(null);
  const [jamBarsDone, setJamBarsDone] = useState(0);

  const summary = useMemo(() => getPathSummary(progress), [progress]);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      globalThis.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  const stopAllAudio = useCallback(() => {
    clearAdvanceTimer();
    backingLoop.stop();
    micPitchDetector.stop();
    acousticSynth.clearScheduled();
    setJamPlaying(false);
    setJamTick(null);
    setMicActive(false);
    setMicLiveNote(null);
  }, [clearAdvanceTimer]);

  // Stop audio when leaving tab
  useEffect(() => {
    if (!isActive) {
      stopAllAudio();
    }
  }, [isActive, stopAllAudio]);

  useEffect(() => {
    return () => stopAllAudio();
  }, [stopAllAudio]);

  const setInputMode = useCallback(
    (inputMode: PracticeInputMode) => {
      setProgress((prev) => {
        const next = { ...prev, inputMode };
        saveLearningProgress(next);
        return next;
      });
      if (inputMode !== 'mic') {
        micPitchDetector.stop();
        setMicActive(false);
        setMicError(null);
        setMicLiveNote(null);
      }
      if (inputMode === 'real-guitar' || inputMode === 'mic') {
        onForceCameraPreset?.('pov');
      }
    },
    [onForceCameraPreset],
  );

  const setHandsFreeSeconds = useCallback((seconds: number) => {
    const clamped = Math.max(2, Math.min(5, Math.round(seconds)));
    setProgress((prev) => {
      const next = { ...prev, handsFreeSeconds: clamped };
      saveLearningProgress(next);
      return next;
    });
    setHandsFreeCountdown(clamped);
  }, []);

  const startDrillPhase = useCallback(
    (targetSession: SessionMode, currentHeatmap: HeatmapData) => {
      clearAdvanceTimer();
      const drill =
        targetSession.kind === 'lesson' ? targetSession.lesson.drill : targetSession.drill;
      const reviewCells =
        targetSession.kind === 'daily-review' ? targetSession.cells : undefined;
      const firstQ = buildQuestionForDrill(drill, currentHeatmap, reviewCells, 0);
      setQuestionIndex(0);
      setQuestion(firstQ);
      setFeedback(null);
      setRevealAnswer(false);
      setDrillResults([]);
      setHandsFreePaused(false);
      setHandsFreeCountdown(progress.handsFreeSeconds);
      questionStartRef.current = Date.now();
      setStep('drill');

      if (
        firstQ.kind === 'name-note' ||
        firstQ.kind === 'ear-to-fretboard' ||
        firstQ.kind === 'interval-hunt'
      ) {
        playQuestionAudio(firstQ, onVibrateString);
      }
    },
    [clearAdvanceTimer, onVibrateString, progress.handsFreeSeconds],
  );

  const startLesson = useCallback(
    (lessonId: string) => {
      const lesson = getLessonById(lessonId);
      if (!lesson) return;
      stopAllAudio();
      const nextSession: SessionMode = { kind: 'lesson', lesson };
      setSession(nextSession);
      setStep('concept');
      setJamBpm(lesson.jam.bpm);
      setJamBarsDone(0);
      if (progress.inputMode === 'real-guitar' || progress.inputMode === 'mic') {
        onForceCameraPreset?.('pov');
      }
    },
    [onForceCameraPreset, progress.inputMode, stopAllAudio],
  );

  const startDailyReview = useCallback(() => {
    stopAllAudio();
    const cells = getDailyReviewCells(heatmap, 7);
    const drill: LessonDrillConfig = {
      kind: 'find-note',
      questionCount: cells.length,
      passAccuracy: 0.75,
      fretPreset: '0-12',
      enabledStrings: [0, 1, 2, 3, 4, 5],
      naturalsOnly: false,
      instruction: 'Ôn lại những ô phím yếu nhất hoặc đã lâu chưa luyện.',
    };
    const nextSession: SessionMode = {
      kind: 'daily-review',
      title: 'Ôn nhanh 3 phút (Spaced Repetition)',
      drill,
      cells,
    };
    setSession(nextSession);
    startDrillPhase(nextSession, heatmap);
  }, [heatmap, startDrillPhase, stopAllAudio]);

  const startUnitSkipTest = useCallback(
    (unitId: number) => {
      const unit = getUnitById(unitId);
      if (!unit) return;
      stopAllAudio();
      const nextSession: SessionMode = {
        kind: 'skip-test',
        unitId,
        title: unit.skipTestTitle,
        drill: unit.skipTestDrill,
      };
      setSession(nextSession);
      startDrillPhase(nextSession, heatmap);
    },
    [heatmap, startDrillPhase, stopAllAudio],
  );

  const exitSession = useCallback(() => {
    stopAllAudio();
    setSession(null);
    setQuestion(null);
    setFeedback(null);
  }, [stopAllAudio]);

  const finishDrillToNext = useCallback(
    (finalResults: Array<{ correct: boolean; ms: number }>) => {
      if (!session) return;
      const drill = session.kind === 'lesson' ? session.lesson.drill : session.drill;
      const correctCount = finalResults.filter((r) => r.correct).length;
      const accuracy = finalResults.length > 0 ? correctCount / finalResults.length : 1;
      const avgMs =
        finalResults.length > 0
          ? Math.round(finalResults.reduce((s, r) => s + r.ms, 0) / finalResults.length)
          : null;
      const passedSpeed = !drill.maxAvgMs || avgMs === null || avgMs <= drill.maxAvgMs;
      const passed = accuracy >= drill.passAccuracy && passedSpeed;

      if (session.kind === 'lesson') {
        setStep('constraint-jam');
        setJamBpm(session.lesson.jam.bpm);
        setJamBarsDone(0);
      } else if (session.kind === 'skip-test') {
        if (passed) {
          setProgress((prev) => {
            const next = passUnitSkipTest(prev, session.unitId);
            saveLearningProgress(next);
            return next;
          });
        }
        setStep('summary');
      } else {
        setStep('summary');
      }
    },
    [session],
  );

  const advanceDrillQuestion = useCallback(
    (currentResults: Array<{ correct: boolean; ms: number }>, latestHeatmap: HeatmapData) => {
      if (!session) return;
      const drill = session.kind === 'lesson' ? session.lesson.drill : session.drill;
      const nextIdx = questionIndex + 1;
      if (nextIdx >= drill.questionCount) {
        finishDrillToNext(currentResults);
        return;
      }
      const reviewCells = session.kind === 'daily-review' ? session.cells : undefined;
      const nextQ = buildQuestionForDrill(
        drill,
        latestHeatmap,
        reviewCells,
        nextIdx,
        question ?? undefined,
      );
      setQuestionIndex(nextIdx);
      setQuestion(nextQ);
      setFeedback(null);
      setRevealAnswer(false);
      setHandsFreeCountdown(progress.handsFreeSeconds);
      questionStartRef.current = Date.now();
      if (
        nextQ.kind === 'name-note' ||
        nextQ.kind === 'ear-to-fretboard' ||
        nextQ.kind === 'interval-hunt'
      ) {
        playQuestionAudio(nextQ, onVibrateString);
      }
    },
    [
      finishDrillToNext,
      onVibrateString,
      progress.handsFreeSeconds,
      question,
      questionIndex,
      session,
    ],
  );

  // Hands-free Flashcard timer in 'real-guitar' mode
  useEffect(() => {
    if (
      !isActive ||
      !session ||
      step !== 'drill' ||
      progress.inputMode !== 'real-guitar' ||
      handsFreePaused ||
      !question ||
      revealAnswer
    ) {
      return;
    }

    const timer = globalThis.setInterval(() => {
      setHandsFreeCountdown((prev) => {
        if (prev <= 1) {
          globalThis.clearInterval(timer);
          setRevealAnswer(true);
          playQuestionAudio(question, onVibrateString);
          const nextResults = [
            ...drillResults,
            { correct: true, ms: progress.handsFreeSeconds * 1000 },
          ];
          setDrillResults(nextResults);
          advanceTimerRef.current = globalThis.setTimeout(() => {
            advanceDrillQuestion(nextResults, heatmap);
          }, 1500);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => globalThis.clearInterval(timer);
  }, [
    advanceDrillQuestion,
    drillResults,
    handsFreePaused,
    heatmap,
    isActive,
    onVibrateString,
    progress.handsFreeSeconds,
    progress.inputMode,
    question,
    revealAnswer,
    session,
    step,
  ]);

  const handleToggleJamLoop = useCallback(() => {
    if (!session || session.kind !== 'lesson') return;
    if (jamPlaying) {
      backingLoop.stop();
      setJamPlaying(false);
      setJamTick(null);
      return;
    }

    setJamPlaying(true);
    setJamBarsDone(0);
    let lastBar = -1;
    backingLoop.start({
      presetId: session.lesson.jam.presetId,
      bpm: jamBpm,
      countIn: progress.inputMode === 'real-guitar' || progress.inputMode === 'mic',
      style: session.lesson.jam.style,
      onTick: (tick) => {
        setJamTick(tick);
        if (!tick.isCountIn && tick.beatInBar === 0 && tick.barIndex !== lastBar) {
          lastBar = tick.barIndex;
          setJamBarsDone((b) => b + 1);
        }
      },
    });
  }, [jamBpm, jamPlaying, progress.inputMode, session]);

  const handleChangeJamBpm = useCallback(
    (nextBpm: number) => {
      const clamped = clampBackingBpm(nextBpm);
      setJamBpm(clamped);
      if (jamPlaying) {
        backingLoop.setBpm(clamped);
      }
    },
    [jamPlaying],
  );

  const finishLessonToSummary = useCallback(() => {
    stopAllAudio();
    if (!session) return;
    if (session.kind === 'lesson') {
      const drill = session.lesson.drill;
      const correctCount = drillResults.filter((r) => r.correct).length;
      const accuracy = drillResults.length > 0 ? correctCount / drillResults.length : 1;
      const avgMs =
        drillResults.length > 0
          ? Math.round(drillResults.reduce((s, r) => s + r.ms, 0) / drillResults.length)
          : null;
      const passedSpeed = !drill.maxAvgMs || avgMs === null || avgMs <= drill.maxAvgMs;
      const passed = accuracy >= drill.passAccuracy && passedSpeed;

      setProgress((prev) => {
        const next = completeLesson(prev, session.lesson.id, accuracy, avgMs, passed);
        saveLearningProgress(next);
        return next;
      });
    }
    setStep('summary');
  }, [drillResults, session, stopAllAudio]);

  const playConceptSample = useCallback(() => {
    if (!session || session.kind !== 'lesson') return;
    const conceptOverlay = solveFretboardOverlay({
      ...BASE_LEARNING_STATE,
      ...session.lesson.concept.overlayState,
    });
    const notes = [...conceptOverlay.markers]
      .sort((a, b) => a.midi - b.midi)
      .slice(0, 8)
      .map((m) => ({ stringIndex: m.stringIndex, fret: m.fret }));
    acousticSynth.strum(notes, {
      direction: 'down',
      spreadMs: 130,
      onNotePluck: (ev) => onVibrateString?.(ev.stringIndex, ev.fret),
    });
  }, [onVibrateString, session]);

  const handleFretClick = useCallback(
    (stringIndex: number, fret: number) => {
      acousticSynth.pluck(stringIndex, fret);
      onVibrateString?.(stringIndex, fret);

      if (!session || step !== 'drill' || !question) return;
      if (progress.inputMode === 'real-guitar' || progress.inputMode === 'mic') return;
      if (feedback?.type === 'correct') return;

      const reactionMs = Date.now() - questionStartRef.current;
      let isCorrect = false;
      let targetStr = stringIndex;
      let targetFr = fret;
      let message = '';

      if (question.kind === 'find-note') {
        isCorrect = stringIndex === question.targetString && fret === question.targetFret;
        targetStr = question.targetString;
        targetFr = question.targetFret;
        message = isCorrect
          ? `Chính xác! ${question.targetName} (Dây ${STRING_LABELS[stringIndex]} · Ngăn ${fret})`
          : `Chưa đúng. Tìm ${question.targetName} trên dây ${STRING_LABELS[question.targetString]}!`;
      } else if (question.kind === 'octave-hunt') {
        if (stringIndex === question.anchorString && fret === question.anchorFret) return;
        const clickedKey = cellKey(stringIndex, fret);
        if (question.foundKeys.includes(clickedKey)) return;
        const pc = getPitchClass(stringIndex, fret);
        if (pc === question.targetPc) {
          const nextFound = [...question.foundKeys, clickedKey];
          const updatedQ: QuizQuestion = { ...question, foundKeys: nextFound };
          setQuestion(updatedQ);
          const nextH = recordAttempt(heatmap, stringIndex, fret, true, reactionMs);
          setHeatmap(nextH);
          saveHeatmap(nextH);
          if (nextFound.length >= question.targetGoal) {
            const nextResults = [...drillResults, { correct: true, ms: reactionMs }];
            setDrillResults(nextResults);
            setFeedback({
              type: 'correct',
              message: `Hoàn thành! Đủ ${question.targetGoal} vị trí nốt ${question.targetName}.`,
            });
            advanceTimerRef.current = globalThis.setTimeout(() => {
              advanceDrillQuestion(nextResults, nextH);
            }, 650);
          }
          return;
        } else {
          const nextH = recordAttempt(heatmap, stringIndex, fret, false, reactionMs);
          setHeatmap(nextH);
          saveHeatmap(nextH);
          setFeedback({
            type: 'wrong',
            message: `Ô đó chưa phải nốt ${question.targetName}.`,
            stringIndex,
            fret,
          });
          return;
        }
      } else if (question.kind === 'interval-hunt') {
        isCorrect = question.validTargets.some(
          (t) => t.stringIndex === stringIndex && t.fret === fret,
        );
        targetStr = question.validTargets[0]?.stringIndex ?? stringIndex;
        targetFr = question.validTargets[0]?.fret ?? fret;
        message = isCorrect
          ? `Chuẩn xác! Quãng ${question.targetIntervalLabel} (${question.targetName}).`
          : `Chưa trúng quãng ${question.targetIntervalLabel} (${question.targetName}).`;
      } else if (question.kind === 'ear-to-fretboard') {
        isCorrect = stringIndex === question.targetString && fret === question.targetFret;
        targetStr = question.targetString;
        targetFr = question.targetFret;
        message = isCorrect
          ? `Tai tốt! Đúng nốt ${question.targetName} (${question.targetIntervalLabel}).`
          : `Lệch rồi, nghe lại và thử gần vị trí ${question.targetIntervalLabel} nhé.`;
      } else if (question.kind === 'guide-tone-drill') {
        isCorrect = question.validTargets.some(
          (t) => t.stringIndex === stringIndex && t.fret === fret,
        );
        targetStr = question.validTargets[0]?.stringIndex ?? stringIndex;
        targetFr = question.validTargets[0]?.fret ?? fret;
        message = isCorrect
          ? `Chuẩn Guide Tone! Bậc ${question.targetIntervalLabel} (${question.targetName}) của ${question.chordLabel}.`
          : `Tìm bậc ${question.targetIntervalLabel} (${question.targetName}) của ${question.chordLabel} trong vùng ngăn ${question.fretWindow[0]}–${question.fretWindow[1]}.`;
      } else {
        return;
      }

      const nextHeatmap = recordAttempt(heatmap, targetStr, targetFr, isCorrect, reactionMs);
      setHeatmap(nextHeatmap);
      saveHeatmap(nextHeatmap);

      if (isCorrect) {
        const nextResults = [...drillResults, { correct: true, ms: reactionMs }];
        setDrillResults(nextResults);
        setFeedback({ type: 'correct', message, stringIndex, fret });
        advanceTimerRef.current = globalThis.setTimeout(() => {
          advanceDrillQuestion(nextResults, nextHeatmap);
        }, 620);
      } else {
        setFeedback({ type: 'wrong', message, stringIndex, fret });
      }
    },
    [
      advanceDrillQuestion,
      drillResults,
      feedback?.type,
      heatmap,
      onVibrateString,
      progress.inputMode,
      question,
      session,
      step,
    ],
  );

  const handleAnswerPitchClass = useCallback(
    (pc: PitchClass) => {
      if (!session || step !== 'drill' || question?.kind !== 'name-note') return;
      if (feedback?.type === 'correct') return;

      const reactionMs = Date.now() - questionStartRef.current;
      const isCorrect = pc === question.targetPc;
      const nextHeatmap = recordAttempt(
        heatmap,
        question.targetString,
        question.targetFret,
        isCorrect,
        reactionMs,
      );
      setHeatmap(nextHeatmap);
      saveHeatmap(nextHeatmap);

      if (isCorrect) {
        const nextResults = [...drillResults, { correct: true, ms: reactionMs }];
        setDrillResults(nextResults);
        setFeedback({ type: 'correct', message: `Chuẩn! Đó là ${question.targetName}.` });
        advanceTimerRef.current = globalThis.setTimeout(() => {
          advanceDrillQuestion(nextResults, nextHeatmap);
        }, 600);
      } else {
        setFeedback({ type: 'wrong', message: 'Chưa đúng, nghe lại cao độ nhé.' });
      }
    },
    [
      advanceDrillQuestion,
      drillResults,
      feedback?.type,
      heatmap,
      question,
      session,
      step,
    ],
  );

  const skipDrillQuestion = useCallback(() => {
    if (!session || step !== 'drill') return;
    clearAdvanceTimer();
    const nextResults = [...drillResults, { correct: false, ms: Date.now() - questionStartRef.current }];
    setDrillResults(nextResults);
    advanceDrillQuestion(nextResults, heatmap);
  }, [advanceDrillQuestion, clearAdvanceTimer, drillResults, heatmap, session, step]);

  const handleMicStableNote = useCallback(
    (result: YinPitchResult) => {
      if (!session || step !== 'drill' || !question || feedback?.type === 'correct') {
        return;
      }
      const detectedPc = result.pitchClass;
      const detectedName = getNoteName(detectedPc, 'sharp');
      const reactionMs = Date.now() - questionStartRef.current;

      let targetPc: PitchClass;
      let recordStr = 0;
      let recordFret = 0;
      let successMsg = '';
      let failMsg = '';

      if (question.kind === 'find-note' || question.kind === 'name-note') {
        targetPc = question.targetPc;
        recordStr = question.targetString;
        recordFret = question.targetFret;
        successMsg = `Mic nhận chuẩn! Nốt ${question.targetName}`;
        failMsg = `Mic nghe ra ${detectedName}, mục tiêu là ${question.targetName}.`;
      } else if (question.kind === 'octave-hunt') {
        if (detectedPc === question.targetPc) {
          const remaining = question.requiredTargets.find(
            (t) => !question.foundKeys.includes(cellKey(t.stringIndex, t.fret)),
          );
          if (remaining) {
            const nextFound = [
              ...question.foundKeys,
              cellKey(remaining.stringIndex, remaining.fret),
            ];
            const updatedQ: QuizQuestion = { ...question, foundKeys: nextFound };
            setQuestion(updatedQ);
            const nextH = recordAttempt(
              heatmap,
              remaining.stringIndex,
              remaining.fret,
              true,
              reactionMs,
            );
            setHeatmap(nextH);
            saveHeatmap(nextH);
            if (nextFound.length >= question.targetGoal) {
              const nextResults = [...drillResults, { correct: true, ms: reactionMs }];
              setDrillResults(nextResults);
              setFeedback({
                type: 'correct',
                message: `Mic nhận đủ ${question.targetGoal} lần nốt ${question.targetName}!`,
              });
              advanceTimerRef.current = globalThis.setTimeout(() => {
                advanceDrillQuestion(nextResults, nextH);
              }, 650);
            } else {
              setFeedback({
                type: 'correct',
                message: `Đúng ${question.targetName} (${nextFound.length}/${question.targetGoal}) — gảy thêm ở dây khác!`,
              });
            }
          }
          return;
        }
        setFeedback({
          type: 'wrong',
          message: `Mic nghe ra ${detectedName}, hãy gảy nốt ${question.targetName}.`,
        });
        return;
      } else if (question.kind === 'interval-hunt') {
        targetPc = question.targetPc;
        recordStr = question.validTargets[0]?.stringIndex ?? question.rootString;
        recordFret = question.validTargets[0]?.fret ?? question.rootFret;
        successMsg = `Mic chuẩn xác! Quãng ${question.targetIntervalLabel} (${question.targetName})`;
        failMsg = `Mic nghe ra ${detectedName}, cần quãng ${question.targetIntervalLabel} (${question.targetName}).`;
      } else if (question.kind === 'ear-to-fretboard') {
        targetPc = question.targetPc;
        recordStr = question.targetString;
        recordFret = question.targetFret;
        successMsg = `Mic tai chuẩn! Đúng nốt ${question.targetName}`;
        failMsg = `Mic nghe ra ${detectedName}, thử lại nốt ${question.targetName}.`;
      } else if (question.kind === 'guide-tone-drill') {
        targetPc = question.targetPc;
        recordStr = question.validTargets[0]?.stringIndex ?? 0;
        recordFret = question.validTargets[0]?.fret ?? 5;
        successMsg = `Chuẩn Guide Tone! Bậc ${question.targetIntervalLabel} (${question.targetName})`;
        failMsg = `Mic nghe ra ${detectedName}, mục tiêu bậc ${question.targetIntervalLabel} (${question.targetName}).`;
      } else {
        return;
      }

      const isCorrect = detectedPc === targetPc;
      const nextH = recordAttempt(heatmap, recordStr, recordFret, isCorrect, reactionMs);
      setHeatmap(nextH);
      saveHeatmap(nextH);

      if (isCorrect) {
        const nextResults = [...drillResults, { correct: true, ms: reactionMs }];
        setDrillResults(nextResults);
        setFeedback({ type: 'correct', message: successMsg, stringIndex: recordStr, fret: recordFret });
        advanceTimerRef.current = globalThis.setTimeout(() => {
          advanceDrillQuestion(nextResults, nextH);
        }, 650);
      } else {
        setFeedback({ type: 'wrong', message: failMsg });
      }
    },
    [advanceDrillQuestion, drillResults, feedback?.type, heatmap, question, session, step],
  );

  const micStableRef = useRef(handleMicStableNote);
  micStableRef.current = handleMicStableNote;

  // Manage Mic pitch detector lifecycle: strictly enabled ONLY during monophonic Drill when inputMode === 'mic'
  useEffect(() => {
    const shouldListen =
      isActive && Boolean(session) && step === 'drill' && progress.inputMode === 'mic';
    if (!shouldListen) {
      micPitchDetector.stop();
      setMicActive(false);
      setMicLiveNote(null);
      return;
    }

    let cancelled = false;
    setMicError(null);
    void micPitchDetector
      .start({
        stabilityMs: 100,
        cooldownMs: 650,
        onPitch: (res) => {
          if (cancelled) return;
          setMicLiveNote(
            res ? `${getNoteName(res.pitchClass, 'sharp')} (${Math.round(res.freq)}Hz)` : null,
          );
        },
        onStableNote: (res) => {
          if (cancelled) return;
          micStableRef.current(res);
        },
        onError: (msg) => {
          if (cancelled) return;
          setMicActive(false);
          setMicError(msg);
        },
      })
      .then((ok) => {
        if (!cancelled) setMicActive(ok);
      });

    return () => {
      cancelled = true;
      micPitchDetector.stop();
      setMicActive(false);
      setMicLiveNote(null);
    };
  }, [isActive, progress.inputMode, session, step]);

  // Unified keyboard shortcuts: Space, R, ArrowUp/ArrowDown
  useEffect(() => {
    if (!isActive || !session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'Escape' || e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        exitSession();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (step === 'concept') {
          startDrillPhase(session, heatmap);
        } else if (step === 'drill') {
          if (progress.inputMode === 'real-guitar') {
            setHandsFreePaused((p) => !p);
          } else {
            skipDrillQuestion();
          }
        } else if (step === 'constraint-jam') {
          handleToggleJamLoop();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (step === 'concept') playConceptSample();
        else if (step === 'drill' && question) playQuestionAudio(question, onVibrateString);
      } else if (step === 'constraint-jam' && e.key === 'ArrowUp') {
        e.preventDefault();
        handleChangeJamBpm(jamBpm + 5);
      } else if (step === 'constraint-jam' && e.key === 'ArrowDown') {
        e.preventDefault();
        handleChangeJamBpm(jamBpm - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    exitSession,
    handleChangeJamBpm,
    handleToggleJamLoop,
    heatmap,
    isActive,
    jamBpm,
    onVibrateString,
    playConceptSample,
    progress.inputMode,
    question,
    session,
    skipDrillQuestion,
    startDrillPhase,
    step,
  ]);

  const overlay: FretboardOverlay = useMemo(() => {
    if (!session) {
      return solveFretboardOverlay({
        ...BASE_LEARNING_STATE,
        stage: 'naturals',
        rootPc: 9,
        fretRange: '0-12',
        naturalsOnly: true,
      });
    }

    if (step === 'concept' && session.kind === 'lesson') {
      return solveFretboardOverlay({
        ...BASE_LEARNING_STATE,
        ...session.lesson.concept.overlayState,
      });
    }

    if (step === 'drill' && question) {
      const drill = session.kind === 'lesson' ? session.lesson.drill : session.drill;
      const settings: QuizSettings = {
        level: drill.kind,
        fretPreset: drill.fretPreset,
        enabledStrings: drill.enabledStrings,
        naturalsOnly: drill.naturalsOnly,
        accidentalMode: 'sharp',
      };
      return solveQuizOverlay(settings, question, feedback, false, heatmap, revealAnswer);
    }

    if (step === 'constraint-jam' && session.kind === 'lesson') {
      const jam = session.lesson.jam;
      return solveJamOverlay({
        keyRootPc: jam.keyRootPc,
        scaleMode: jam.scaleMode,
        colorTones: jam.colorTones,
        activeChord: jamTick && !jamTick.isCountIn ? jamTick.currentChord : null,
        fretWindow: jam.fretWindow,
        accidentalMode: 'sharp',
      });
    }

    return { markers: [], mutedStrings: [], barres: [] };
  }, [feedback, heatmap, jamTick, question, revealAnswer, session, step]);

  const nextLessonId = useMemo(() => {
    if (!session || session.kind !== 'lesson') return null;
    const idx = ALL_LESSONS.findIndex((l) => l.id === session.lesson.id);
    if (idx === -1 || idx + 1 >= ALL_LESSONS.length) return null;
    return ALL_LESSONS[idx + 1].id;
  }, [session]);

  const drillStats = useMemo(() => {
    const total = drillResults.length;
    const correct = drillResults.filter((r) => r.correct).length;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const avgMs =
      total > 0 ? Math.round(drillResults.reduce((s, r) => s + r.ms, 0) / total) : 0;
    const drill = session
      ? session.kind === 'lesson'
        ? session.lesson.drill
        : session.drill
      : null;
    const passedSpeed = !drill?.maxAvgMs || avgMs <= drill.maxAvgMs;
    const passed = drill ? accuracy / 100 >= drill.passAccuracy && passedSpeed : true;
    return { total, correct, accuracy, avgMs, passed };
  }, [drillResults, session]);

  return {
    progress,
    summary,
    session,
    step,
    overlay,
    question,
    questionIndex,
    feedback,
    revealAnswer,
    handsFreePaused,
    handsFreeCountdown,
    micActive,
    micError,
    micLiveNote,
    jamPlaying,
    jamBpm,
    jamTick,
    jamBarsDone,
    drillStats,
    nextLessonId,
    setInputMode,
    setHandsFreeSeconds,
    startLesson,
    startDailyReview,
    startUnitSkipTest,
    exitSession,
    startDrillPhase: () => session && startDrillPhase(session, heatmap),
    advanceToJamStep: () => {
      if (session?.kind === 'lesson') {
        setStep('constraint-jam');
        setJamBpm(session.lesson.jam.bpm);
        setJamBarsDone(0);
      }
    },
    finishLessonToSummary,
    playConceptSample,
    replayDrillAudio: () => question && playQuestionAudio(question, onVibrateString),
    toggleHandsFreePause: () => setHandsFreePaused((p) => !p),
    skipDrillQuestion,
    handleFretClick,
    handleAnswerPitchClass,
    handleToggleJamLoop,
    handleChangeJamBpm,
  };
}
