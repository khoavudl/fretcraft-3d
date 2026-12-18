import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  HelpCircle,
  RotateCcw,
  SkipForward,
  Trash2,
  Volume2,
} from 'lucide-react';
import { NoteLegend } from '@/features/learning-hud';
import { FLAT_NAMES, SHARP_NAMES, isNaturalPitchClass } from '@/features/music-theory';
import { STRING_LABELS } from '@/shared';
import type { PitchClass } from '@/shared';
import type {
  HeatmapData,
  QuizFeedback,
  QuizFretPreset,
  QuizQuestion,
  QuizSettings,
  SessionStats,
} from '../types';

interface QuizDockProps {
  settings: QuizSettings;
  question: QuizQuestion;
  feedback: QuizFeedback;
  showHint: boolean;
  stats: SessionStats;
  heatmap: HeatmapData;
  onAnswerPitchClass: (pc: PitchClass) => void;
  onReplayAudio: () => void;
  onSkip: () => void;
  onToggleHint: () => void;
  onResetHeatmap: () => void;
  onFretPresetChange: (preset: QuizFretPreset) => void;
  onToggleString: (stringIndex: number) => void;
  onStringPreset: (strings: number[]) => void;
  onNaturalsOnlyChange: (val: boolean) => void;
}

const ALL_PCS: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const FRET_PRESETS: QuizFretPreset[] = ['0-5', '0-12', '5-12', '0-20'];

export function QuizDock(props: QuizDockProps) {
  const { settings, question, feedback, stats, heatmap } = props;
  const [collapsed, setCollapsed] = useState(false);
  const noteNames = settings.accidentalMode === 'flat' ? FLAT_NAMES : SHARP_NAMES;
  const answerPool = settings.naturalsOnly
    ? ALL_PCS.filter((pc) => isNaturalPitchClass(pc))
    : ALL_PCS;

  const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
  const avgSec =
    stats.total > 0 ? (stats.totalReactionMs / stats.total / 1000).toFixed(1) : '0.0';
  const practicedCount = Object.keys(heatmap).length;

  const renderPromptTitle = () => {
    if (settings.level === 'heatmap') {
      return practicedCount > 0
        ? `Đã ghi nhận ${practicedCount} ô phím — bấm vào từng ô để nghe lại`
        : 'Chưa có dữ liệu luyện tập — hãy trả lời vài câu ở mục Tìm phím hoặc Đọc nốt';
    }
    if (question.kind === 'find-note') {
      return (
        <>
          Tìm <strong className="quiz-em">{question.targetName}</strong> trên{' '}
          <strong className="quiz-em">Dây {STRING_LABELS[question.targetString]}</strong>
        </>
      );
    }
    if (question.kind === 'name-note') {
      return (
        <>
          Dây <strong className="quiz-em">{STRING_LABELS[question.targetString]}</strong> ·{' '}
          <strong className="quiz-em">
            {question.targetFret === 0 ? 'Buông (0)' : `Ngăn ${question.targetFret}`}
          </strong>{' '}
          là nốt gì?
        </>
      );
    }
    if (question.kind === 'octave-hunt') {
      return (
        <>
          Tìm thêm <strong className="quiz-em">{question.targetGoal}</strong> vị trí nốt{' '}
          <strong className="quiz-em">{question.targetName}</strong> ({question.foundKeys.length}/
          {question.targetGoal})
        </>
      );
    }
    return null;
  };

  return (
    <section
      className={`studio-dock ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Bảng luyện tập phản xạ"
    >
      <div className="studio-dock-head">
        <div className="dock-head-left">
          <span className="quiz-prompt-text">{renderPromptTitle()}</span>
          {feedback ? (
            <span
              className={`quiz-feedback-pill ${
                feedback.type === 'correct' ? 'is-correct' : 'is-wrong'
              }`}
            >
              {feedback.message}
            </span>
          ) : (
            <NoteLegend appMode="path" stage="naturals" />
          )}
        </div>

        <div className="dock-head-right">
          <div className="quiz-stats-pills">
            <span className="stat-chip" title="Chuỗi đúng liên tiếp">
              <Flame size={13} className="stat-flame" />
              {stats.streak}
            </span>
            <span className="stat-chip">{accuracy}%</span>
            <span className="stat-chip">{avgSec}s</span>
          </div>
          <button
            type="button"
            className="dock-collapse-btn"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở bảng luyện tập' : 'Thu gọn bảng luyện tập'}
            title={collapsed ? 'Mở bảng luyện tập' : 'Thu gọn bảng luyện tập'}
          >
            {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      <div className="studio-dock-body">
        <div className="dock-row">
          {settings.level === 'name-note' && (
            <div className="dock-group">
              <span className="dock-label">Đáp án (phím A–G)</span>
              <div className="note-grid">
                {answerPool.map((pc) => (
                  <button
                    key={pc}
                    type="button"
                    className="answer-key-btn"
                    onClick={() => props.onAnswerPitchClass(pc)}
                  >
                    {noteNames[pc]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(settings.level === 'find-note' || settings.level === 'name-note') && (
            <>
              <div className="dock-group">
                <span className="dock-label">Phím</span>
                <div className="segmented-group">
                  {FRET_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`seg-btn ${settings.fretPreset === p ? 'is-active' : ''}`}
                      onClick={() => props.onFretPresetChange(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="dock-group">
                <span className="dock-label">Dây</span>
                <div className="string-picker-wrap">
                  <button
                    type="button"
                    className={`seg-btn ${
                      settings.enabledStrings.length === 2 &&
                      settings.enabledStrings[0] === 0 &&
                      settings.enabledStrings[1] === 1
                        ? 'is-active'
                        : ''
                    }`}
                    onClick={() => props.onStringPreset([0, 1])}
                  >
                    6 &amp; 5
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${
                      settings.enabledStrings.length === 6 ? 'is-active' : ''
                    }`}
                    onClick={() => props.onStringPreset([0, 1, 2, 3, 4, 5])}
                  >
                    6 dây
                  </button>
                  {[0, 1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`string-num-chip ${
                        settings.enabledStrings.includes(s) ? 'is-active' : ''
                      }`}
                      onClick={() => props.onToggleString(s)}
                      title={`Bật/tắt Dây ${STRING_LABELS[s]}`}
                    >
                      {6 - s}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {settings.level !== 'heatmap' && (
            <div className="dock-group">
              <span className="dock-label">Nốt</span>
              <button
                type="button"
                className={`toggle-btn ${settings.naturalsOnly ? 'is-active' : ''}`}
                onClick={() => props.onNaturalsOnlyChange(!settings.naturalsOnly)}
              >
                {settings.naturalsOnly ? 'Tự nhiên' : 'Đủ 12 nốt'}
              </button>
            </div>
          )}

          <div className="dock-actions">
            {settings.level === 'heatmap' ? (
              <button
                type="button"
                className="secondary-btn"
                onClick={props.onResetHeatmap}
                disabled={practicedCount === 0}
              >
                <Trash2 size={15} />
                Xóa dữ liệu
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={props.onReplayAudio}
                  title="Nghe lại (Space)"
                >
                  <Volume2 size={15} />
                  Nghe lại
                </button>
                {settings.level === 'find-note' && (
                  <button
                    type="button"
                    className={`toggle-btn ${props.showHint ? 'is-active' : ''}`}
                    onClick={props.onToggleHint}
                    title="Hiện tên 6 dây buông làm mốc"
                  >
                    <HelpCircle size={15} style={{ marginRight: 5 }} />
                    Gợi ý
                  </button>
                )}
                <button type="button" className="primary-btn" onClick={props.onSkip}>
                  {settings.level === 'octave-hunt' ? (
                    <RotateCcw size={15} />
                  ) : (
                    <SkipForward size={15} />
                  )}
                  Câu khác
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
