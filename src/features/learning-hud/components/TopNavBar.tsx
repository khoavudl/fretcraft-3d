import { Eye, EyeOff } from 'lucide-react';
import { CURRICULUM_STAGES } from '@/features/music-theory';
import { QUIZ_LEVELS, type QuizLevelId } from '@/features/practice-quiz';
import type { AppMode, CameraPreset, LearningStageId } from '@/shared';

interface TopNavBarProps {
  appMode: AppMode;
  stage: LearningStageId;
  quizLevel: QuizLevelId;
  cameraPreset: CameraPreset;
  hudHidden: boolean;
  onSelectAppMode: (mode: AppMode) => void;
  onSelectStage: (stage: LearningStageId) => void;
  onSelectQuizLevel: (level: QuizLevelId) => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onToggleHud: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string; keyHint: string }> = [
  { id: 'pov', label: 'POV', keyHint: '1' },
  { id: 'front', label: 'Phẳng', keyHint: '2' },
  { id: 'studio', label: '3/4', keyHint: '3' },
];

export function TopNavBar({
  appMode,
  stage,
  quizLevel,
  cameraPreset,
  hudHidden,
  onSelectAppMode,
  onSelectStage,
  onSelectQuizLevel,
  onSelectCamera,
  onToggleHud,
}: TopNavBarProps) {
  return (
    <header className="top-nav-bar">
      <div className="top-left-cluster">
        <span className="brand-wordmark">FretCraft</span>

        <div className="mode-switcher" role="tablist" aria-label="Chế độ học">
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'tab'}
            className={`mode-btn ${appMode === 'tab' ? 'is-active' : ''}`}
            onClick={() => onSelectAppMode('tab')}
          >
            Chạy Tab
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'explore'}
            className={`mode-btn ${appMode === 'explore' ? 'is-active' : ''}`}
            onClick={() => onSelectAppMode('explore')}
          >
            Khám phá
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'quiz'}
            className={`mode-btn ${appMode === 'quiz' ? 'is-active' : ''}`}
            onClick={() => onSelectAppMode('quiz')}
          >
            Luyện tập
          </button>
        </div>
      </div>

      {!hudHidden && appMode === 'explore' && (
        <nav className="stage-stepper" aria-label="Lộ trình học">
          {CURRICULUM_STAGES.map((item) => {
            const active = item.id === stage;
            return (
              <button
                key={item.id}
                type="button"
                className={`stage-pill ${active ? 'is-active' : ''}`}
                onClick={() => onSelectStage(item.id)}
                title={item.fullTitle}
              >
                {item.shortTitle}
              </button>
            );
          })}
        </nav>
      )}

      {!hudHidden && appMode === 'quiz' && (
        <nav className="stage-stepper" aria-label="Bài tập luyện phản xạ">
          {QUIZ_LEVELS.map((item) => {
            const active = item.id === quizLevel;
            return (
              <button
                key={item.id}
                type="button"
                className={`stage-pill ${active ? 'is-active' : ''}`}
                onClick={() => onSelectQuizLevel(item.id)}
                title={item.description}
              >
                {item.shortTitle}
              </button>
            );
          })}
        </nav>
      )}

      <div className="top-right-controls">
        <div className="cam-switcher" title="Góc nhìn Camera (phím 1, 2, 3)">
          {CAMERA_OPTIONS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              className={`seg-btn ${cameraPreset === cam.id ? 'is-active' : ''}`}
              onClick={() => onSelectCamera(cam.id)}
              title={`Góc nhìn ${cam.label} (Phím ${cam.keyHint})`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="icon-btn quiet"
          onClick={onToggleHud}
          aria-label={hudHidden ? 'Hiện thanh điều khiển' : 'Thu gọn thanh điều khiển'}
          title={hudHidden ? 'Hiện thanh điều khiển (H)' : 'Thu gọn (H)'}
        >
          {hudHidden ? <Eye size={16} /> : <EyeOff size={16} />}
        </button>
      </div>
    </header>
  );
}
