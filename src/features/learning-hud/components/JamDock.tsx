import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Drum,
  Guitar,
  ListMusic,
  Lock,
  Minus,
  Palette,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  BACKING_LOOP_PRESETS,
  getBackingPreset,
  type BackingLoopPresetId,
  type BackingLoopStyle,
  type BackingTickEvent,
} from '@/features/acoustic-audio';
import { STRING_LABELS } from '@/shared';
import type { ColorToneLayer, LabelMode, PluckedNoteInfo } from '@/shared';
import {
  JAM_EXERCISES,
  getJamExerciseById,
  type JamSubMode,
} from '../data/jamExercises';
import { NoteLegend } from './NoteLegend';

interface JamDockProps {
  subMode: JamSubMode;
  activeExerciseId: string;
  loopPlaying: boolean;
  presetId: BackingLoopPresetId;
  bpm: number;
  style: BackingLoopStyle;
  positionLock: boolean;
  fretWindow: [number, number];
  colorTones: ColorToneLayer;
  labelMode: LabelMode;
  tick: BackingTickEvent | null;
  barsDone: number;
  activeStepIndex: number;
  leadAudioEnabled: boolean;
  leadTone: 'acoustic' | 'electric';
  rhythmEnabled: boolean;
  activeNote: PluckedNoteInfo | null;
  onSubModeChange: (mode: JamSubMode) => void;
  onSelectExercise: (id: string) => void;
  onToggleLoop: () => void;
  onSelectPreset: (id: BackingLoopPresetId) => void;
  onChangeBpm: (bpm: number) => void;
  onChangeStyle: (style: BackingLoopStyle) => void;
  onTogglePositionLock: (val: boolean) => void;
  onChangeFretWindow: (win: [number, number]) => void;
  onColorTonesChange: (layer: ColorToneLayer) => void;
  onLabelModeChange: (mode: LabelMode) => void;
  onToggleLeadAudio: () => void;
  onLeadToneChange: (tone: 'acoustic' | 'electric') => void;
  onToggleRhythm: () => void;
  onAuditionNote: (stringIndex: number, fret: number) => void;
}

type OpenPopover = 'picker' | 'color' | 'settings' | null;

const COLOR_TONE_OPTIONS: Array<{ id: ColorToneLayer; label: string; hint: string }> = [
  { id: 'none', label: 'Tắt', hint: 'Chỉ 5 nốt khung Pentatonic' },
  { id: 'blues', label: 'Blues b5', hint: 'Thêm nốt Blue Note (b5)' },
  { id: 'aeolian', label: 'Aeolian', hint: 'Thứ tự nhiên (+2, +b6)' },
  { id: 'dorian', label: 'Dorian', hint: 'Màu Thứ sáng (+2, +6)' },
  { id: 'mixolydian', label: 'Mixolydian', hint: 'Màu Rock (+4, +b7)' },
];

const FRET_WINDOWS: Array<{ label: string; value: [number, number] }> = [
  { label: '0–4', value: [0, 4] },
  { label: '5–8', value: [5, 8] },
  { label: '7–10', value: [7, 10] },
  { label: '9–12', value: [9, 12] },
];

const STRING_TAB_NAMES: ReadonlyArray<{ stringIndex: number; name: string }> = [
  { stringIndex: 5, name: 'e' },
  { stringIndex: 4, name: 'B' },
  { stringIndex: 3, name: 'G' },
  { stringIndex: 2, name: 'D' },
  { stringIndex: 1, name: 'A' },
  { stringIndex: 0, name: 'E' },
];

export function JamDock(props: JamDockProps) {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-height: 520px)').matches,
  );
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const dockRef = useRef<HTMLElement | null>(null);
  const activeColRef = useRef<HTMLButtonElement | null>(null);

  const preset = getBackingPreset(props.presetId);
  const activeExercise = getJamExerciseById(props.activeExerciseId);
  const activeExerciseIndex = JAM_EXERCISES.findIndex((e) => e.id === activeExercise.id);
  const exerciseCompleted = props.barsDone >= activeExercise.targetBars;

  useEffect(() => {
    if (props.activeStepIndex >= 0 && activeColRef.current) {
      activeColRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [props.activeStepIndex]);

  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [openPopover]);

  const togglePopover = (target: Exclude<OpenPopover, null>) => {
    setOpenPopover((cur) => (cur === target ? null : target));
  };

  const numBarsInSteps = Math.max(
    1,
    Math.ceil(activeExercise.steps.length / activeExercise.stepsPerBar),
  );

  const pickerLabel =
    props.subMode === 'exercise'
      ? `#${activeExerciseIndex + 1} ${activeExercise.title}`
      : preset.name;

  return (
    <section
      ref={dockRef}
      className={`studio-dock pedalboard-dock ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Phòng Jam ứng biến"
    >
      {/* Floating Popovers above Pedalboard */}
      {!collapsed && openPopover === 'picker' && (
        <div className="pedal-popover is-wide" role="dialog" aria-label="Chọn bài hoặc vòng hợp âm">
          {props.subMode === 'exercise' ? (
            <div className="pedal-popover-list">
              {JAM_EXERCISES.map((ex, idx) => {
                const active = ex.id === activeExercise.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    className={`pedal-list-item ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      props.onSelectExercise(ex.id);
                      setOpenPopover(null);
                    }}
                  >
                    <span className="pedal-item-num">#{idx + 1}</span>
                    <span className="pedal-item-title">{ex.title}</span>
                    <span className="pedal-item-meta">{ex.level} · {ex.bpm} BPM</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="pedal-popover-list">
              {BACKING_LOOP_PRESETS.map((p) => {
                const active = p.id === props.presetId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`pedal-list-item ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      props.onSelectPreset(p.id);
                      setOpenPopover(null);
                    }}
                  >
                    <span className="pedal-item-title">{p.name}</span>
                    <span className="pedal-item-meta">{p.defaultBpm} BPM</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!collapsed && openPopover === 'color' && (
        <div className="pedal-popover" role="dialog" aria-label="Chọn nốt màu">
          <div className="pedal-popover-list">
            {COLOR_TONE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`pedal-list-item ${props.colorTones === opt.id ? 'is-active' : ''}`}
                onClick={() => {
                  props.onColorTonesChange(opt.id);
                  setOpenPopover(null);
                }}
              >
                <span className="pedal-item-title">{opt.label}</span>
                <span className="pedal-item-meta">{opt.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!collapsed && openPopover === 'settings' && (
        <div className="pedal-popover is-settings" role="dialog" aria-label="Tùy chỉnh Phòng Jam">
          <div className="pedal-settings-grid">
            <div className="pedal-setting-row">
              <span>Điệu đệm</span>
              <div className="segmented-group">
                <button
                  type="button"
                  className={`seg-btn ${props.style === 'strum' ? 'is-active' : ''}`}
                  onClick={() => props.onChangeStyle('strum')}
                >
                  Quạt
                </button>
                <button
                  type="button"
                  className={`seg-btn ${props.style === 'arpeggio' ? 'is-active' : ''}`}
                  onClick={() => props.onChangeStyle('arpeggio')}
                >
                  Rải
                </button>
              </div>
            </div>

            <div className="pedal-setting-row">
              <span>Nhãn chấm</span>
              <div className="segmented-group">
                <button
                  type="button"
                  className={`seg-btn ${props.labelMode === 'note' ? 'is-active' : ''}`}
                  onClick={() => props.onLabelModeChange('note')}
                >
                  Nốt
                </button>
                <button
                  type="button"
                  className={`seg-btn ${props.labelMode === 'interval' ? 'is-active' : ''}`}
                  onClick={() => props.onLabelModeChange('interval')}
                >
                  Bậc
                </button>
              </div>
            </div>

            <div className="pedal-setting-row">
              <span>Vùng ngăn</span>
              <div className="segmented-group">
                {FRET_WINDOWS.map((fw) => {
                  const active =
                    props.fretWindow[0] === fw.value[0] &&
                    props.fretWindow[1] === fw.value[1];
                  return (
                    <button
                      key={fw.label}
                      type="button"
                      className={`seg-btn ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        if (!props.positionLock) props.onTogglePositionLock(true);
                        props.onChangeFretWindow(fw.value);
                      }}
                    >
                      {fw.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {props.subMode === 'exercise' && (
              <div className="pedal-exercise-note">
                <strong>{activeExercise.task}</strong>
                <span>{activeExercise.tip}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slim Top Status Bar */}
      <div className="studio-dock-head pedal-head">
        <div className="dock-head-left">
          <NoteLegend appMode="jam" stage="caged-penta" colorTones={props.colorTones} />
          {props.subMode === 'exercise' && exerciseCompleted && (
            <span className="jam-done-pill">
              <CheckCircle2 size={12} />
              Đủ {activeExercise.targetBars} ô
            </span>
          )}
        </div>

        <div className="dock-head-right">
          {props.activeNote && (
            <div className="note-readout">
              <span className="readout-pos">
                {STRING_LABELS[props.activeNote.stringIndex]}·{props.activeNote.fret}
              </span>
              <span className="readout-note">{props.activeNote.noteNameWithOctave}</span>
              <span className="readout-interval">{props.activeNote.intervalLabel}</span>
            </div>
          )}
          <button
            type="button"
            className="dock-collapse-btn"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở bảng điều khiển' : 'Thu gọn bảng điều khiển'}
          >
            {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      {/* Main 1-Row Pedalboard */}
      <div className="studio-dock-body pedal-body">
        <div className="pedalboard-row">
          <button
            type="button"
            className={`stomp-play-btn ${props.loopPlaying ? 'is-playing' : ''}`}
            onClick={props.onToggleLoop}
            title={props.loopPlaying ? 'Dừng Jam (Space)' : 'Chạy Jam (Space)'}
            aria-label={props.loopPlaying ? 'Dừng Jam' : 'Chạy Jam'}
          >
            {props.loopPlaying ? <Square size={15} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>

          <div className="segmented-group" role="tablist" aria-label="Chế độ Phòng Jam">
            <button
              type="button"
              role="tab"
              aria-selected={props.subMode === 'improvise'}
              className={`seg-btn ${props.subMode === 'improvise' ? 'is-active' : ''}`}
              onClick={() => {
                props.onSubModeChange('improvise');
                setOpenPopover(null);
              }}
              title="Ứng biến tự do trên vòng hợp âm"
            >
              <Sparkles size={12} />
              Tự do
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={props.subMode === 'exercise'}
              className={`seg-btn ${props.subMode === 'exercise' ? 'is-active' : ''}`}
              onClick={() => {
                props.onSubModeChange('exercise');
                setOpenPopover(null);
              }}
              title="Tập solo có line TAB dẫn đường"
            >
              <ListMusic size={12} />
              Theo bài
            </button>
          </div>

          <button
            type="button"
            className={`pedal-picker-trigger ${openPopover === 'picker' ? 'is-open' : ''}`}
            onClick={() => togglePopover('picker')}
            title={props.subMode === 'exercise' ? activeExercise.task : preset.description}
          >
            <span className="pedal-picker-text">{pickerLabel}</span>
            <ChevronUp size={13} className="pedal-picker-caret" />
          </button>

          <div className="bpm-stepper" title="Tốc độ (phím ↑ / ↓)">
            <button
              type="button"
              className="seg-btn icon-only"
              onClick={() => props.onChangeBpm(props.bpm - 5)}
              aria-label="Giảm 5 BPM"
            >
              <Minus size={12} />
            </button>
            <span className="bpm-readout">{props.bpm}</span>
            <button
              type="button"
              className="seg-btn icon-only"
              onClick={() => props.onChangeBpm(props.bpm + 5)}
              aria-label="Tăng 5 BPM"
            >
              <Plus size={12} />
            </button>
          </div>

          {props.loopPlaying && props.tick && (
            <div className="jam-live-status">
              <div className="beat-dots">
                {[0, 1, 2, 3].map((b) => (
                  <span
                    key={b}
                    className={`beat-dot ${
                      props.tick?.beatInBar === b
                        ? props.tick.isCountIn
                          ? 'is-countin'
                          : 'is-active'
                        : ''
                    }`}
                  />
                ))}
              </div>
              <span className="jam-chord-next">
                {props.tick.isCountIn
                  ? `${props.tick.beatInBar + 1}/4`
                  : `${props.tick.currentChord.label} → ${props.tick.nextChord.label}`}
              </span>
            </div>
          )}

          <div className="pedal-icons-cluster">
            <button
              type="button"
              className={`pedal-icon-btn ${props.rhythmEnabled ? 'is-on-amber' : ''}`}
              onClick={props.onToggleRhythm}
              title="Trống & Bass nền (Bật / Tắt)"
              aria-label="Trống & Bass nền"
            >
              <Drum size={15} />
            </button>

            {props.subMode === 'exercise' && (
              <>
                <button
                  type="button"
                  className={`pedal-icon-btn ${props.leadAudioEnabled ? 'is-on-mint' : ''}`}
                  onClick={props.onToggleLeadAudio}
                  title="Tiếng Lead mẫu (Bật / Tắt)"
                  aria-label="Tiếng Lead mẫu"
                >
                  {props.leadAudioEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>

                {props.leadAudioEnabled && (
                  <button
                    type="button"
                    className={`pedal-icon-btn ${props.leadTone === 'electric' ? 'is-on-violet' : 'is-on-amber'}`}
                    onClick={() =>
                      props.onLeadToneChange(props.leadTone === 'electric' ? 'acoustic' : 'electric')
                    }
                    title={`Âm sắc Lead: ${props.leadTone === 'electric' ? 'Electric Overdrive' : 'Acoustic Steel'} (bấm để đổi)`}
                    aria-label="Đổi tiếng đàn Electric / Acoustic"
                  >
                    {props.leadTone === 'electric' ? <Zap size={14} /> : <Guitar size={14} />}
                    <span className="pedal-micro-tag">
                      {props.leadTone === 'electric' ? 'E' : 'A'}
                    </span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              className={`pedal-icon-btn ${props.positionLock ? 'is-on-teal' : ''}`}
              onClick={() => props.onTogglePositionLock(!props.positionLock)}
              title="Position Lock — Khóa vùng ngăn tập trung"
              aria-label="Position Lock"
            >
              {props.positionLock ? <Lock size={14} /> : <Unlock size={14} />}
              {props.positionLock && (
                <span className="pedal-micro-tag">
                  {props.fretWindow[0]}–{props.fretWindow[1]}
                </span>
              )}
            </button>

            <button
              type="button"
              className={`pedal-icon-btn ${props.colorTones !== 'none' ? 'is-on-violet' : ''} ${openPopover === 'color' ? 'is-popover-open' : ''}`}
              onClick={() => togglePopover('color')}
              title={`Nốt màu: ${props.colorTones === 'none' ? 'Tắt' : props.colorTones}`}
              aria-label="Chọn nốt màu"
            >
              <Palette size={15} />
            </button>

            <button
              type="button"
              className={`pedal-icon-btn ${openPopover === 'settings' ? 'is-popover-open' : ''}`}
              onClick={() => togglePopover('settings')}
              title="Tùy chỉnh (Điệu đệm, Nhãn Nốt/Bậc, Vùng ngăn, Mẹo bài tập)"
              aria-label="Tùy chỉnh Phòng Jam"
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>
        </div>

        {/* Guided 1-line TAB strip in Exercise mode */}
        {props.subMode === 'exercise' && (
          <div className="jam-tab-strip" aria-label="Dòng TAB 1 hàng theo nhịp">
            <div className="jam-tab-labels" aria-hidden="true">
              <span className="jam-tab-bar-head" />
              {STRING_TAB_NAMES.map((st) => (
                <span key={st.stringIndex} className="jam-tab-string-label">
                  {st.name}
                </span>
              ))}
            </div>

            <div className="jam-tab-scroll">
              {Array.from({ length: numBarsInSteps }).map((_, barIdx) => {
                const start = barIdx * activeExercise.stepsPerBar;
                const barSteps = activeExercise.steps.slice(
                  start,
                  start + activeExercise.stepsPerBar,
                );
                const chord = preset.chords[barIdx % preset.chords.length];
                return (
                  <div key={barIdx} className="jam-tab-bar">
                    <div className="jam-tab-bar-head">
                      <span>{barIdx + 1}</span>
                      <strong>{chord.label}</strong>
                    </div>
                    <div className="jam-tab-cols">
                      {barSteps.map((step, offset) => {
                        const globalIdx = start + offset;
                        const isCurrent = globalIdx === props.activeStepIndex;
                        const note = step.note;
                        return (
                          <button
                            key={globalIdx}
                            ref={isCurrent ? activeColRef : undefined}
                            type="button"
                            disabled={!note}
                            onClick={() =>
                              note && props.onAuditionNote(note.stringIndex, note.fret)
                            }
                            className={`jam-tab-col ${isCurrent ? 'is-current' : ''} ${
                              note ? 'has-note' : ''
                            }`}
                            title={
                              note
                                ? `Nghe thử: Dây ${6 - note.stringIndex} Ngăn ${note.fret}`
                                : 'Nghỉ'
                            }
                          >
                            {STRING_TAB_NAMES.map((st) => {
                              const hit = note && note.stringIndex === st.stringIndex;
                              return (
                                <span key={st.stringIndex} className="jam-tab-cell">
                                  {hit ? (
                                    <span className="jam-tab-note-num">
                                      {note.fret}
                                      {note.technique && note.technique !== 'normal'
                                        ? note.technique === 'hammer'
                                          ? 'h'
                                          : note.technique === 'pull'
                                            ? 'p'
                                            : note.technique === 'slide'
                                              ? '/'
                                              : note.technique === 'bend'
                                                ? 'b'
                                                : note.technique === 'vibrato'
                                                  ? '~'
                                                  : ''
                                        : ''}
                                    </span>
                                  ) : (
                                    <span className="jam-tab-dash" />
                                  )}
                                </span>
                              );
                            })}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
