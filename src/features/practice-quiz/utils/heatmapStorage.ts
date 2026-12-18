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

export function getDailyReviewCells(
  heatmap: HeatmapData,
  count: number = 7,
): Array<{ stringIndex: number; fret: number }> {
  const ranked = Object.entries(heatmap)
    .filter(([, stat]) => stat.attempts > 0)
    .map(([key, stat]) => {
      const [sStr, fStr] = key.split(':');
      return {
        stringIndex: Number(sStr),
        fret: Number(fStr),
        weight: getCellWeight(stat),
        lastSeen: stat.lastSeen,
      };
    })
    .filter(
      (item) =>
        Number.isInteger(item.stringIndex) &&
        Number.isInteger(item.fret) &&
        item.stringIndex >= 0 &&
        item.stringIndex <= 5 &&
        item.fret >= 0 &&
        item.fret <= 20,
    )
    .sort((a, b) => (b.weight !== a.weight ? b.weight - a.weight : a.lastSeen - b.lastSeen));

  const picked: Array<{ stringIndex: number; fret: number }> = [];
  const seen = new Set<string>();
  for (const item of ranked) {
    if (picked.length >= count) break;
    const k = cellKey(item.stringIndex, item.fret);
    if (!seen.has(k)) {
      seen.add(k);
      picked.push({ stringIndex: item.stringIndex, fret: item.fret });
    }
  }

  const fallbackCells: Array<[number, number]> = [
    [0, 1],
    [0, 3],
    [0, 5],
    [0, 8],
    [1, 2],
    [1, 3],
    [1, 5],
    [1, 7],
  ];
  for (const [s, f] of fallbackCells) {
    if (picked.length >= count) break;
    const k = cellKey(s, f);
    if (!seen.has(k)) {
      seen.add(k);
      picked.push({ stringIndex: s, fret: f });
    }
  }

  return picked;
}
