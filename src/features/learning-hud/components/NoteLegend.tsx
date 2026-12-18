import type { AppMode, ColorToneLayer, LearningStageId } from '@/shared';

interface NoteLegendProps {
  appMode: AppMode;
  stage: LearningStageId;
  colorTones?: ColorToneLayer;
}

export function NoteLegend({ appMode, stage, colorTones = 'none' }: NoteLegendProps) {
  if (appMode === 'path') {
    return (
      <div className="inline-legend" aria-label="Chú giải màu">
        <span className="legend-item">
          <span className="legend-dot is-root" />
          Chủ âm / Mục tiêu
        </span>
        <span className="legend-item">
          <span className="legend-dot is-heat-good" />
          Đúng
        </span>
        <span className="legend-item">
          <span className="legend-dot is-heat-weak" />
          Sai
        </span>
      </div>
    );
  }

  if (appMode === 'jam') {
    return (
      <div className="inline-legend" aria-label="Chú giải màu">
        <span className="legend-item">
          <span className="legend-dot is-root" />
          Chủ âm hợp âm
        </span>
        <span className="legend-item">
          <span className="legend-dot is-chord" />
          Nốt hợp âm
        </span>
        <span className="legend-item">
          <span className="legend-dot is-scale" />
          Khung thang âm
        </span>
        {colorTones !== 'none' && (
          <span className="legend-item">
            <span className="legend-dot is-color" />
            Nốt màu
          </span>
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
      {(stage === 'caged-penta' || stage === 'combined') && colorTones !== 'none' && (
        <span className="legend-item">
          <span className="legend-dot is-color" />
          Nốt màu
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
