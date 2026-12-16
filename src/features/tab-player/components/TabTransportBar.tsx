import { useRef, useState } from 'react';
import {
  FolderOpen,
  Moon,
  Pause,
  Play,
  Repeat,
  SlidersHorizontal,
  Square,
  Sun,
  Timer,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import type { TabNoteLabelMode } from '@/shared';
import { SAMPLE_TABS } from '../data/sampleTabs';
import type {
  AudioMixMode,
  SoundFontQuality,
  StudioFxPreset,
  TabTheme,
  TabTrackInfo,
} from '../types';
import { TrackPicker } from './TrackPicker';

interface TabTransportBarProps {
  isReady: boolean;
  isPlaying: boolean;
  speed: number;
  isLooping: boolean;
  hasRange: boolean;
  countIn: boolean;
  metronome: boolean;
  trainerEnabled: boolean;
  mixMode: AudioMixMode;
  soundFontQuality: SoundFontQuality;
  soundFontProgress: number | null;
  studioFxPreset: StudioFxPreset;
  tabTheme: TabTheme;
  noteLabelMode: TabNoteLabelMode;
  tracks: TabTrackInfo[];
  activeTrackIndex: number;
  activeTrack: TabTrackInfo | null;
  trackVolumes: Record<number, number>;
  onTrackVolumeChange: (idx: number, volume: number) => void;
  activeSampleId: string;
  onTogglePlay: () => void;
  onStop: () => void;
  onSpeedChange: (speed: number) => void;
  onToggleLoop: () => void;
  onToggleTrainer: () => void;
  onClearRange: () => void;
  onToggleCountIn: () => void;
  onToggleMetronome: () => void;
  onSelectTrack: (idx: number) => void;
  onMixModeChange: (mode: AudioMixMode) => void;
  onSoundFontQualityChange: (quality: SoundFontQuality) => void;
  onStudioFxPresetChange: (preset: StudioFxPreset) => void;
  onSelectSample: (id: string) => void;
  onFileOpen: (file: File) => void;
  onThemeChange: (theme: TabTheme) => void;
  onNoteLabelModeChange: (mode: TabNoteLabelMode) => void;
}

const SPEED_PRESETS = [0.5, 0.75, 1];

export function TabTransportBar(props: TabTransportBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const hasActiveExtra =
    props.isLooping ||
    props.trainerEnabled ||
    props.countIn ||
    props.metronome ||
    props.mixMode !== 'full' ||
    props.soundFontQuality === 'hq' ||
    Math.abs(props.speed - 1) > 0.01;

  return (
    <div className={`tab-transport-bar ${moreOpen ? 'is-expanded' : ''}`}>
      <div className="transport-cluster transport-files">
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) props.onFileOpen(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="secondary-btn compact transport-extra"
          onClick={() => fileInputRef.current?.click()}
          title="Mở file Guitar Pro (.gp, .gp5, .gpx, MusicXML)"
        >
          <FolderOpen size={14} />
          Mở .gp
        </button>

        <select
          className="studio-select"
          value={props.activeSampleId}
          onChange={(e) => {
            if (e.target.value !== 'custom') {
              props.onSelectSample(e.target.value);
            }
          }}
          aria-label="Chọn bài tập mẫu"
        >
          {props.activeSampleId === 'custom' && (
            <option value="custom">File đang mở</option>
          )}
          {SAMPLE_TABS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </div>

      <div className="transport-cluster transport-playback">
        <button
          type="button"
          className="primary-btn compact"
          disabled={!props.isReady}
          onClick={props.onTogglePlay}
          aria-label={props.isPlaying ? 'Tạm dừng' : 'Phát'}
          title="Phát / Tạm dừng (Space)"
        >
          {props.isPlaying ? <Pause size={14} /> : <Play size={14} />}
          <span className="play-label">{props.isPlaying ? 'Tạm dừng' : 'Phát'}</span>
        </button>
        <button
          type="button"
          className="icon-btn compact"
          disabled={!props.isReady}
          onClick={props.onStop}
          aria-label="Dừng về đầu bài"
          title="Dừng về đầu bài"
        >
          <Square size={13} />
        </button>

        <div className="transport-extra-group">
          <div className="segmented-group compact" title="Tốc độ phát">
            {SPEED_PRESETS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={`seg-btn ${Math.abs(props.speed - sp) < 0.01 ? 'is-active' : ''}`}
                onClick={() => props.onSpeedChange(sp)}
              >
                {Math.round(sp * 100)}%
              </button>
            ))}
            <input
              type="range"
              min={0.25}
              max={1.25}
              step={0.05}
              value={props.speed}
              onChange={(e) => props.onSpeedChange(Number(e.target.value))}
              className="speed-slider"
              aria-label="Tốc độ phát"
              title={`Tốc độ: ${Math.round(props.speed * 100)}%`}
            />
            <span className="speed-readout">{Math.round(props.speed * 100)}%</span>
          </div>

          <button
            type="button"
            className={`icon-btn compact ${props.isLooping ? 'is-active' : ''}`}
            onClick={props.onToggleLoop}
            aria-label="Lặp lại đoạn đã chọn"
            title="Lặp lại đoạn đã chọn (hoặc cả bài)"
          >
            <Repeat size={14} />
          </button>
          <button
            type="button"
            className={`icon-btn compact ${props.trainerEnabled ? 'is-active' : ''}`}
            onClick={props.onToggleTrainer}
            aria-label="Tăng tốc tự động"
            title="Tăng tốc tự động (+5% mỗi vòng lặp)"
          >
            <TrendingUp size={14} />
          </button>
          {props.hasRange && (
            <button
              type="button"
              className="icon-btn compact"
              onClick={props.onClearRange}
              aria-label="Xóa đoạn A-B đã chọn"
              title="Xóa đoạn A–B đã chọn"
            >
              <X size={14} />
            </button>
          )}

          <button
            type="button"
            className={`icon-btn compact ${props.countIn ? 'is-active' : ''}`}
            onClick={props.onToggleCountIn}
            aria-label="Đếm nhịp trước khi vào"
            title="Đếm nhịp 1-2-3-4 trước khi vào"
          >
            <Timer size={14} />
          </button>

          <button
            type="button"
            className={`icon-btn compact ${props.metronome ? 'is-active' : ''}`}
            onClick={props.onToggleMetronome}
            aria-label="Tiếng gõ nhịp Metronome"
            title="Tiếng gõ nhịp Metronome"
          >
            <Volume2 size={14} />
          </button>
        </div>
      </div>

      <div className="transport-cluster transport-right">
        {props.tracks.length > 0 && (
          <TrackPicker
            tracks={props.tracks}
            activeTrackIndex={props.activeTrackIndex}
            volumes={props.trackVolumes}
            onSelectTrack={props.onSelectTrack}
            onVolumeChange={props.onTrackVolumeChange}
          />
        )}

        <button
          type="button"
          className={`icon-btn compact transport-more-btn ${moreOpen || hasActiveExtra ? 'is-active' : ''}`}
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-label={moreOpen ? 'Ẩn tùy chọn tab' : 'Mở thêm tùy chọn tab'}
          title="Tốc độ, lặp đoạn, trộn tiếng và giao diện tab"
        >
          <SlidersHorizontal size={14} />
        </button>

        <div className="transport-extra-group">
          <div className="segmented-group compact" title="Chế độ trộn tiếng">
            <button
              type="button"
              className={`seg-btn ${props.mixMode === 'full' ? 'is-active' : ''}`}
              onClick={() => props.onMixModeChange('full')}
            >
              Band
            </button>
            <button
              type="button"
              className={`seg-btn ${props.mixMode === 'solo' ? 'is-active' : ''}`}
              onClick={() => props.onMixModeChange('solo')}
            >
              Solo
            </button>
            <button
              type="button"
              className={`seg-btn ${props.mixMode === 'backing' ? 'is-active' : ''}`}
              onClick={() => props.onMixModeChange('backing')}
              title="Tắt tiếng guitar chính để bạn tự đánh đè lên"
            >
              Tắt đàn
            </button>
          </div>

          <div className="segmented-group compact" title="Chất lượng bộ âm thanh SoundFont">
            <button
              type="button"
              className={`seg-btn ${props.soundFontQuality === 'lite' ? 'is-active' : ''}`}
              disabled={props.soundFontProgress !== null}
              onClick={() => props.onSoundFontQualityChange('lite')}
              title="Bộ âm thanh mặc định nhẹ (sonivox.sf2, ~1.3 MB)"
            >
              Nhẹ
            </button>
            <button
              type="button"
              className={`seg-btn ${props.soundFontQuality === 'hq' ? 'is-active' : ''}`}
              disabled={props.soundFontProgress !== null}
              onClick={() => props.onSoundFontQualityChange('hq')}
              title="Bộ âm thanh cả band chất lượng cao (MuseScore_General.sf3, ~38 MB — tải một lần khi chọn)"
            >
              {props.soundFontProgress !== null ? `HQ ${props.soundFontProgress}%` : 'HQ Band'}
            </button>
          </div>

          <div className="segmented-group compact" title="Không gian âm thanh (EQ + Compressor + Reverb/Echo)">
            <button
              type="button"
              className={`seg-btn ${props.studioFxPreset === 'dry' ? 'is-active' : ''}`}
              onClick={() => props.onStudioFxPresetChange('dry')}
              title="Khô: tắt toàn bộ hiệu ứng, nghe mộc nguyên bản để soi nốt"
            >
              Khô
            </button>
            <button
              type="button"
              className={`seg-btn ${props.studioFxPreset === 'studio' ? 'is-active' : ''}`}
              onClick={() => props.onStudioFxPresetChange('studio')}
              title="Studio: EQ ấm + Compressor + Room Reverb sạch (cắt bass 250 Hz) + Stereo Delay siêu mảnh"
            >
              Studio
            </button>
            <button
              type="button"
              className={`seg-btn ${props.studioFxPreset === 'live' ? 'is-active' : ''}`}
              onClick={() => props.onStudioFxPresetChange('live')}
              title="Live: Reverb sân khấu Unplugged rộng + Stereo Echo ấm cho tiếng dày và phiêu"
            >
              Live
            </button>
          </div>

          <div className="segmented-group compact" title="Hiển thị trên nốt 3D">
            <button
              type="button"
              className={`seg-btn ${props.noteLabelMode === 'note' ? 'is-active' : ''}`}
              onClick={() => props.onNoteLabelModeChange('note')}
            >
              Nốt
            </button>
            <button
              type="button"
              className={`seg-btn ${props.noteLabelMode === 'fret' ? 'is-active' : ''}`}
              onClick={() => props.onNoteLabelModeChange('fret')}
            >
              Ngăn
            </button>
          </div>

          {props.activeTrack && (
            <span className="tuning-text" title="Lên dây & Capo của track đang chọn">
              {props.activeTrack.tuningLabel}
            </span>
          )}

          <button
            type="button"
            className="icon-btn compact"
            onClick={() =>
              props.onThemeChange(props.tabTheme === 'dark' ? 'light' : 'dark')
            }
            aria-label={
              props.tabTheme === 'dark' ? 'Đổi nền Tab sang sáng' : 'Đổi nền Tab sang tối'
            }
            title={
              props.tabTheme === 'dark'
                ? 'Đổi nền Tab sang sáng'
                : 'Đổi nền Tab sang tối'
            }
          >
            {props.tabTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}
