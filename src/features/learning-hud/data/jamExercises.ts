import type { BackingLoopPresetId, BackingLoopStyle } from '@/features/acoustic-audio';
import type { ColorToneLayer } from '@/shared';

export type JamSubMode = 'improvise' | 'exercise';

export interface JamTabNote {
  stringIndex: number; // 0 = Low E6 .. 5 = High e1
  fret: number;
  technique?: 'normal' | 'slide' | 'hammer' | 'pull' | 'bend' | 'vibrato';
}

export interface JamTabStep {
  note: JamTabNote | null; // null = nghỉ
}

export interface JamExerciseDef {
  id: string;
  title: string;
  level: 'Cơ bản' | 'Trung bình' | 'Nâng cao';
  leadTone?: 'acoustic' | 'electric';
  presetId: BackingLoopPresetId;
  bpm: number;
  style: BackingLoopStyle;
  positionLock: boolean;
  fretWindow: [number, number];
  colorTones: ColorToneLayer;
  targetBars: number;
  stepsPerBar: 4 | 8;
  steps: readonly JamTabStep[];
  task: string;
  tip: string;
}

const n = (
  stringIndex: number,
  fret: number,
  technique: JamTabNote['technique'] = 'normal',
): JamTabStep => ({
  note: { stringIndex, fret, technique },
});

const r = (): JamTabStep => ({ note: null });

export const JAM_EXERCISES: readonly JamExerciseDef[] = [
  {
    id: 'jam-roots-am-f',
    title: 'Bám gốc Am → F',
    level: 'Cơ bản',
    presetId: 'am-f',
    bpm: 75,
    style: 'strum',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'none',
    targetBars: 4,
    stepsPerBar: 4,
    // 4 bars: Am - F - Am - F (ngăn 5-8: A = E6:5 / D4:7, F = A5:8 / B2:6)
    steps: [
      n(0, 5), n(2, 7), r(), n(3, 5),
      n(1, 8), n(4, 6), r(), n(3, 5),
      n(0, 5), n(2, 7), n(3, 5), n(4, 5),
      n(1, 8), n(4, 6), n(3, 5), r(),
    ],
    task: 'Khóa tay ở ngăn 5–8. Đúng phách 1 khi hợp âm nhảy, bấm đúng nốt Chủ âm (chấm vàng cam) của Am rồi sang F.',
    tip: 'A ở dây 6 ngăn 5 / dây 4 ngăn 7; F ở dây 5 ngăn 8 / dây 2 ngăn 6. Không cần nhảy ra ngoài vùng 5–8.',
  },
  {
    id: 'jam-phrasing-am',
    title: 'Hỏi – Đáp biết thở',
    level: 'Cơ bản',
    presetId: 'drone-am',
    bpm: 80,
    style: 'strum',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'none',
    targetBars: 4,
    stepsPerBar: 8,
    // 4 bars x 8 eighth-notes: câu Hỏi dừng ở G(b7) / D(4), câu Đáp về A(R) / E(5)
    steps: [
      // Bar 1 (Hỏi: đánh 2 phách, nghỉ 2 phách)
      n(3, 5), n(3, 7), n(4, 5), n(4, 8), r(), r(), r(), r(),
      // Bar 2 (Đáp về R ở dây 2 ngăn 10? giữ trong 5-8 -> dây 4 ngăn 7)
      n(4, 5), n(3, 7), n(3, 5), n(2, 7), r(), r(), r(), r(),
      // Bar 3 (Hỏi dừng ở D dây 3 ngăn 7)
      n(2, 5), n(2, 7), n(3, 5), n(3, 7), r(), r(), r(), r(),
      // Bar 4 (Đáp E -> C -> A)
      n(4, 5), n(3, 5), n(2, 7), r(), n(2, 7), r(), r(), r(),
    ],
    task: 'Quy tắc 2 phách đánh – 2 phách nghỉ hẳn. Câu 1 dừng ở nốt treo (4/b7), câu 2 đáp về Chủ âm (A) hoặc bậc 5 (E).',
    tip: 'Ít nốt nhưng có khoảng lặng sẽ nghe giống người biết kể chuyện hơn là chạy ngón liên tục.',
  },
  {
    id: 'jam-guide-tones',
    title: 'Bắt bậc 3 dẫn đường',
    level: 'Trung bình',
    presetId: 'am-f-c-g',
    bpm: 76,
    style: 'arpeggio',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'none',
    targetBars: 4,
    stepsPerBar: 4,
    // Am (C=G3:5) -> F (A=D4:7) -> C (E=B2:5) -> G (B=e1:7 / D=G3:7)
    steps: [
      n(3, 5), n(2, 7), n(3, 5), r(),
      n(2, 7), n(4, 6), n(3, 5), r(),
      n(4, 5), n(3, 5), n(4, 8), r(),
      n(5, 7), n(3, 7), n(4, 8), r(),
    ],
    task: 'Trên vòng Am – F – C – G, mỗi lần chuyển hợp âm hãy đáp vào nốt xanh ngọc (bậc 3 hoặc 5) ngay phách 1 rồi kéo dài.',
    tip: 'Đường dịch siêu mượt quanh dây 2–3: C (Am) → A (F) → E (C) → B (G).',
  },
  {
    id: 'jam-major-triads',
    title: 'Rải Triad vòng Trưởng',
    level: 'Trung bình',
    presetId: 'c-f-g',
    bpm: 78,
    style: 'arpeggio',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'none',
    targetBars: 4,
    stepsPerBar: 8,
    // C (G3:5, B2:5, e1:8) -> F (G3:5, B2:6, e1:5) -> G (G3:7, B2:8, e1:7) -> C
    steps: [
      n(3, 5), n(4, 5), n(5, 8), n(4, 5), n(3, 5), r(), n(4, 5), r(),
      n(3, 5), n(4, 6), n(5, 5), n(4, 6), n(3, 5), r(), n(4, 6), r(),
      n(3, 7), n(4, 8), n(5, 7), n(4, 8), n(3, 7), r(), n(5, 7), r(),
      n(5, 8), n(4, 5), n(3, 5), n(2, 5), r(), r(), r(), r(),
    ],
    task: 'Chỉ dùng các chấm sáng vàng/xanh của 3 hợp âm C – F – G trong ngăn 5–8 để rải câu giai điệu tươi sáng.',
    tip: 'Thử bấm 3 dây trên (3–2–1) ngay tại ngăn 5–8 để nghe rõ màu trưởng.',
  },
  {
    id: 'jam-blues-12bar',
    title: 'Blues 12-Bar & b5',
    level: 'Trung bình',
    leadTone: 'electric',
    presetId: 'blues-12bar-a',
    bpm: 82,
    style: 'strum',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'blues',
    targetBars: 12,
    stepsPerBar: 8,
    // 4 bars riff lặp qua 12 bar: A7 (b3->3: G3:5->6), 4-b5-5 (G3:7->8->B2:5), D7 (F#=B2:7), E7 (G#=G3:7? B2:5->D4:6)
    steps: [
      n(2, 7), n(3, 5), n(3, 6, 'hammer'), n(4, 5), r(), n(4, 8), n(4, 5), r(),
      n(3, 7), n(3, 8, 'slide'), n(4, 5), n(3, 5), n(2, 7), r(), r(), r(),
      n(3, 7), n(4, 7), n(4, 5), n(3, 5), n(3, 6, 'hammer'), n(2, 7), r(), r(),
      n(4, 5), n(3, 8), n(3, 7), n(3, 5), n(2, 7), r(), r(), r(),
    ],
    task: 'Chèn cú lướt qua nốt màu tím b5 (Eb, dây 3 ngăn 8) và đẩy nhẹ b3 → 3 (ngăn 5 → 6 dây 3) khi về A7.',
    tip: 'Đừng dừng nghỉ lâu trên nốt tím b5; dùng nó làm cầu trượt về D(4) hoặc E(5).',
  },
  {
    id: 'jam-dorian-color',
    title: 'Màu Dorian trên Am – D',
    level: 'Trung bình',
    leadTone: 'electric',
    presetId: 'am-d-dorian',
    bpm: 86,
    style: 'strum',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'dorian',
    targetBars: 4,
    stepsPerBar: 8,
    // Am -> D (F# = B2:7) -> Am -> D
    steps: [
      n(2, 7), n(3, 5), n(3, 7), n(4, 5), r(), n(4, 8), n(4, 5), r(),
      n(4, 7), n(3, 7), n(4, 7), r(), n(3, 5), n(2, 7), r(), r(),
      n(3, 5), n(3, 7), n(4, 5), n(5, 5), n(5, 8), n(4, 5), r(), r(),
      n(4, 7), n(5, 5), n(4, 7), n(3, 7), n(2, 7), r(), r(), r(),
    ],
    task: 'Khi nền chuyển từ Am sang D Major, nhấn rõ vào nốt màu tím bậc 6 trưởng (F# — dây 2 ngăn 7).',
    tip: 'Chính nốt F# (dây 2 ngăn 7) tạo nên màu sắc huyền bí, phóng khoáng rất đặc trưng của Dorian.',
  },
  {
    id: 'jam-mixo-rock',
    title: 'Mixolydian Rock (A–G–D)',
    level: 'Trung bình',
    leadTone: 'electric',
    presetId: 'a-g-d-mixo',
    bpm: 92,
    style: 'strum',
    positionLock: true,
    fretWindow: [5, 8],
    colorTones: 'mixolydian',
    targetBars: 4,
    stepsPerBar: 8,
    // A (C#=G3:6, A=D4:7) -> G (G=B2:8, B=e1:7) -> D (F#=B2:7, D=G3:7) -> A
    steps: [
      n(2, 7), n(3, 6), n(4, 5), n(5, 5), r(), n(4, 5), n(3, 6), r(),
      n(4, 8), n(5, 7), n(4, 8), n(3, 7), r(), n(4, 8), r(), r(),
      n(4, 7), n(3, 7), n(4, 7), n(5, 5), r(), n(3, 7), r(), r(),
      n(3, 6), n(2, 7), n(4, 5), n(3, 6), n(2, 7), r(), r(), r(),
    ],
    task: 'Chơi trên khung A Major Penta, đúng lúc vòng đệm sang hợp âm G hãy nhấn mạnh nốt màu tím b7 (G — dây 2 ngăn 8).',
    tip: 'Bậc 3 trưởng (C#, dây 3 ngăn 6) giữ nét sáng của Rock, còn b7 (G) tạo độ bụi bặm Classic Rock.',
  },
  {
    id: 'jam-hotel-ca',
    title: 'Ứng biến bài thật (Bm–F#7)',
    level: 'Nâng cao',
    leadTone: 'electric',
    presetId: 'hotel-ca',
    bpm: 74,
    style: 'arpeggio',
    positionLock: true,
    fretWindow: [6, 10],
    colorTones: 'aeolian',
    targetBars: 8,
    stepsPerBar: 4,
    // 8 bars: Bm -> F#7 (A#=G3:6? Wait G3:6=C#, G3:7=D, D4:8=A#!) -> A -> E -> G -> D -> Em -> F#7
    // Let's verify frets in [6..10]:
    // Bm (B,D,F#): E6:7(B), D4:9(B), G3:7(D), B2:7(F#)
    // F#7 (F#,A#,C#,E): A5:9(F#), D4:8(A#), G3:6(C#), B2:7(F#)
    // A (A,C#,E): D4:7(A), G3:6(C#), B2:10(A)
    // E (E,G#,B): A5:7(E), G3:9(E), B2:9(G#), e1:7(B)
    // G (G,B,D): A5:10(G), B2:8(G), G3:7(D)
    // D (D,F#,A): D4:7(A), G3:7(D), B2:7(F#), e1:10(D)
    // Em (E,G,B): A5:7(E), B2:8(G), e1:7(B)
    steps: [
      n(2, 9), n(3, 7), n(4, 7), r(),
      n(2, 8), n(3, 6), n(4, 7), r(),
      n(2, 7), n(3, 6), n(4, 10), r(),
      n(3, 9), n(4, 9), n(5, 7), r(),
      n(4, 8), n(3, 7), n(1, 10), r(),
      n(4, 7), n(3, 7), n(5, 10), r(),
      n(4, 8), n(5, 7), n(3, 9), r(),
      n(2, 8), n(3, 6), n(2, 9), r(),
    ],
    task: 'Bám trọn 8 ô nhịp; khi gặp hợp âm ngoài Key là F#7 (ô 2 & 8), chuyển mục tiêu sang nốt D4 ngăn 8 (A# — bậc 3 của F#7).',
    tip: 'Bật hiển thị "Bậc" để thấy rõ chữ 3 sáng lên đúng tại dây 4 ngăn 8 khi hợp âm chuyển sang F#7.',
  },
  {
    id: 'jam-solo-ballad-80s',
    title: "Solo Ballad 80s (kiểu She's Gone)",
    level: 'Nâng cao',
    leadTone: 'electric',
    presetId: 'ballad-bm',
    bpm: 72,
    style: 'arpeggio',
    positionLock: true,
    fretWindow: [7, 12],
    colorTones: 'aeolian',
    targetBars: 8,
    stepsPerBar: 8,
    // 8 bars: Bm -> Em -> A -> D -> G -> Em -> F#7 -> Bm (ngăn 7-12)
    steps: [
      n(2, 9), n(3, 7), n(3, 9, 'hammer'), n(3, 11, 'slide'), n(4, 10, 'bend'), r(), n(4, 10), n(4, 7),
      n(4, 8), n(3, 9), n(4, 8), n(4, 12), n(5, 12), r(), n(5, 10), n(5, 7),
      n(4, 10), n(5, 9), n(5, 10, 'hammer'), n(5, 9, 'pull'), n(4, 10), r(), n(3, 9), r(),
      n(3, 11), n(4, 7), n(4, 10), n(5, 10), r(), n(4, 10), n(4, 7), r(),
      n(4, 8), n(5, 7), n(5, 10, 'bend'), r(), n(5, 7), n(4, 8), n(3, 7), r(),
      n(3, 9), n(4, 8), n(5, 7), n(5, 12), n(5, 10, 'pull'), n(5, 7), n(4, 8), r(),
      n(2, 8), n(3, 11), n(4, 11), n(5, 9), n(5, 12), r(), n(4, 11), r(),
      n(5, 10, 'slide'), n(5, 7), n(4, 10, 'bend'), n(5, 7), r(), r(), r(), r(),
    ],
    task: 'Chơi trọn 8 ô nhịp kiểu Power Ballad 80s (Bm–Em–A–D–G–Em–F#7–Bm): ngân mượt các cú bend dây 2 và bắt đúng nốt A# (ô 7: F#7) trước khi chốt về Bm.',
    tip: 'Dùng tiếng Electric để các nốt ngân (ô 1, 5, 8) hát vang; ô 7 nhớ bấm dây 4 ngăn 8 (A#) tạo sức hút về Si thứ.',
  },
  {
    id: 'jam-solo-rock-90s',
    title: "Solo Rock 90s (kiểu Guns N' Roses)",
    level: 'Nâng cao',
    leadTone: 'electric',
    presetId: 'rock-d-c-g',
    bpm: 94,
    style: 'strum',
    positionLock: true,
    fretWindow: [7, 12],
    colorTones: 'mixolydian',
    targetBars: 8,
    stepsPerBar: 8,
    // 8 bars: D -> C -> G -> D -> D -> C -> G -> A (ngăn 7-12)
    steps: [
      n(3, 7), n(3, 9, 'hammer'), n(4, 7), n(4, 10), n(5, 10), r(), n(4, 10), n(4, 7),
      n(5, 8), n(4, 8), n(3, 9), n(4, 8, 'hammer'), n(4, 10), n(5, 8), r(), r(),
      n(4, 8), n(5, 7), n(5, 10, 'bend'), r(), n(5, 7), n(4, 8), n(3, 7), r(),
      n(2, 10), n(2, 9, 'pull'), n(2, 7), n(3, 7), n(4, 7), n(5, 10), r(), r(),
      n(4, 10), n(5, 10), n(5, 12, 'bend'), r(), n(5, 10), n(4, 10), n(4, 7), r(),
      n(5, 12), n(5, 10, 'pull'), n(5, 8), n(4, 10), n(4, 8), n(3, 9), r(), r(),
      n(4, 8), n(4, 10), n(5, 7), n(5, 8), n(5, 10), n(5, 12), r(), r(),
      n(5, 9), n(5, 10, 'hammer'), n(5, 9, 'pull'), n(4, 10), n(3, 9), n(4, 10), n(5, 10), r(),
    ],
    task: 'Chạy trọn vòng 8 ô nhịp Classic Rock (D–C–G–D–D–C–G–A): nhấn nốt màu b7 (C) ở ô 2/6, kéo bend cao trào ngăn 12 ở ô 5 rồi đáp về D.',
    tip: 'Ô 8 (A Major) có nốt C# dây 1 ngăn 9 dẫn rất mượt để quay lại D ở vòng tiếp theo.',
  },
  {
    id: 'jam-solo-bm-story',
    title: 'Solo Kể chuyện Bm (Vế 1–2)',
    level: 'Nâng cao',
    leadTone: 'electric',
    presetId: 'ballad-bm-story',
    bpm: 72,
    style: 'arpeggio',
    positionLock: true,
    fretWindow: [6, 12],
    colorTones: 'aeolian',
    targetBars: 8,
    stepsPerBar: 8,
    // Vế 1 (ngăn 6-10): Bm - G - D - A | Vế 2 (ngăn 8-12): Bm - G - A - Bm
    steps: [
      n(3, 7, 'vibrato'), r(), r(), n(3, 7), n(3, 9, 'hammer'), n(3, 7, 'pull'), n(2, 9), r(),
      n(4, 8, 'vibrato'), r(), r(), r(), n(4, 7), n(3, 9), n(3, 7), r(),
      n(4, 7), n(4, 10, 'slide'), r(), r(), n(4, 8), r(), n(4, 7), r(),
      n(3, 9, 'vibrato'), r(), r(), r(), n(3, 7), r(), n(3, 6, 'vibrato'), r(),
      n(4, 10), n(4, 12, 'slide'), r(), r(), n(5, 10), r(), n(4, 12), r(),
      n(4, 10, 'bend'), r(), n(4, 10, 'pull'), r(), n(4, 8, 'vibrato'), r(), r(), r(),
      n(4, 8), n(4, 10, 'slide'), n(5, 9), r(), n(5, 10), r(), n(5, 12, 'vibrato'), r(),
      n(5, 10), n(5, 9), n(5, 10, 'hammer'), n(5, 9, 'pull'), n(4, 12, 'vibrato'), r(), r(), r(),
    ],
    task: 'Vế 1 (ô 1–4): Kể chuyện trầm ấm vùng ngăn 6–10 bằng rung dây (~~~) & luyến 7h9p7. Vế 2 (ô 5–8): Slide lên ngăn 12, bend 10b12r10 ở G rồi hạ cánh về B (ngăn 12 dây 2).',
    tip: 'Để nốt có dấu (~) ngân tròn rồi mới sang câu kế; chú ý nốt màu C# (ngăn 6 dây 3 ở ô 4 và ngăn 9 dây 1 ở ô 7) tạo màu da diết rất đẹp.',
  },
];

export function getJamExerciseById(id: string): JamExerciseDef {
  return JAM_EXERCISES.find((ex) => ex.id === id) ?? JAM_EXERCISES[0];
}
