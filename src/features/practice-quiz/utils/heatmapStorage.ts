import type { CellStat, HeatmapData } from '../types';

export const STORAGE_KEY = 'fretcraft3d_heatmap_v1';

export function cellKey(stringIndex: number, fret: number): string {
  return `${stringIndex}:${fret}`;
}

export function loadHeatmap(): HeatmapData {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as HeatmapData;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHeatmap(data: HeatmapData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearHeatmap(): HeatmapData {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return {};
}

export function recordAttempt(
  data: HeatmapData,
  stringIndex: number,
  fret: number,
  isCorrect: boolean,
  reactionMs: number,
  now: number = Date.now(),
): HeatmapData {
  const key = cellKey(stringIndex, fret);
  const prev = data[key];
  const clampedMs = Math.max(250, Math.min(15000, reactionMs));

  const nextStat: CellStat = prev
    ? {
        attempts: prev.attempts + 1,
        correct: prev.correct + (isCorrect ? 1 : 0),
        avgMs: Math.round(prev.avgMs * 0.65 + clampedMs * 0.35),
        lastSeen: now,
      }
    : {
        attempts: 1,
        correct: isCorrect ? 1 : 0,
        avgMs: Math.round(clampedMs),
        lastSeen: now,
      };

  return {
    ...data,
    [key]: nextStat,
  };
}

export function classifyCellMastery(
  stat: CellStat,
): 'heat-good' | 'heat-mid' | 'heat-weak' {
  const accuracy = stat.attempts > 0 ? stat.correct / stat.attempts : 0;
  if (accuracy >= 0.85 && stat.avgMs <= 2400) {
    return 'heat-good';
  }
  if (accuracy >= 0.6) {
    return 'heat-mid';
  }
  return 'heat-weak';
}

export function getCellWeight(stat?: CellStat): number {
  if (!stat || stat.attempts === 0) return 1.6;
  const tier = classifyCellMastery(stat);
  if (tier === 'heat-weak') return 4.5;
  if (tier === 'heat-mid') return 2.2;
  return 0.65;
}
