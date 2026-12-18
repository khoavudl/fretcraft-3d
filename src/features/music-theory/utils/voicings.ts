import { NUM_FRETS } from '@/shared';
import type {
  BarreSpec,
  ChordQuality,
  PitchClass,
  TriadInversion,
  TriadInversionSelection,
  TriadStringSet,
  VoicingGroup,
} from '@/shared';

export const TRIAD_STRING_SET_INDICES: Record<TriadStringSet, readonly [number, number, number]> = {
  '3-2-1': [3, 4, 5],
  '4-3-2': [2, 3, 4],
  '5-4-3': [1, 2, 3],
};

interface VoicingTemplate {
  refRoot: PitchClass;
  frets: readonly (number | null)[];
  openFingers: readonly (number | null)[];
  barreFingers: readonly (number | null)[];
  barreSpan?: { fromString: number; toString: number; offset: number };
}

const SIX_STRING_VOICINGS: Record<ChordQuality, VoicingTemplate> = {
  major: {
    refRoot: 4,
    frets: [0, 2, 2, 1, 0, 0],
    openFingers: [0, 2, 3, 1, 0, 0],
    barreFingers: [1, 3, 4, 2, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
  minor: {
    refRoot: 4,
    frets: [0, 2, 2, 0, 0, 0],
    openFingers: [0, 2, 3, 0, 0, 0],
    barreFingers: [1, 3, 4, 1, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
  '7': {
    refRoot: 4,
    frets: [0, 2, 0, 1, 0, 0],
    openFingers: [0, 2, 0, 1, 0, 0],
    barreFingers: [1, 3, 1, 2, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
  maj7: {
    refRoot: 4,
    frets: [0, 2, 1, 1, 0, 0],
    openFingers: [0, 3, 1, 2, 0, 0],
    barreFingers: [1, 4, 2, 3, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
  m7: {
    refRoot: 4,
    frets: [0, 2, 0, 0, 0, 0],
    openFingers: [0, 2, 0, 0, 0, 0],
    barreFingers: [1, 3, 1, 1, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
};

const FIVE_STRING_VOICINGS: Record<ChordQuality, VoicingTemplate> = {
  major: {
    refRoot: 9,
    frets: [null, 0, 2, 2, 2, 0],
    openFingers: [null, 0, 1, 2, 3, 0],
    barreFingers: [null, 1, 3, 3, 3, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
  minor: {
    refRoot: 9,
    frets: [null, 0, 2, 2, 1, 0],
    openFingers: [null, 0, 2, 3, 1, 0],
    barreFingers: [null, 1, 3, 4, 2, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
  '7': {
    refRoot: 9,
    frets: [null, 0, 2, 0, 2, 0],
    openFingers: [null, 0, 2, 0, 3, 0],
    barreFingers: [null, 1, 3, 1, 4, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
  maj7: {
    refRoot: 9,
    frets: [null, 0, 2, 1, 2, 0],
    openFingers: [null, 0, 2, 1, 3, 0],
    barreFingers: [null, 1, 3, 2, 4, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
  m7: {
    refRoot: 9,
    frets: [null, 0, 2, 0, 1, 0],
    openFingers: [null, 0, 2, 0, 1, 0],
    barreFingers: [null, 1, 3, 1, 2, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
};

const FOUR_STRING_D_VOICINGS: Record<ChordQuality, VoicingTemplate> = {
  major: {
    refRoot: 2,
    frets: [null, null, 0, 2, 3, 2],
    openFingers: [null, null, 0, 1, 3, 2],
    barreFingers: [null, null, 1, 2, 4, 3],
  },
  minor: {
    refRoot: 2,
    frets: [null, null, 0, 2, 3, 1],
    openFingers: [null, null, 0, 2, 3, 1],
    barreFingers: [null, null, 1, 3, 4, 2],
  },
  '7': {
    refRoot: 2,
    frets: [null, null, 0, 2, 1, 2],
    openFingers: [null, null, 0, 2, 1, 3],
    barreFingers: [null, null, 1, 3, 2, 4],
  },
  maj7: {
    refRoot: 2,
    frets: [null, null, 0, 2, 2, 2],
    openFingers: [null, null, 0, 1, 1, 1],
    barreFingers: [null, null, 1, 3, 3, 3],
    barreSpan: { fromString: 3, toString: 5, offset: 2 },
  },
  m7: {
    refRoot: 2,
    frets: [null, null, 0, 2, 1, 1],
    openFingers: [null, null, 0, 2, 1, 1],
    barreFingers: [null, null, 1, 4, 2, 2],
    barreSpan: { fromString: 4, toString: 5, offset: 1 },
  },
};

const FOUR_STRING_DROP2_VOICINGS: Record<ChordQuality, VoicingTemplate> = {
  major: {
    refRoot: 4,
    frets: [0, null, 2, 1, 0, null],
    openFingers: [0, null, 2, 1, 0, null],
    barreFingers: [1, null, 3, 2, 1, null],
    barreSpan: { fromString: 0, toString: 4, offset: 0 },
  },
  minor: {
    refRoot: 4,
    frets: [0, null, 2, 0, 0, null],
    openFingers: [0, null, 2, 0, 0, null],
    barreFingers: [2, null, 4, 1, 1, null],
    barreSpan: { fromString: 3, toString: 4, offset: 0 },
  },
  '7': {
    refRoot: 4,
    frets: [0, null, 0, 1, 0, null],
    openFingers: [0, null, 0, 1, 0, null],
    barreFingers: [2, null, 3, 4, 1, null],
  },
  maj7: {
    refRoot: 4,
    frets: [0, null, 1, 1, 0, null],
    openFingers: [0, null, 1, 2, 0, null],
    barreFingers: [1, null, 3, 4, 2, null],
  },
  m7: {
    refRoot: 4,
    frets: [0, null, 0, 0, 0, null],
    openFingers: [0, null, 0, 0, 0, null],
    barreFingers: [2, null, 3, 3, 3, null],
    barreSpan: { fromString: 2, toString: 4, offset: 0 },
  },
};

const TRIAD_TEMPLATES: Record<
  TriadStringSet,
  Record<'major' | 'minor', Record<TriadInversion, VoicingTemplate>>
> = {
  '3-2-1': {
    major: {
      0: {
        refRoot: 9,
        frets: [null, null, null, 2, 2, 0],
        openFingers: [null, null, null, 1, 2, 0],
        barreFingers: [null, null, null, 2, 3, 1],
      },
      1: {
        refRoot: 5,
        frets: [null, null, null, 2, 1, 1],
        openFingers: [null, null, null, 2, 1, 1],
        barreFingers: [null, null, null, 2, 1, 1],
        barreSpan: { fromString: 4, toString: 5, offset: 1 },
      },
      2: {
        refRoot: 2,
        frets: [null, null, null, 2, 3, 2],
        openFingers: [null, null, null, 1, 3, 2],
        barreFingers: [null, null, null, 1, 3, 2],
      },
    },
    minor: {
      0: {
        refRoot: 9,
        frets: [null, null, null, 2, 1, 0],
        openFingers: [null, null, null, 2, 1, 0],
        barreFingers: [null, null, null, 3, 2, 1],
      },
      1: {
        refRoot: 5,
        frets: [null, null, null, 1, 1, 1],
        openFingers: [null, null, null, 1, 1, 1],
        barreFingers: [null, null, null, 1, 1, 1],
        barreSpan: { fromString: 3, toString: 5, offset: 1 },
      },
      2: {
        refRoot: 2,
        frets: [null, null, null, 2, 3, 1],
        openFingers: [null, null, null, 2, 3, 1],
        barreFingers: [null, null, null, 2, 3, 1],
      },
    },
  },
  '4-3-2': {
    major: {
      0: {
        refRoot: 4,
        frets: [null, null, 2, 1, 0, null],
        openFingers: [null, null, 2, 1, 0, null],
        barreFingers: [null, null, 3, 2, 1, null],
      },
      1: {
        refRoot: 0,
        frets: [null, null, 2, 0, 1, null],
        openFingers: [null, null, 2, 0, 1, null],
        barreFingers: [null, null, 3, 1, 2, null],
      },
      2: {
        refRoot: 7,
        frets: [null, null, 0, 0, 0, null],
        openFingers: [null, null, 0, 0, 0, null],
        barreFingers: [null, null, 1, 1, 1, null],
        barreSpan: { fromString: 2, toString: 4, offset: 0 },
      },
    },
    minor: {
      0: {
        refRoot: 4,
        frets: [null, null, 2, 0, 0, null],
        openFingers: [null, null, 2, 0, 0, null],
        barreFingers: [null, null, 3, 1, 1, null],
        barreSpan: { fromString: 3, toString: 4, offset: 0 },
      },
      1: {
        refRoot: 0,
        frets: [null, null, 1, 0, 1, null],
        openFingers: [null, null, 1, 0, 2, null],
        barreFingers: [null, null, 2, 1, 3, null],
      },
      2: {
        refRoot: 9,
        frets: [null, null, 2, 2, 1, null],
        openFingers: [null, null, 2, 3, 1, null],
        barreFingers: [null, null, 2, 3, 1, null],
      },
    },
  },
  '5-4-3': {
    major: {
      0: {
        refRoot: 0,
        frets: [null, 3, 2, 0, null, null],
        openFingers: [null, 3, 2, 0, null, null],
        barreFingers: [null, 4, 3, 1, null, null],
      },
      1: {
        refRoot: 7,
        frets: [null, 2, 0, 0, null, null],
        openFingers: [null, 2, 0, 0, null, null],
        barreFingers: [null, 3, 1, 1, null, null],
        barreSpan: { fromString: 2, toString: 3, offset: 0 },
      },
      2: {
        refRoot: 4,
        frets: [null, 2, 2, 1, null, null],
        openFingers: [null, 2, 3, 1, null, null],
        barreFingers: [null, 2, 3, 1, null, null],
      },
    },
    minor: {
      0: {
        refRoot: 0,
        frets: [null, 3, 1, 0, null, null],
        openFingers: [null, 3, 1, 0, null, null],
        barreFingers: [null, 4, 2, 1, null, null],
      },
      1: {
        refRoot: 7,
        frets: [null, 1, 0, 0, null, null],
        openFingers: [null, 1, 0, 0, null, null],
        barreFingers: [null, 2, 1, 1, null, null],
        barreSpan: { fromString: 2, toString: 3, offset: 0 },
      },
      2: {
        refRoot: 4,
        frets: [null, 2, 2, 0, null, null],
        openFingers: [null, 2, 3, 0, null, null],
        barreFingers: [null, 3, 4, 1, null, null],
      },
    },
  },
};

export interface VoicingInstance {
  group: VoicingGroup;
  quality: ChordQuality;
  frets: (number | null)[];
  fingers: (number | null)[];
  barre: BarreSpec | null;
  shift: number;
}

export function getVoicingInstance(
  group: VoicingGroup,
  rootPc: PitchClass,
  quality: ChordQuality,
  triadInversion: TriadInversion = 0,
  triadStringSet: TriadStringSet = '3-2-1',
): VoicingInstance {
  let tpl: VoicingTemplate;
  let effectiveQuality = quality;

  if (group === '6-string') {
    tpl = SIX_STRING_VOICINGS[quality];
  } else if (group === '5-string') {
    tpl = FIVE_STRING_VOICINGS[quality];
  } else if (group === '4-string') {
    tpl = FOUR_STRING_D_VOICINGS[quality];
  } else if (group === '4-string-drop2') {
    tpl = FOUR_STRING_DROP2_VOICINGS[quality];
  } else {
    const triadQuality: 'major' | 'minor' =
      quality === 'minor' || quality === 'm7' ? 'minor' : 'major';
    effectiveQuality = triadQuality;
    tpl = TRIAD_TEMPLATES[triadStringSet][triadQuality][triadInversion];
  }

  let shift = ((rootPc - tpl.refRoot) % 12 + 12) % 12;
  const maxOffset = Math.max(...tpl.frets.filter((f): f is number => f !== null));
  if (shift + maxOffset > NUM_FRETS) {
    shift = Math.max(0, shift - 12);
  }

  const frets = tpl.frets.map((f) => (f === null ? null : f + shift));
  const fingers = (shift === 0 ? tpl.openFingers : tpl.barreFingers).slice();
  const barre =
    tpl.barreSpan && (shift > 0 || tpl.barreSpan.offset > 0)
      ? {
          fret: shift + tpl.barreSpan.offset,
          fromString: tpl.barreSpan.fromString,
          toString: tpl.barreSpan.toString,
          finger: 1,
        }
      : null;

  return {
    group,
    quality: effectiveQuality,
    frets,
    fingers,
    barre,
    shift,
  };
}

export function getTriadInstances(
  rootPc: PitchClass,
  quality: ChordQuality,
  stringSet: TriadStringSet = '3-2-1',
  inversion: TriadInversionSelection = 0,
): VoicingInstance[] {
  if (inversion !== 'ALL') {
    return [getVoicingInstance('3-string-triad', rootPc, quality, inversion, stringSet)];
  }
  const inversions: readonly TriadInversion[] = [0, 1, 2];
  return inversions
    .map((inv) => getVoicingInstance('3-string-triad', rootPc, quality, inv, stringSet))
    .sort((a, b) => {
      const minA = Math.min(...a.frets.filter((f): f is number => f !== null));
      const minB = Math.min(...b.frets.filter((f): f is number => f !== null));
      return minA - minB;
    });
}
