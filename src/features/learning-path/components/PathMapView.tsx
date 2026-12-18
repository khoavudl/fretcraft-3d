import {
  Check,
  Ear,
  Flame,
  Grid,
  Hand,
  Layers,
  Lock,
  Mic,
  Monitor,
  Music,
  Play,
  Sparkles,
  Target,
  Triangle,
  Trophy,
  Zap,
} from 'lucide-react';
import { CURRICULUM_UNITS } from '../data/curriculumData';
import type {
  LearningProgressState,
  PathSummary,
  PracticeInputMode,
} from '../types';

interface PathMapViewProps {
  progress: LearningProgressState;
  summary: PathSummary;
  onSelectInputMode: (mode: PracticeInputMode) => void;
  onStartLesson: (lessonId: string) => void;
  onStartDailyReview: () => void;
  onStartSkipTest: (unitId: number) => void;
}

const UNIT_SHORT_TITLES: Record<number, string> = {
  1: 'Chương 1 · Dây 6 & 5',
  2: 'Chương 2 · Quãng 8',
  3: 'Chương 3 · Quãng & Tai',
  4: 'Chương 4 · Hòa âm & Triads',
  5: 'Chương 5 · CAGED & Penta',
  6: 'Chương 6 · Chord Tones',
  7: 'Chương 7 · Nốt màu & Solo',
};

const LESSON_SHORT_NAMES: Record<string, string> = {
  '1.1': '1.1 Dây 6 (0–5)',
  '1.2': '1.2 Dây 6 (0–12)',
  '1.3': '1.3 Dây 5 & Quãng 4',
  '2.1': '2.1 Quãng 8 chuẩn',
  '2.2': '2.2 Ngoại lệ dây 2',
  '2.3': '2.3 Khắp 6 dây',
  '3.1': '3.1 Quãng 4 & 5',
  '3.2': '3.2 Quãng 3 & b3',
  '3.3': '3.3 Quãng b7 & 7',
  '3.4': '3.4 Nghe & Bấm',
  '4.1': '4.1 Cụm I–IV–V',
  '4.2': '4.2 Song sinh Trưởng/Thứ',
  '4.3': '4.3 Triads 3-2-1',
  '4.4': '4.4 Triads 4-3-2',
  '5.1': '5.1 Box 1 & Em',
  '5.2': '5.2 Hỏi – Đáp',
  '5.3': '5.3 Major Penta',
  '5.4': '5.4 Chạy chéo 5 Box',
  '6.1': '6.1 Lock Am → F',
  '6.2': '6.2 Bắt bậc 3',
  '6.3': '6.3 Blues 12-Bar',
  '6.4': '6.4 Voice-Leading',
  '7.1': '7.1 Nốt Blues b5',
  '7.2': '7.2 Màu Dorian',
  '7.3': '7.3 Mixolydian',
  '7.4': '7.4 Solo bài thật',
};

const WINDING_OFFSETS = [0, 58, 78, 28, -38, -76, -46, 0] as const;
const NODE_ROW_PITCH = 114;
const SVG_CENTER_X = 160;

function renderUnitThemeIcon(unitId: number) {
  switch (unitId) {
    case 1:
      return <Music size={24} />;
    case 2:
      return <Layers size={24} />;
    case 3:
      return <Ear size={24} />;
    case 4:
      return <Triangle size={23} />;
    case 5:
      return <Grid size={23} />;
    case 6:
      return <Target size={24} />;
    default:
      return <Flame size={24} />;
  }
}

export function PathMapView({
  progress,
  summary,
  onSelectInputMode,
  onStartLesson,
  onStartDailyReview,
  onStartSkipTest,
}: PathMapViewProps) {
  let globalNodeIdx = 0;

  return (
    <div className="path-map-overlay" aria-label="Bản đồ lộ trình 7 chương">
      <div className="path-map-container">
        <div className="path-top-pill-bar">
          <div className="path-top-progress">
            <span className="path-progress-count">
              {summary.completedCount}/{summary.totalCount}
            </span>
            <div className="path-progress-track">
              <div
                className="path-progress-fill"
                style={{ width: `${summary.percent}%` }}
              />
            </div>
          </div>

          <div className="segmented-group" role="group" aria-label="Chế độ luyện tập">
            <button
              type="button"
              className={`seg-btn ${progress.inputMode === 'screen' ? 'is-active' : ''}`}
              onClick={() => onSelectInputMode('screen')}
              title="Không cầm đàn: bấm trực tiếp trên đàn 3D"
            >
              <Monitor size={13} />
              3D
            </button>
            <button
              type="button"
              className={`seg-btn ${progress.inputMode === 'real-guitar' ? 'is-active' : ''}`}
              onClick={() => onSelectInputMode('real-guitar')}
              title="Ôm đàn thật: đếm ngược rảnh tay"
            >
              <Hand size={13} />
              Rảnh tay
            </button>
            <button
              type="button"
              className={`seg-btn ${progress.inputMode === 'mic' ? 'is-active' : ''}`}
              onClick={() => onSelectInputMode('mic')}
              title="Ôm đàn thật: thu âm cao độ qua Micro"
            >
              <Mic size={13} />
              Mic
            </button>
          </div>

          <button
            type="button"
            className="primary-btn path-review-btn"
            onClick={onStartDailyReview}
            title="Ôn nhanh 3 phút (7 ô phím yếu nhất)"
          >
            <Zap size={14} />
            Ôn 3p
          </button>
        </div>

        <div className="duo-units-stack">
          {CURRICULUM_UNITS.map((unit) => {
            const unitCompleted = unit.lessons.every(
              (l) => progress.records[l.id]?.status === 'completed',
            );

            const nodeEntries = unit.lessons.map((lesson, idxInUnit) => {
              const offset = WINDING_OFFSETS[globalNodeIdx % WINDING_OFFSETS.length];
              globalNodeIdx += 1;
              return {
                lesson,
                offset,
                x: SVG_CENTER_X + offset,
                y: 38 + idxInUnit * NODE_ROW_PITCH,
              };
            });

            const svgHeight = Math.max(
              80,
              (nodeEntries.length - 1) * NODE_ROW_PITCH + 76,
            );

            return (
              <section key={unit.id} className="duo-unit-section">
                <div className={`duo-unit-banner is-theme-${unit.id}`}>
                  <div className="duo-banner-text">
                    <h2 className="duo-banner-title">
                      {UNIT_SHORT_TITLES[unit.id] ?? unit.title}
                    </h2>
                  </div>

                  {unitCompleted ? (
                    <span className="duo-unit-trophy" title="Đã hoàn thành chương!">
                      <Trophy size={16} />
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="duo-skip-pill"
                      onClick={() => onStartSkipTest(unit.id)}
                      title={unit.skipTestTitle}
                    >
                      <Sparkles size={13} />
                      Vượt cấp
                    </button>
                  )}
                </div>

                <div className="duo-path-track">
                  {nodeEntries.length > 1 && (
                    <svg
                      className="duo-svg-trail"
                      viewBox={`0 0 320 ${svgHeight}`}
                      width="320"
                      height={svgHeight}
                      aria-hidden="true"
                    >
                      {nodeEntries.slice(0, -1).map((cur, i) => {
                        const nxt = nodeEntries[i + 1];
                        const midY = (cur.y + nxt.y) / 2;
                        const d = `M ${cur.x} ${cur.y} C ${cur.x} ${midY}, ${nxt.x} ${midY}, ${nxt.x} ${nxt.y}`;
                        const curStatus = progress.records[cur.lesson.id]?.status;
                        const lit = curStatus === 'completed';
                        return (
                          <path
                            key={cur.lesson.id}
                            d={d}
                            className={`duo-trail-path ${lit ? 'is-lit' : ''}`}
                          />
                        );
                      })}
                    </svg>
                  )}

                  {nodeEntries.map(({ lesson, offset }) => {
                    const rec = progress.records[lesson.id];
                    const status = rec?.status ?? 'locked';
                    const isLocked = status === 'locked';
                    const isCompleted = status === 'completed';
                    const isActive = status === 'active';

                    return (
                      <div
                        key={lesson.id}
                        className="duo-node-wrap"
                        style={{ ['--node-offset' as string]: `${offset}px` }}
                      >
                        {isActive && (
                          <div className="duo-start-bubble" aria-hidden="true">
                            {summary.completedCount === 0 && lesson.id === '1.1'
                              ? 'BẮT ĐẦU'
                              : 'HỌC TIẾP'}
                          </div>
                        )}

                        <div className="duo-node-circle-shell">
                          {isActive && <span className="duo-node-ring" aria-hidden="true" />}

                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => onStartLesson(lesson.id)}
                            className={`duo-node-btn is-${status} is-theme-${unit.id}`}
                            title={`${lesson.title} — ${lesson.subtitle}`}
                            aria-label={`${lesson.title} (${isCompleted ? 'Đã xong' : isLocked ? 'Chưa mở' : 'Đang mở'})`}
                          >
                            {isCompleted ? (
                              <Check size={27} strokeWidth={3} />
                            ) : isLocked ? (
                              <Lock size={21} />
                            ) : summary.completedCount === 0 && lesson.id === '1.1' ? (
                              <Play size={25} fill="currentColor" className="duo-play-icon" />
                            ) : (
                              renderUnitThemeIcon(unit.id)
                            )}
                          </button>

                          {isCompleted && rec && rec.bestAccuracy > 0 && (
                            <span className="duo-score-badge">
                              {Math.round(rec.bestAccuracy * 100)}%
                            </span>
                          )}
                        </div>

                        <span className={`duo-node-label is-${status}`}>
                          {LESSON_SHORT_NAMES[lesson.id] ?? lesson.id}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
