import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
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
import type { TabLayoutMode, TabLookaheadMode, TabNoteLabelMode } from '@/shared';
import { SAMPLE_TABS } from '../data/sampleTabs';
import type {
  AudioMixMode,
  SoundFontQuality,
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
  tabTheme: TabTheme;
  noteLabelMode: TabNoteLabelMode;
  tabLayoutMode: TabLayoutMode;
  lookaheadMode: TabLookaheadMode;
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
  onSelectSample: (id: string) => void;
  onFileOpen: (file: File) => void;
  onThemeChange: (theme: TabTheme) => void;
  onNoteLabelModeChange: (mode: TabNoteLabelMode) => void;
  onTabLayoutModeChange: (mode: TabLayoutMode) => void;
  onLookaheadModeChange: (mode: TabLookaheadMode) => void;
}

const SPEED_PRESETS = [0.5, 0.75, 1];

export function TabTransportBar(props: TabTransportBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const hasActiveExtra =
    props.trainerEnabled ||
    props.countIn ||
    props.metronome ||
    props.mixMode !== 'full' ||
    props.soundFontQuality !== 'hq' ||
    props.lookaheadMode !== 'phrase' ||
    props.noteLabelMode !== 'note';

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  return (
    <div ref={barRef} className="tab-transport-bar">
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
          className="secondary-btn compact transport-desktop-only"
          onClick={() => fileInputRef.current?.click()}
          title="Mở file Guitar Pro (.gp, .gp5, .gpx, MusicXML)"
        >
          <FolderOpen size={14} />
          Mở .gp
        </button>

        <div className="studio-select-wrap">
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
          <ChevronDown size={13} className="studio-select-chevron" aria-hidden="true" />
        </div>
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

        <div className="segmented-group compact transport-desktop-only" title="Tốc độ phát">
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
        </div>

        <button
          type="button"
          className={`icon-btn compact transport-desktop-only ${props.isLooping ? 'is-active' : ''}`}
          onClick={props.onToggleLoop}
          aria-label="Lặp lại đoạn đã chọn"
          title="Lặp lại đoạn đã chọn (hoặc cả bài)"
        >
          <Repeat size={14} />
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

        <div
          className="segmented-group compact transport-desktop-only"
          title="Bố cục Tab: Trang nhiều dòng hoặc 1 dòng chạy ngang"
        >
          <button
            type="button"
            className={`seg-btn ${props.tabLayoutMode === 'page' ? 'is-active' : ''}`}
            onClick={() => props.onTabLayoutModeChange('page')}
          >
            Trang
          </button>
          <button
            type="button"
            className={`seg-btn ${props.tabLayoutMode === 'strip' ? 'is-active' : ''}`}
            onClick={() => props.onTabLayoutModeChange('strip')}
          >
            1 dòng
          </button>
        </div>

        <button
          type="button"
          className={`icon-btn compact ${settingsOpen || hasActiveExtra ? 'is-active' : ''}`}
          onClick={() => setSettingsOpen((v) => !v)}
          aria-expanded={settingsOpen}
          aria-label={settingsOpen ? 'Đóng cài đặt tab' : 'Cài đặt tab'}
          title="Cài đặt tốc độ, đếm nhịp, hiển thị 3D & âm thanh"
        >
          <SlidersHorizontal size={14} />
        </button>
      </div>

      {settingsOpen && (
        <>
          <div
            className="transport-settings-backdrop"
            onClick={() => setSettingsOpen(false)}
            aria-hidden="true"
          />
          <div
            className="transport-settings-panel"
            role="dialog"
            aria-label="Cài đặt Tab"
          >
            <div className="transport-settings-head">
              <span className="transport-settings-title">Cài đặt Tab</span>
              <button
                type="button"
                className="icon-btn compact"
                onClick={() => setSettingsOpen(false)}
                aria-label="Đóng cài đặt tab"
              >
                <X size={15} />
              </button>
            </div>

            <div className="transport-settings-body">
              <div className="settings-row">
                <span className="settings-label">Tốc độ</span>
                <div className="settings-control settings-control--grow">
                  <input
                    type="range"
                    min={0.25}
                    max={1.25}
                    step={0.05}
                    value={props.speed}
                    onChange={(e) => props.onSpeedChange(Number(e.target.value))}
                    className="speed-slider settings-speed-slider"
                    aria-label="Tốc độ phát"
                  />
                  <span className="speed-readout">{Math.round(props.speed * 100)}%</span>
                </div>
              </div>

              <div className="settings-row settings-row--practice">
                <span className="settings-label">Luyện tập</span>
                <div className="settings-pill-group">
                  <button
                    type="button"
                    className={`settings-pill-btn settings-mobile-only ${props.isLooping ? 'is-active' : ''}`}
                    onClick={props.onToggleLoop}
                  >
                    <Repeat size={13} />
                    Lặp
                  </button>
                  <button
                    type="button"
                    className={`settings-pill-btn ${props.countIn ? 'is-active' : ''}`}
                    onClick={props.onToggleCountIn}
                    title="Đếm 1 ô nhịp trước khi vào bài"
                  >
                    <Timer size={13} />
                    Đếm nhịp
                  </button>
                  <button
                    type="button"
                    className={`settings-pill-btn ${props.metronome ? 'is-active' : ''}`}
                    onClick={props.onToggleMetronome}
                    title="Tiếng gõ giữ nhịp theo BPM"
                  >
                    <Volume2 size={13} />
                    Metronome
                  </button>
                  <button
                    type="button"
                    className={`settings-pill-btn ${props.trainerEnabled ? 'is-active' : ''}`}
                    onClick={props.onToggleTrainer}
                    title="Tự tăng +5% tốc độ mỗi vòng lặp"
                  >
                    <TrendingUp size={13} />
                    Tăng tốc
                  </button>
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Trộn tiếng</span>
                <div className="segmented-group compact">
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
                  >
                    Tắt đàn
                  </button>
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Hiển thị 3D</span>
                <div className="settings-control">
                  <div className="segmented-group compact">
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
                  <div className="segmented-group compact">
                    <button
                      type="button"
                      className={`seg-btn ${props.lookaheadMode === 'single' ? 'is-active' : ''}`}
                      onClick={() => props.onLookaheadModeChange('single')}
                    >
                      1 nốt
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${props.lookaheadMode === 'phrase' ? 'is-active' : ''}`}
                      onClick={() => props.onLookaheadModeChange('phrase')}
                    >
                      Cả bộ
                    </button>
                  </div>
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Giao diện Tab</span>
                <div className="settings-control">
                  <div className="segmented-group compact settings-mobile-only">
                    <button
                      type="button"
                      className={`seg-btn ${props.tabLayoutMode === 'page' ? 'is-active' : ''}`}
                      onClick={() => props.onTabLayoutModeChange('page')}
                    >
                      Trang
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${props.tabLayoutMode === 'strip' ? 'is-active' : ''}`}
                      onClick={() => props.onTabLayoutModeChange('strip')}
                    >
                      1 dòng
                    </button>
                  </div>
                  <div className="segmented-group compact">
                    <button
                      type="button"
                      className={`seg-btn ${props.tabTheme === 'dark' ? 'is-active' : ''}`}
                      onClick={() => props.onThemeChange('dark')}
                    >
                      <Moon size={12} />
                      Tối
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${props.tabTheme === 'light' ? 'is-active' : ''}`}
                      onClick={() => props.onThemeChange('light')}
                    >
                      <Sun size={12} />
                      Sáng
                    </button>
                  </div>
                </div>
              </div>

              <div className="settings-row">
                <span className="settings-label">Âm thanh</span>
                <div className="settings-control">
                  <div className="segmented-group compact">
                    <button
                      type="button"
                      className={`seg-btn ${props.soundFontQuality === 'hq' ? 'is-active' : ''}`}
                      disabled={props.soundFontProgress !== null}
                      onClick={() => props.onSoundFontQualityChange('hq')}
                    >
                      {props.soundFontProgress !== null
                        ? `HQ ${props.soundFontProgress}%`
                        : 'HQ Band'}
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${props.soundFontQuality === 'lite' ? 'is-active' : ''}`}
                      disabled={props.soundFontProgress !== null}
                      onClick={() => props.onSoundFontQualityChange('lite')}
                    >
                      Nhẹ
                    </button>
                  </div>
                </div>
              </div>

              <div className="settings-footer-row">
                {props.activeTrack && (
                  <span className="settings-tuning-note">{props.activeTrack.tuningLabel}</span>
                )}
                <button
                  type="button"
                  className="secondary-btn compact settings-mobile-only"
                  onClick={() => {
                    setSettingsOpen(false);
                    fileInputRef.current?.click();
                  }}
                >
                  <FolderOpen size={14} />
                  Mở file .gp
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
