import type { QuizLevelId } from '@/features/practice-quiz';
import type { AppMode, LearningStageId } from '@/shared';

interface NoteLegendProps {
  appMode: AppMode;
  stage: LearningStageId;
  quizLevel: QuizLevelId;
}

export function NoteLegend({ appMode, stage, quizLevel }: NoteLegendProps) {
  if (appMode === 'quiz') {
    return (
      <div className="inline-legend" aria-label="Chú giải màu">
        {quizLevel === 'heatmap' ? (
          <>
            <span className="legend-item">
              <span className="legend-dot is-heat-good" />
              Thuộc chắc
            </span>
            <span className="legend-item">
              <span className="legend-dot is-heat-mid" />
              Cần ôn
            </span>
            <span className="legend-item">
              <span className="legend-dot is-heat-weak" />
              Hay nhầm
            </span>
          </>
        ) : (
          <>
            <span className="legend-item">
              <span className="legend-dot is-root" />
              Câu hỏi
            </span>
            <span className="legend-item">
              <span className="legend-dot is-heat-good" />
              Đúng
            </span>
            <span className="legend-item">
              <span className="legend-dot is-heat-weak" />
              Sai
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="inline-legend" aria-label="Chú giải màu">
      <span className="legend-item">
        <span className="legend-dot is-root" />
        Chủ âm
      </span>
      {(stage === 'voicings' || stage === 'caged-penta' || stage === 'combined') && (
        <span className="legend-item">
          <span className="legend-dot is-chord" />
          Hợp âm
        </span>
      )}
      {(stage === 'caged-penta' || stage === 'combined') && (
        <span className="legend-item">
          <span className="legend-dot is-scale" />
          Thang âm
        </span>
      )}
      {stage === 'combined' && (
        <span className="legend-item">
          <span className="legend-dot is-slide" />
          Điểm trượt
        </span>
      )}
      {stage === 'naturals' && (
        <span className="legend-item">
          <span className="legend-dot is-natural" />
          Tự nhiên
        </span>
      )}
    </div>
  );
}
