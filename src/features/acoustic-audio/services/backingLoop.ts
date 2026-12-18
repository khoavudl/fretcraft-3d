import { getVoicingInstance } from '@/features/music-theory';
import type { ChordQuality, PentatonicScaleMode, PitchClass } from '@/shared';
import { acousticSynth, type PluckEvent } from './acousticSynth';
import { rhythmSectionSynth } from './rhythmSectionSynth';

export type BackingLoopPresetId =
  | 'drone-am'
  | 'am-f'
  | 'am-f-c-g'
  | 'c-f-g'
  | 'blues-12bar-a'
  | 'am-d-dorian'
  | 'a-g-d-mixo'
  | 'hotel-ca'
  | 'ballad-bm'
  | 'rock-d-c-g'
  | 'ballad-bm-story';

export type BackingLoopStyle = 'strum' | 'arpeggio';

export interface BackingChordStep {
  label: string;
  rootPc: PitchClass;
  quality: ChordQuality;
}

export interface BackingLoopPreset {
  id: BackingLoopPresetId;
  name: string;
  description: string;
  defaultBpm: number;
  keyRootPc: PitchClass;
  scaleMode: PentatonicScaleMode;
  chords: readonly BackingChordStep[];
}

export interface BackingTickEvent {
  barIndex: number;
  beatInBar: number;
  currentChord: BackingChordStep;
  nextChord: BackingChordStep;
  isCountIn: boolean;
}

export interface BackingLoopStartOptions {
  presetId: BackingLoopPresetId;
  bpm?: number;
  countIn?: boolean;
  style?: BackingLoopStyle;
  rhythmSection?: boolean;
  onTick?: (event: BackingTickEvent) => void;
}

export const BACKING_LOOP_PRESETS: readonly BackingLoopPreset[] = [
  {
    id: 'drone-am',
    name: 'Drone Am',
    description: 'Đệm tĩnh trên hợp âm Am để luyện quãng & phrasing',
    defaultBpm: 80,
    keyRootPc: 9,
    scaleMode: 'minor',
    chords: [{ label: 'Am', rootPc: 9, quality: 'minor' }],
  },
  {
    id: 'am-f',
    name: 'Am – F',
    description: 'Chuyển nhanh 2 hợp âm i – VI trong ngăn 5–8',
    defaultBpm: 75,
    keyRootPc: 9,
    scaleMode: 'minor',
    chords: [
      { label: 'Am', rootPc: 9, quality: 'minor' },
      { label: 'F', rootPc: 5, quality: 'major' },
    ],
  },
  {
    id: 'am-f-c-g',
    name: 'Am – F – C – G',
    description: 'Vòng pop/ballad kinh điển vi – IV – I – V',
    defaultBpm: 78,
    keyRootPc: 9,
    scaleMode: 'minor',
    chords: [
      { label: 'Am', rootPc: 9, quality: 'minor' },
      { label: 'F', rootPc: 5, quality: 'major' },
      { label: 'C', rootPc: 0, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
    ],
  },
  {
    id: 'c-f-g',
    name: 'C – F – G – C',
    description: 'Vòng trưởng cơ bản I – IV – V – I giọng Đô trưởng',
    defaultBpm: 78,
    keyRootPc: 0,
    scaleMode: 'major',
    chords: [
      { label: 'C', rootPc: 0, quality: 'major' },
      { label: 'F', rootPc: 5, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'C', rootPc: 0, quality: 'major' },
    ],
  },
  {
    id: 'blues-12bar-a',
    name: 'Blues 12-Bar (A7)',
    description: '12 ô nhịp Blues chuẩn I7 – IV7 – V7 giọng La',
    defaultBpm: 82,
    keyRootPc: 9,
    scaleMode: 'minor',
    chords: [
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'D7', rootPc: 2, quality: '7' },
      { label: 'D7', rootPc: 2, quality: '7' },
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'E7', rootPc: 4, quality: '7' },
      { label: 'D7', rootPc: 2, quality: '7' },
      { label: 'A7', rootPc: 9, quality: '7' },
      { label: 'E7', rootPc: 4, quality: '7' },
    ],
  },
  {
    id: 'am-d-dorian',
    name: 'Am – D (Dorian)',
    description: 'Vòng i – IV khoe màu bậc 6 trưởng (F#) của Dorian',
    defaultBpm: 86,
    keyRootPc: 9,
    scaleMode: 'minor',
    chords: [
      { label: 'Am', rootPc: 9, quality: 'minor' },
      { label: 'D', rootPc: 2, quality: 'major' },
    ],
  },
  {
    id: 'a-g-d-mixo',
    name: 'A – G – D (Mixolydian)',
    description: 'Vòng Classic Rock I – bVII – IV giọng La Mixolydian',
    defaultBpm: 92,
    keyRootPc: 9,
    scaleMode: 'major',
    chords: [
      { label: 'A', rootPc: 9, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'A', rootPc: 9, quality: 'major' },
    ],
  },
  {
    id: 'hotel-ca',
    name: 'Bm – F#7 – A – E – G – D – Em – F#7',
    description: 'Vòng 8 ô nhịp có hợp âm ngoài Key F#7 (bậc 3 = A#)',
    defaultBpm: 74,
    keyRootPc: 11,
    scaleMode: 'minor',
    chords: [
      { label: 'Bm', rootPc: 11, quality: 'minor' },
      { label: 'F#7', rootPc: 6, quality: '7' },
      { label: 'A', rootPc: 9, quality: 'major' },
      { label: 'E', rootPc: 4, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'Em', rootPc: 4, quality: 'minor' },
      { label: 'F#7', rootPc: 6, quality: '7' },
    ],
  },
  {
    id: 'ballad-bm',
    name: 'Power Ballad (Bm – Em – A – D – G – Em – F#7 – Bm)',
    description: 'Vòng Ballad 80s 8 ô nhịp giọng Si thứ (có cao trào F#7 về Bm)',
    defaultBpm: 72,
    keyRootPc: 11,
    scaleMode: 'minor',
    chords: [
      { label: 'Bm', rootPc: 11, quality: 'minor' },
      { label: 'Em', rootPc: 4, quality: 'minor' },
      { label: 'A', rootPc: 9, quality: 'major' },
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'Em', rootPc: 4, quality: 'minor' },
      { label: 'F#7', rootPc: 6, quality: '7' },
      { label: 'Bm', rootPc: 11, quality: 'minor' },
    ],
  },
  {
    id: 'rock-d-c-g',
    name: 'Classic Rock (D – C – G – D – D – C – G – A)',
    description: 'Vòng Rock 90s 8 ô nhịp I – bVII – IV – V giọng Rê Mixolydian',
    defaultBpm: 94,
    keyRootPc: 2,
    scaleMode: 'major',
    chords: [
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'C', rootPc: 0, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'C', rootPc: 0, quality: 'major' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'A', rootPc: 9, quality: 'major' },
    ],
  },
  {
    id: 'ballad-bm-story',
    name: 'Ballad Kể chuyện (Bm – G – D – A – Bm – G – A – Bm)',
    description: 'Vòng Power Ballad 8 ô nhịp: Vế 1 trầm ấm (Bm–G–D–A), Vế 2 cao trào hạ cánh Bm',
    defaultBpm: 72,
    keyRootPc: 11,
    scaleMode: 'minor',
    chords: [
      { label: 'Bm', rootPc: 11, quality: 'minor' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'D', rootPc: 2, quality: 'major' },
      { label: 'A', rootPc: 9, quality: 'major' },
      { label: 'Bm', rootPc: 11, quality: 'minor' },
      { label: 'G', rootPc: 7, quality: 'major' },
      { label: 'A', rootPc: 9, quality: 'major' },
      { label: 'Bm', rootPc: 11, quality: 'minor' },
    ],
  },
];

const PRESET_MAP = new Map<BackingLoopPresetId, BackingLoopPreset>(
  BACKING_LOOP_PRESETS.map((p) => [p.id, p]),
);

export function clampBackingBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 80;
  return Math.max(60, Math.min(120, Math.round(bpm)));
}

export function getBackingPreset(id: BackingLoopPresetId): BackingLoopPreset {
  return PRESET_MAP.get(id) ?? BACKING_LOOP_PRESETS[0];
}

export function computeBackingTick(
  preset: BackingLoopPreset,
  beatStep: number,
  countInBeats: number = 4,
): BackingTickEvent {
  const chords = preset.chords;
  if (beatStep < countInBeats) {
    return {
      barIndex: 0,
      beatInBar: beatStep % 4,
      currentChord: chords[0],
      nextChord: chords[1 % chords.length],
      isCountIn: true,
    };
  }

  const playBeat = beatStep - countInBeats;
  const rawBar = Math.floor(playBeat / 4);
  const barIndex = rawBar % chords.length;
  const beatInBar = playBeat % 4;
  return {
    barIndex,
    beatInBar,
    currentChord: chords[barIndex],
    nextChord: chords[(barIndex + 1) % chords.length],
    isCountIn: false,
  };
}

function getChordPluckNotes(chord: BackingChordStep): PluckEvent[] {
  const voicing = getVoicingInstance('5-string', chord.rootPc, chord.quality);
  const notes: PluckEvent[] = [];
  voicing.frets.forEach((f, stringIndex) => {
    if (f !== null) notes.push({ stringIndex, fret: f });
  });
  return notes;
}

export class BackingLoopEngine {
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private preset: BackingLoopPreset = BACKING_LOOP_PRESETS[0];
  private bpm = 80;
  private style: BackingLoopStyle = 'strum';
  private rhythmSection = false;
  private countInBeats = 4;
  private beatStep = 0;
  private onTick: ((event: BackingTickEvent) => void) | undefined;
  private chordNotesCache = new Map<string, PluckEvent[]>();

  public isPlaying(): boolean {
    return this.running;
  }

  public getBpm(): number {
    return this.bpm;
  }

  public getStyle(): BackingLoopStyle {
    return this.style;
  }

  public setBpm(bpm: number): void {
    this.bpm = clampBackingBpm(bpm);
  }

  public setStyle(style: BackingLoopStyle): void {
    this.style = style;
  }

  public setRhythmSection(enabled: boolean): void {
    this.rhythmSection = enabled;
    if (!enabled) {
      rhythmSectionSynth.stop();
    }
  }

  public start(options: BackingLoopStartOptions): void {
    this.stop();
    this.preset = getBackingPreset(options.presetId);
    this.bpm = clampBackingBpm(options.bpm ?? this.preset.defaultBpm);
    this.style = options.style ?? 'strum';
    this.rhythmSection = options.rhythmSection ?? false;
    this.countInBeats = options.countIn === false ? 0 : 4;
    this.onTick = options.onTick;
    this.beatStep = 0;
    this.running = true;
    this.stepLoop();
  }

  public stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      globalThis.clearTimeout(this.timerId);
      this.timerId = null;
    }
    acousticSynth.clearScheduled();
    rhythmSectionSynth.stop();
  }

  private resolveNotes(chord: BackingChordStep): PluckEvent[] {
    const key = `${chord.rootPc}:${chord.quality}`;
    const cached = this.chordNotesCache.get(key);
    if (cached) return cached;
    const notes = getChordPluckNotes(chord);
    this.chordNotesCache.set(key, notes);
    return notes;
  }

  private playBeatAudio(tick: BackingTickEvent): void {
    if (tick.isCountIn) {
      acousticSynth.playMetronomeClick(tick.beatInBar === 0, 0.26);
      return;
    }

    if (this.rhythmSection) {
      const beatMs = Math.round(60000 / this.bpm);
      rhythmSectionSynth.playBeat(tick.beatInBar, beatMs, tick.currentChord.rootPc);
    }

    const notes = this.resolveNotes(tick.currentChord);
    if (notes.length === 0) return;

    if (this.style === 'arpeggio') {
      const idx = tick.beatInBar % notes.length;
      const ev = notes[idx];
      const vel = tick.beatInBar === 0 ? 0.52 : 0.4;
      acousticSynth.pluck(ev.stringIndex, ev.fret, vel);
      return;
    }

    if (tick.beatInBar === 0) {
      acousticSynth.strum(notes, {
        direction: 'down',
        spreadMs: 22,
        velocityScale: 0.46,
        clearExisting: false,
      });
    } else if (tick.beatInBar === 2) {
      acousticSynth.strum(notes.slice(-3), {
        direction: 'down',
        spreadMs: 18,
        velocityScale: 0.34,
        clearExisting: false,
      });
    }
  }

  private stepLoop = (): void => {
    if (!this.running) return;
    const tick = computeBackingTick(this.preset, this.beatStep, this.countInBeats);
    this.beatStep += 1;

    this.playBeatAudio(tick);
    this.onTick?.(tick);

    if (!this.running) return;
    const beatMs = Math.round(60000 / this.bpm);
    this.timerId = globalThis.setTimeout(this.stepLoop, beatMs);
  };
}

export const backingLoop = new BackingLoopEngine();
