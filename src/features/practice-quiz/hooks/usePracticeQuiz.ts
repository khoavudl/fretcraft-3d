import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acousticSynth } from '@/features/acoustic-audio';
import { getNoteName, getPitchClass } from '@/features/music-theory';
import { STRING_LABELS } from '@/shared';
import type { PitchClass } from '@/shared';
import { solveQuizOverlay } from '../services/quizOverlaySolver';
import type {
  HeatmapData,
  QuizFeedback,
  QuizFretPreset,
  QuizLevelId,
  QuizQuestion,
  QuizSettings,
  SessionStats,
} from '../types';
import {
  cellKey,
  clearHeatmap,
  loadHeatmap,
  recordAttempt,
  saveHeatmap,
} from '../utils/heatmapStorage';
import {
  generateFindNoteQuestion,
  generateNameNoteQuestion,
  generateOctaveHuntQuestion,
} from '../utils/questionGenerator';

const INITIAL_SETTINGS: QuizSettings = {
  level: 'find-note',
  fretPreset: '0-5',
  enabledStrings: [0, 1], // Start easy: Strings 6 & 5
  naturalsOnly: true,
  accidentalMode: 'sharp',
};

const INITIAL_STATS: SessionStats = {
  total: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  totalReactionMs: 0,
};

const KEY_TO_PITCH_CLASS: Record<string, PitchClass> = {
  c: 0,
  d: 2,
  e: 4,
  f: 5,
  g: 7,
  a: 9,
  b: 11,
};

function createQuestionForSettings(
  settings: QuizSettings,
  heatmap: HeatmapData,
  prevQuestion?: QuizQuestion,
): QuizQuestion {
  if (settings.level === 'name-note') {
    const prevKey =
      prevQuestion?.kind === 'name-note'
        ? cellKey(prevQuestion.targetString, prevQuestion.targetFret)
        : undefined;
    return generateNameNoteQuestion(settings, heatmap, prevKey);
  }
  if (settings.level === 'octave-hunt') {
    const prevPc =
      prevQuestion?.kind === 'octave-hunt' ? prevQuestion.targetPc : undefined;
    return generateOctaveHuntQuestion(settings, heatmap, prevPc);
  }
  const prevKey =
    prevQuestion?.kind === 'find-note'
      ? cellKey(prevQuestion.targetString, prevQuestion.targetFret)
      : undefined;
  return generateFindNoteQuestion(settings, heatmap, prevKey);
}

export function usePracticeQuiz(
  isActive: boolean,
  onVibrateString?: (stringIndex: number, fret: number) => void,
) {
  const [settings, setSettings] = useState<QuizSettings>(INITIAL_SETTINGS);
  const [heatmap, setHeatmap] = useState<HeatmapData>(() => loadHeatmap());
  const [question, setQuestion] = useState<QuizQuestion>(() =>
    createQuestionForSettings(INITIAL_SETTINGS, loadHeatmap()),
  );
  const [feedback, setFeedback] = useState<QuizFeedback>(null);
  const [showHint, setShowHint] = useState(false);
  const [stats, setStats] = useState<SessionStats>(INITIAL_STATS);
  const questionStartRef = useRef<number>(Date.now());
  const advanceTimerRef = useRef<number | null>(null);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAdvanceTimer();
  }, [clearAdvanceTimer]);

  const advanceToNext = useCallback(
    (nextSettings: QuizSettings, nextHeatmap: HeatmapData, prevQ?: QuizQuestion) => {
      clearAdvanceTimer();
      const nextQ = createQuestionForSettings(nextSettings, nextHeatmap, prevQ);
      setQuestion(nextQ);
      setFeedback(null);
      setShowHint(false);
      questionStartRef.current = Date.now();
      return nextQ;
    },
    [clearAdvanceTimer],
  );

  const overlay = useMemo(
    () => solveQuizOverlay(settings, question, feedback, showHint, heatmap),
    [settings, question, feedback, showHint, heatmap],
  );

  const replayQuestionAudio = useCallback(() => {
    if (question.kind === 'name-note') {
      acousticSynth.pluck(question.targetString, question.targetFret);
      onVibrateString?.(question.targetString, question.targetFret);
    } else if (question.kind === 'octave-hunt') {
      acousticSynth.pluck(question.anchorString, question.anchorFret);
      onVibrateString?.(question.anchorString, question.anchorFret);
    } else if (question.kind === 'find-note') {
      acousticSynth.pluck(question.targetString, question.targetFret);
    }
  }, [onVibrateString, question]);

  const handleFretClick = useCallback(
    (stringIndex: number, fret: number) => {
      acousticSynth.pluck(stringIndex, fret);
      onVibrateString?.(stringIndex, fret);

      if (settings.level === 'heatmap' || settings.level === 'name-note') {
        return;
      }

      if (feedback?.type === 'correct') return;

      const reactionMs = Date.now() - questionStartRef.current;

      if (question.kind === 'find-note') {
        const isCorrect =
          stringIndex === question.targetString && fret === question.targetFret;
        const nextHeatmap = recordAttempt(
          heatmap,
          question.targetString,
          question.targetFret,
          isCorrect,
          reactionMs,
        );
        setHeatmap(nextHeatmap);
        saveHeatmap(nextHeatmap);

        setStats((prev) => {
          const streak = isCorrect ? prev.streak + 1 : 0;
          return {
            total: prev.total + 1,
            correct: prev.correct + (isCorrect ? 1 : 0),
            streak,
            bestStreak: Math.max(prev.bestStreak, streak),
            totalReactionMs: prev.totalReactionMs + reactionMs,
          };
        });

        if (isCorrect) {
          setFeedback({
            type: 'correct',
            message: `Chính xác! ${question.targetName} (Dây ${STRING_LABELS[stringIndex]} · Ngăn ${fret})`,
            stringIndex,
            fret,
          });
          advanceTimerRef.current = window.setTimeout(() => {
            advanceToNext(settings, nextHeatmap, question);
          }, 700);
        } else {
          const clickedName = getNoteName(
            getPitchClass(stringIndex, fret),
            settings.accidentalMode,
          );
          setFeedback({
            type: 'wrong',
            message: `Ô đó là ${clickedName} (Dây ${STRING_LABELS[stringIndex]} · Ngăn ${fret}). Tìm ${question.targetName} trên dây ${STRING_LABELS[question.targetString]}!`,
            stringIndex,
            fret,
          });
        }
        return;
      }

      if (question.kind === 'octave-hunt') {
        if (
          stringIndex === question.anchorString &&
          fret === question.anchorFret
        ) {
          return;
        }
        const clickedKey = cellKey(stringIndex, fret);
        if (question.foundKeys.includes(clickedKey)) {
          return;
        }

        const clickedPc = getPitchClass(stringIndex, fret);
        const isMatch = clickedPc === question.targetPc;
        const nextHeatmap = recordAttempt(
          heatmap,
          stringIndex,
          fret,
          isMatch,
          reactionMs,
        );
        setHeatmap(nextHeatmap);
        saveHeatmap(nextHeatmap);

        if (isMatch) {
          const nextFound = [...question.foundKeys, clickedKey];
          const updatedQ: QuizQuestion = { ...question, foundKeys: nextFound };
          setQuestion(updatedQ);

          if (nextFound.length >= question.targetGoal) {
            setStats((prev) => {
              const streak = prev.streak + 1;
              return {
                total: prev.total + 1,
                correct: prev.correct + 1,
                streak,
                bestStreak: Math.max(prev.bestStreak, streak),
                totalReactionMs: prev.totalReactionMs + reactionMs,
              };
            });
            setFeedback({
              type: 'correct',
              message: `Hoàn thành! Đã tìm đủ ${question.targetGoal} vị trí nốt ${question.targetName}.`,
            });
            advanceTimerRef.current = window.setTimeout(() => {
              advanceToNext(settings, nextHeatmap, updatedQ);
            }, 850);
          } else {
            setFeedback(null);
          }
        } else {
          const clickedName = getNoteName(clickedPc, settings.accidentalMode);
          setStats((prev) => ({
            ...prev,
            total: prev.total + 1,
            streak: 0,
            totalReactionMs: prev.totalReactionMs + reactionMs,
          }));
          setFeedback({
            type: 'wrong',
            message: `Ô đó là ${clickedName}, chưa phải nốt ${question.targetName}.`,
            stringIndex,
            fret,
          });
        }
      }
    },
    [
      advanceToNext,
      feedback?.type,
      heatmap,
      onVibrateString,
      question,
      settings,
    ],
  );

  const handleAnswerPitchClass = useCallback(
    (pc: PitchClass) => {
      if (
        settings.level !== 'name-note' ||
        question.kind !== 'name-note' ||
        feedback?.type === 'correct'
      ) {
        return;
      }

      const reactionMs = Date.now() - questionStartRef.current;
      const isCorrect = pc === question.targetPc;

      acousticSynth.pluck(question.targetString, question.targetFret);
      onVibrateString?.(question.targetString, question.targetFret);

      const nextHeatmap = recordAttempt(
        heatmap,
        question.targetString,
        question.targetFret,
        isCorrect,
        reactionMs,
      );
      setHeatmap(nextHeatmap);
      saveHeatmap(nextHeatmap);

      setStats((prev) => {
        const streak = isCorrect ? prev.streak + 1 : 0;
        return {
          total: prev.total + 1,
          correct: prev.correct + (isCorrect ? 1 : 0),
          streak,
          bestStreak: Math.max(prev.bestStreak, streak),
          totalReactionMs: prev.totalReactionMs + reactionMs,
        };
      });

      if (isCorrect) {
        setFeedback({
          type: 'correct',
          message: `Chuẩn! Đó là nốt ${question.targetName}.`,
        });
        advanceTimerRef.current = window.setTimeout(() => {
          advanceToNext(settings, nextHeatmap, question);
        }, 700);
      } else {
        const chosenName = getNoteName(pc, settings.accidentalMode);
        setFeedback({
          type: 'wrong',
          message: `Chưa đúng (${chosenName}). Hãy nghe lại cao độ hoặc đếm từ dây buông!`,
        });
      }
    },
    [advanceToNext, feedback?.type, heatmap, onVibrateString, question, settings],
  );

  // Keyboard shortcuts A-G for Name-Note quiz when quiz mode is active
  useEffect(() => {
    if (!isActive || settings.level !== 'name-note') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.shiftKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }
      const pc = KEY_TO_PITCH_CLASS[e.key.toLowerCase()];
      if (pc !== undefined) {
        e.preventDefault();
        handleAnswerPitchClass(pc);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswerPitchClass, isActive, settings.level]);

  const updateSettings = useCallback(
    (updater: (prev: QuizSettings) => QuizSettings) => {
      setSettings((prev) => {
        const next = updater(prev);
        if (next.level !== 'heatmap') {
          const nextQ = advanceToNext(next, heatmap, question);
          if (next.level === 'name-note' && nextQ.kind === 'name-note') {
            acousticSynth.pluck(nextQ.targetString, nextQ.targetFret);
            onVibrateString?.(nextQ.targetString, nextQ.targetFret);
          }
        } else {
          clearAdvanceTimer();
          setFeedback(null);
        }
        return next;
      });
    },
    [advanceToNext, clearAdvanceTimer, heatmap, onVibrateString, question],
  );

  const setLevel = useCallback(
    (level: QuizLevelId) => updateSettings((prev) => ({ ...prev, level })),
    [updateSettings],
  );

  const setFretPreset = useCallback(
    (fretPreset: QuizFretPreset) => updateSettings((prev) => ({ ...prev, fretPreset })),
    [updateSettings],
  );

  const toggleString = useCallback(
    (stringIndex: number) =>
      updateSettings((prev) => {
        const exists = prev.enabledStrings.includes(stringIndex);
        if (exists && prev.enabledStrings.length === 1) return prev;
        const enabledStrings = exists
          ? prev.enabledStrings.filter((s) => s !== stringIndex)
          : [...prev.enabledStrings, stringIndex].sort((a, b) => a - b);
        return { ...prev, enabledStrings };
      }),
    [updateSettings],
  );

  const setStringPreset = useCallback(
    (enabledStrings: number[]) =>
      updateSettings((prev) => ({ ...prev, enabledStrings })),
    [updateSettings],
  );

  const setNaturalsOnly = useCallback(
    (naturalsOnly: boolean) => updateSettings((prev) => ({ ...prev, naturalsOnly })),
    [updateSettings],
  );

  const skipQuestion = useCallback(() => {
    const nextQ = advanceToNext(settings, heatmap, question);
    if (nextQ.kind === 'name-note') {
      acousticSynth.pluck(nextQ.targetString, nextQ.targetFret);
      onVibrateString?.(nextQ.targetString, nextQ.targetFret);
    }
  }, [advanceToNext, heatmap, onVibrateString, question, settings]);

  const toggleHint = useCallback(() => setShowHint((prev) => !prev), []);

  const resetHeatmap = useCallback(() => {
    const empty = clearHeatmap();
    setHeatmap(empty);
    setStats(INITIAL_STATS);
  }, []);

  return {
    settings,
    question,
    feedback,
    showHint,
    stats,
    heatmap,
    overlay,
    handleFretClick,
    handleAnswerPitchClass,
    replayQuestionAudio,
    skipQuestion,
    toggleHint,
    resetHeatmap,
    setLevel,
    setFretPreset,
    toggleString,
    setStringPreset,
    setNaturalsOnly,
  };
}
