import type { LearningStageId, LearningState } from '@/shared';
import { getNoteName } from './notes';
import { PENTATONIC_BOX_CAGED_MAP } from './pentatonic';

export interface StageDefinition {
  id: LearningStageId;
  stepNumber: number;
  shortTitle: string;
  fullTitle: string;
  subtitle: string;
}

export const CURRICULUM_STAGES: readonly StageDefinition[] = [
  {
    id: 'naturals',
    stepNumber: 1,
    shortTitle: 'Nốt cơ bản',
    fullTitle: 'Nốt tự nhiên C D E F G A B',
    subtitle: 'Làm quen từng vùng ngăn 0–5 trước khi mở rộng.',
  },
  {
    id: 'octaves',
    stepNumber: 2,
    shortTitle: 'Quãng 8',
    fullTitle: 'Quy luật Quãng 8',
    subtitle: 'Suy ra các nốt cùng tên trên mọi dây.',
  },
  {
    id: 'voicings',
    stepNumber: 3,
    shortTitle: 'Hợp âm',
    fullTitle: 'Thế bấm 6 / 5 / 4 dây & Triads',
    subtitle: 'Chọn thế bấm theo nốt Bass và độ dày.',
  },
  {
    id: 'caged-penta',
    stepNumber: 4,
    shortTitle: 'CAGED & Penta',
    fullTitle: 'Khóa Pentatonic vào khung CAGED',
    subtitle: 'Nhìn rõ nốt hợp âm nằm trong từng Box.',
  },
  {
    id: 'combined',
    stepNumber: 5,
    shortTitle: 'Chạy dọc cần',
    fullTitle: 'Nối Box & Chạy chéo',
    subtitle: 'Di chuyển mượt dọc cần đàn qua các điểm trượt.',
  },
];

export function getTheoryTip(state: LearningState): string {
  const rootName = getNoteName(state.rootPc, state.accidentalMode);

  switch (state.stage) {
    case 'naturals':
      return state.naturalsOnly
        ? 'E–F và B–C cách nhau 1 ngăn; các cặp tự nhiên còn lại cách 2 ngăn.'
        : 'Đang hiện đủ 12 nốt: dấu # tăng 1 ngăn, dấu b lùi 1 ngăn.';

    case 'octaves':
      return `Nốt ${rootName}: từ dây 6 hoặc 5 xuống 2 dây + tiến 2 ngăn; từ dây 4 hoặc 3 xuống 2 dây + tiến 3 ngăn.`;

    case 'voicings': {
      if (state.voicingGroup === '6-string') {
        return `${rootName} (6 dây): Chủ âm ở dây 6, âm trầm dày để quạt chả.`;
      }
      if (state.voicingGroup === '5-string') {
        return `${rootName} (5 dây): Chủ âm ở dây 5, bỏ dây 6 để tiếng sáng gọn.`;
      }
      if (state.voicingGroup === '4-string') {
        return `${rootName} (4 dây D-shape): Gọn trên 4 dây dưới, không bị ù bass.`;
      }
      if (state.voicingGroup === '4-string-drop2') {
        return `${rootName} (Drop-2): Giữ bass dây 6 và quãng 3–7–5 ở giữa, rất thoáng tai.`;
      }
      const setLabel = state.triadStringSet ?? '3-2-1';
      if (state.triadInversion === 'ALL') {
        return `${rootName} (Triad cả 3 thế đảo · bộ dây ${setLabel}): Thấy trọn đường nối R–3–5 dọc cần đàn.`;
      }
      return `${rootName} (Triad đảo ${state.triadInversion + 1} · bộ dây ${setLabel}): 3 nốt lõi R–3–5.`;
    }

    case 'caged-penta': {
      const modeLabel = state.pentatonicMode === 'minor' ? 'Minor' : 'Major';
      if (state.pentatonicBox === 'ALL') {
        return `${rootName} ${modeLabel} Pentatonic: 5 khung nối tiếp theo vòng C–A–G–E–D.`;
      }
      const boxInfo = PENTATONIC_BOX_CAGED_MAP[state.pentatonicBox];
      const shape =
        state.pentatonicMode === 'minor' ? boxInfo.minorShape : boxInfo.majorShape;
      return `${boxInfo.label} (${rootName} ${modeLabel}): Khung hợp âm ${shape}-shape nằm ngay trong thang âm.`;
    }

    case 'combined': {
      if (state.combinedMode === 'extended') {
        return `Chạy chéo ${rootName} (Box 5 → 1 → 2): Các chấm cam là điểm trượt ngón sang thế tiếp theo.`;
      }
      return `Nối Box ${state.combinedMode.replace('+', '–')} (${rootName}): Các chấm cam là vùng giao thoa để chuyển thế mượt.`;
    }
  }
}
