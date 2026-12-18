import { Compass, Eye, EyeOff, FileMusic, Map as MapIcon, Moon, Radio, Sun } from 'lucide-react';
import type { StudioTheme } from '@/features/fretboard-3d';
import { CURRICULUM_STAGES } from '@/features/music-theory';
import type { AppMode, CameraPreset, LearningStageId } from '@/shared';

interface TopNavBarProps {
  appMode: AppMode;
  stage: LearningStageId;
  cameraPreset: CameraPreset;
  studioTheme: StudioTheme;
  hudHidden: boolean;
  onSelectAppMode: (mode: AppMode) => void;
  onSelectStage: (stage: LearningStageId) => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onToggleStudioTheme: () => void;
  onToggleHud: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string; keyHint: string }> = [
  { id: 'pov', label: 'POV', keyHint: '1' },
  { id: 'front', label: '2D', keyHint: '2' },
  { id: 'studio', label: '3/4', keyHint: '3' },
];

export function TopNavBar({
  appMode,
  stage,
  cameraPreset,
  studioTheme,
  hudHidden,
  onSelectAppMode,
  onSelectStage,
  onSelectCamera,
  onToggleStudioTheme,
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
            <FileMusic size={14} />
            <span>Chạy Tab</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'path'}
            className={`mode-btn ${appMode === 'path' ? 'is-active' : ''}`}
            onClick={() => onSelectAppMode('path')}
          >
            <MapIcon size={14} />
            <span>Lộ trình</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'jam'}
            className={`mode-btn ${appMode === 'jam' ? 'is-active' : ''}`}
            onClick={() => onSelectAppMode('jam')}
          >
            <Radio size={14} />
            <span>Phòng Jam</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={appMode === 'lookup'}
            className={`mode-btn ${appMode === 'lookup' ? 'is-active' : ''}`}
            onClick={() => onSelectAppMode('lookup')}
          >
            <Compass size={14} />
            <span>Tra cứu</span>
          </button>
        </div>
      </div>

      {!hudHidden && appMode === 'lookup' && (
        <nav className="stage-stepper" aria-label="Bảng tra cứu cần đàn">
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
          onClick={onToggleStudioTheme}
          aria-label={studioTheme === 'loft' ? 'Chuyển sang Sân khấu tối' : 'Chuyển sang Xưởng đàn sáng'}
          title={studioTheme === 'loft' ? 'Chế độ Sân khấu tối' : 'Chế độ Sáng ấm (Sunlit Loft)'}
        >
          {studioTheme === 'loft' ? <Moon size={16} /> : <Sun size={16} />}
        </button>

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
