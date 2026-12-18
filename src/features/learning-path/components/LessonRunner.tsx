import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Hand,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react';
import type { BackingTickEvent } from '@/features/acoustic-audio';
import { SHARP_NAMES } from '@/features/music-theory';
import type { QuizFeedback, QuizQuestion } from '@/features/practice-quiz';
import { STRING_LABELS, type PitchClass } from '@/shared';
import type {
  LessonDef,
  LessonDrillConfig,
  LessonStepKind,
  PracticeInputMode,
} from '../types';

interface LessonRunnerProps {
  title: string;
  subtitle: string;
  isLesson: boolean;
  lesson?: LessonDef;
  drillConfig: LessonDrillConfig;
  step: LessonStepKind;
  inputMode: PracticeInputMode;
  handsFreeSeconds: number;
  handsFreePaused: boolean;
  handsFreeCountdown: number;
  micActive: boolean;
  micError: string | null;
  micLiveNote: string | null;
  question: QuizQuestion | null;
  questionIndex: number;
  feedback: QuizFeedback;
  revealAnswer: boolean;
  jamPlaying: boolean;
  jamBpm: number;
  jamTick: BackingTickEvent | null;
  jamBarsDone: number;
  drillStats: {
    total: number;
    correct: number;
    accuracy: number;
    avgMs: number;
    passed: boolean;
  };
  nextLessonId: string | null;
  onExit: () => void;
  onSelectInputMode: (mode: PracticeInputMode) => void;
  onHandsFreeSecondsChange: (sec: number) => void;
  onPlayConceptSample: () => void;
  onStartDrill: () => void;
  onReplayDrillAudio: () => void;
  onToggleHandsFreePause: () => void;
  onSkipQuestion: () => void;
  onAnswerPitchClass: (pc: PitchClass) => void;
  onAdvanceToJam: () => void;
  onToggleJamLoop: () => void;
  onChangeJamBpm: (bpm: number) => void;
  onFinishToSummary: () => void;
  onStartNextLesson: (id: string) => void;
}

const STEP_LABELS: Array<{ id: LessonStepKind; label: string }> = [
  { id: 'concept', label: '1. Khái niệm' },
  { id: 'drill', label: '2. Phản xạ' },
  { id: 'constraint-jam', label: '3. Jam ràng buộc' },
  { id: 'summary', label: '4. Tổng kết' },
];

const PITCH_CLASSES: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function renderQuestionPrompt(q: QuizQuestion | null): string {
  if (!q) return '';
  switch (q.kind) {
    case 'find-note':
      return `Tìm nốt ${q.targetName} trên dây ${STRING_LABELS[q.targetString]}`;
    case 'name-note':
      return `Vị trí sáng (?) trên dây ${STRING_LABELS[q.targetString]} ngăn ${q.targetFret} là nốt gì?`;
    case 'octave-hunt':
      return `Từ gốc ${q.targetName}, tìm thêm ${q.targetGoal} vị trí quãng 8 (${q.foundKeys.length}/${q.targetGoal})`;
    case 'interval-hunt':
      return `Từ gốc R (${q.rootName}), bấm quãng ${q.targetIntervalLabel} (${q.targetName}) gần nhất`;
    case 'ear-to-fretboard':
      return `Nghe nốt ẩn trong khung (ngăn ${q.fretWindow[0]}–${q.fretWindow[1]}) rồi bấm lại đúng vị trí`;
    case 'guide-tone-drill':
      return `Hợp âm ${q.chordLabel}: bấm bậc ${q.targetIntervalLabel} (${q.targetName}) trong ngăn ${q.fretWindow[0]}–${q.fretWindow[1]}`;
  }
}

export function LessonRunner(props: LessonRunnerProps) {
  const {
    title,
    subtitle,
    isLesson,
    lesson,
    drillConfig,
    step,
    inputMode,
    handsFreeSeconds,
    handsFreePaused,
    handsFreeCountdown,
    micActive,
    micError,
    micLiveNote,
    question,
    questionIndex,
    feedback,
    revealAnswer,
    jamPlaying,
    jamBpm,
    jamTick,
    jamBarsDone,
    drillStats,
    nextLessonId,
  } = props;

  return (
    <section className="studio-dock lesson-runner-dock" aria-label="Phiên học Lộ trình">
      <div className="lesson-runner-head">
        <div className="lesson-head-left">
          <button
            type="button"
            className="pedal-icon-btn"
            onClick={props.onExit}
            title="Quay lại bản đồ 7 chương (Esc / Delete)"
            aria-label="Quay lại bản đồ"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <h2 className="lesson-runner-title">{title}</h2>
            <p className="lesson-runner-sub">{subtitle}</p>
          </div>
        </div>

        <div className="lesson-head-right">
          {isLesson && (
            <div className="lesson-progress-dots" aria-label="Tiến độ bài học">
              {STEP_LABELS.map((s) => (
                <span
                  key={s.id}
                  title={s.label}
                  className={`lesson-progress-dot ${step === s.id ? 'is-active' : ''}`}
                />
              ))}
            </div>
          )}

          <div className="segmented-group" role="group" aria-label="Chế độ học">
            <button
              type="button"
              className={`seg-btn ${inputMode === 'screen' ? 'is-active' : ''}`}
              onClick={() => props.onSelectInputMode('screen')}
              title="Không cầm đàn (bấm trực tiếp 3D)"
            >
              <Monitor size={13} />
              3D
            </button>
            <button
              type="button"
              className={`seg-btn ${inputMode === 'real-guitar' ? 'is-active' : ''}`}
              onClick={() => props.onSelectInputMode('real-guitar')}
              title="Ôm đàn thật (Rảnh tay)"
            >
              <Hand size={13} />
              Rảnh tay
            </button>
            <button
              type="button"
              className={`seg-btn ${inputMode === 'mic' ? 'is-active' : ''}`}
              onClick={() => props.onSelectInputMode('mic')}
              title="Ôm đàn thật (Mic)"
            >
              <Mic size={13} />
              Mic
            </button>
          </div>
        </div>
      </div>

      <div className="lesson-runner-body">
        {step === 'concept' && lesson && (
          <div className="lesson-panel">
            <div className="lesson-concept-card">
              <div className="lesson-rule-badge">{lesson.concept.ruleHighlight}</div>
              <p className="lesson-concept-summary">{lesson.concept.summary}</p>
            </div>
            <div className="lesson-panel-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={props.onPlayConceptSample}
              >
                <Volume2 size={15} />
                Nghe mẫu (R)
              </button>
              <button type="button" className="primary-btn" onClick={props.onStartDrill}>
                Vào luyện phản xạ (Space)
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}

        {step === 'drill' && (
          <div className="lesson-panel">
            <div className="lesson-drill-top">
              <div className="drill-question-box">
                <span className="drill-counter">
                  Câu {questionIndex + 1}/{drillConfig.questionCount}
                </span>
                <strong className="drill-prompt">{renderQuestionPrompt(question)}</strong>
                <span className="drill-instruction">{drillConfig.instruction}</span>
              </div>

              <div className="lesson-panel-actions">
                {inputMode === 'mic' && (
                  <div className={`mic-status-pill ${micError ? 'is-error' : micActive ? 'is-listening' : ''}`}>
                    {micError ? <MicOff size={14} /> : <Mic size={14} />}
                    <span>
                      {micError
                        ? micError
                        : micLiveNote
                          ? `Đang nghe: ${micLiveNote}`
                          : micActive
                            ? 'Mic đang bật — gảy 1 nốt đơn'
                            : 'Đang mở Mic...'}
                    </span>
                    {micError && (
                      <button
                        type="button"
                        className="seg-btn"
                        onClick={() => props.onSelectInputMode('real-guitar')}
                      >
                        Dùng Rảnh tay
                      </button>
                    )}
                  </div>
                )}

                {inputMode === 'real-guitar' && (
                  <>
                    <div className="segmented-group" title="Thời gian đếm ngược trước khi hiện đáp án">
                      {[2, 3, 4, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`seg-btn ${handsFreeSeconds === sec ? 'is-active' : ''}`}
                          onClick={() => props.onHandsFreeSecondsChange(sec)}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                    <span className="countdown-chip">
                      {revealAnswer ? 'Đối chiếu đáp án!' : `Còn ${handsFreeCountdown}s`}
                    </span>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={props.onToggleHandsFreePause}
                    >
                      {handsFreePaused ? <Play size={14} /> : <Pause size={14} />}
                      {handsFreePaused ? 'Tiếp' : 'Tạm dừng'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={props.onReplayDrillAudio}
                >
                  <RotateCcw size={14} />
                  Nghe (R)
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={props.onSkipQuestion}
                >
                  <SkipForward size={14} />
                  Qua câu
                </button>
                {isLesson && (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={props.onAdvanceToJam}
                  >
                    Sang Jam
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>

            {question?.kind === 'name-note' && inputMode === 'screen' && (
              <div className="note-grid">
                {PITCH_CLASSES.map((pc) => (
                  <button
                    key={pc}
                    type="button"
                    className="note-chip"
                    onClick={() => props.onAnswerPitchClass(pc)}
                  >
                    {SHARP_NAMES[pc]}
                  </button>
                ))}
              </div>
            )}

            {feedback && (
              <p className={`quiz-feedback is-${feedback.type}`}>{feedback.message}</p>
            )}
          </div>
        )}

        {step === 'constraint-jam' && lesson && (
          <div className="lesson-panel">
            <div className="jam-constraint-box">
              <div className="jam-constraint-text">
                <span className="lesson-rule-badge">Ràng buộc (Constraint)</span>
                <strong>{lesson.jam.constraintText}</strong>
                {lesson.jam.fretWindow && (
                  <span className="jam-window-pill">
                    Khóa ngăn {lesson.jam.fretWindow[0]}–{lesson.jam.fretWindow[1]}
                  </span>
                )}
                {inputMode === 'mic' && (
                  <span className="drill-instruction">
                    (Mic tự tạm tắt ở bước Jam để tránh tạp âm)
                  </span>
                )}
              </div>

              <div className="jam-live-status">
                <div className="beat-dots" aria-label="Nhịp 4 phách">
                  {[0, 1, 2, 3].map((b) => (
                    <span
                      key={b}
                      className={`beat-dot ${
                        jamTick && jamTick.beatInBar === b
                          ? jamTick.isCountIn
                            ? 'is-countin'
                            : 'is-active'
                          : ''
                      }`}
                    />
                  ))}
                </div>
                {jamTick ? (
                  <span className="jam-chord-next">
                    {jamTick.isCountIn
                      ? `Vào nhịp: ${jamTick.beatInBar + 1}/4 → ${jamTick.currentChord.label}`
                      : `${jamTick.currentChord.label} → ${jamTick.nextChord.label} (Ô ${jamBarsDone}/${lesson.jam.targetBars})`}
                  </span>
                ) : (
                  <span className="jam-chord-next">
                    Nhấn Play (Space) · ↑/↓ chỉnh BPM ({jamBpm})
                  </span>
                )}
              </div>
            </div>

            <div className="lesson-panel-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={props.onToggleJamLoop}
              >
                {jamPlaying ? <Square size={14} /> : <Play size={14} />}
                {jamPlaying ? 'Dừng Loop (Space)' : 'Chạy Loop (Space)'}
              </button>

              <div className="bpm-stepper">
                <button
                  type="button"
                  className="seg-btn icon-only"
                  onClick={() => props.onChangeJamBpm(jamBpm - 5)}
                  aria-label="Giảm 5 BPM"
                >
                  <Minus size={12} />
                </button>
                <span className="bpm-readout">{jamBpm}</span>
                <button
                  type="button"
                  className="seg-btn icon-only"
                  onClick={() => props.onChangeJamBpm(jamBpm + 5)}
                  aria-label="Tăng 5 BPM"
                >
                  <Plus size={12} />
                </button>
              </div>

              <button
                type="button"
                className="primary-btn"
                onClick={props.onFinishToSummary}
              >
                <CheckCircle2 size={15} />
                Hoàn thành bài
              </button>
            </div>
          </div>
        )}

        {step === 'summary' && (
          <div className="lesson-panel lesson-summary-panel">
            <div className="summary-metrics">
              <div className="summary-metric">
                <span>Độ chính xác</span>
                <strong>{drillStats.accuracy}%</strong>
              </div>
              <div className="summary-metric">
                <span>Phản xạ TB</span>
                <strong>{drillStats.avgMs} ms</strong>
              </div>
              <div className="summary-metric">
                <span>Trạng thái</span>
                <strong>
                  {drillStats.passed ? 'Đạt chuẩn mở khóa!' : 'Cần ôn thêm để đạt chuẩn'}
                </strong>
              </div>
            </div>

            <div className="lesson-panel-actions">
              <button type="button" className="secondary-btn" onClick={props.onExit}>
                Về bản đồ
              </button>
              {nextLessonId && drillStats.passed && (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => props.onStartNextLesson(nextLessonId)}
                >
                  Bài tiếp theo ({nextLessonId})
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
