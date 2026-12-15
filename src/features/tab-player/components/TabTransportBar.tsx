import { useRef } from 'react';
import {
  FolderOpen,
  Moon,
  Pause,
  Play,
  Repeat,
  Square,
  Sun,
  Timer,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import type { TabNoteLabelMode } from '@/shared';
import { SAMPLE_TABS } from '../data/sampleTabs';
import type { AudioMixMode, TabTheme, TabTrackInfo } from '../types';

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
  tabTheme: TabTheme;
  noteLabelMode: TabNoteLabelMode;
  tracks: TabTrackInfo[];
  activeTrackIndex: number;
  activeTrack: TabTrackInfo | null;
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
  onSelectSample: (id: string) => void;
  onFileOpen: (file: File) => void;
  onThemeChange: (theme: TabTheme) => void;
  onNoteLabelModeChange: (mode: TabNoteLabelMode) => void;
}

const SPEED_PRESETS = [0.5, 0.75, 1];

export function TabTransportBar(props: TabTransportBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="tab-transport-bar">
      <div className="transport-cluster">
        <input
          ref={fileInputRef}
          type="file"
          accept=".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl,.cap"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) props.onFileOpen(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="secondary-btn compact"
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

      <div className="transport-cluster">
        <button
          type="button"
          className="primary-btn compact"
          disabled={!props.isReady}
          onClick={props.onTogglePlay}
          title="Phát / Tạm dừng (Space)"
        >
          {props.isPlaying ? <Pause size={14} /> : <Play size={14} />}
          {props.isPlaying ? 'Tạm dừng' : 'Phát'}
        </button>
        <button
          type="button"
          className="icon-btn compact"
          disabled={!props.isReady}
          onClick={props.onStop}
          title="Dừng về đầu bài"
        >
          <Square size={13} />
        </button>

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
            title={`Tốc độ: ${Math.round(props.speed * 100)}%`}
          />
          <span className="speed-readout">{Math.round(props.speed * 100)}%</span>
        </div>

        <button
          type="button"
          className={`icon-btn compact ${props.isLooping ? 'is-active' : ''}`}
          onClick={props.onToggleLoop}
          title="Lặp lại đoạn đã chọn (hoặc cả bài)"
        >
          <Repeat size={14} />
        </button>
        <button
          type="button"
          className={`icon-btn compact ${props.trainerEnabled ? 'is-active' : ''}`}
          onClick={props.onToggleTrainer}
          title="Tăng tốc tự động (+5% mỗi vòng lặp)"
        >
          <TrendingUp size={14} />
        </button>
        {props.hasRange && (
          <button
            type="button"
            className="icon-btn compact"
            onClick={props.onClearRange}
            title="Xóa đoạn A–B đã chọn"
          >
            <X size={14} />
          </button>
        )}

        <button
          type="button"
          className={`icon-btn compact ${props.countIn ? 'is-active' : ''}`}
          onClick={props.onToggleCountIn}
          title="Đếm nhịp 1-2-3-4 trước khi vào"
        >
          <Timer size={14} />
        </button>

        <button
          type="button"
          className={`icon-btn compact ${props.metronome ? 'is-active' : ''}`}
          onClick={props.onToggleMetronome}
          title="Tiếng gõ nhịp Metronome"
        >
          <Volume2 size={14} />
        </button>
      </div>

      <div className="transport-cluster transport-right">
        {props.tracks.length > 0 && (
          <select
            className="studio-select"
            value={props.activeTrackIndex}
            onChange={(e) => props.onSelectTrack(Number(e.target.value))}
            title="Chọn track hiển thị lên cần đàn 3D"
          >
            {props.tracks.map((t) => (
              <option key={t.index} value={t.index}>
                {t.name}
                {t.isPercussion ? ' (Trống)' : t.stringCount > 0 ? ` (${t.stringCount} dây)` : ''}
              </option>
            ))}
          </select>
        )}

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
  );
}
