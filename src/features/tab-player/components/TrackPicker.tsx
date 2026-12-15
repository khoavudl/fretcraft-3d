import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { TabTrackInfo } from '../types';

interface TrackPickerProps {
  tracks: TabTrackInfo[];
  activeTrackIndex: number;
  volumes: Record<number, number>;
  onSelectTrack: (idx: number) => void;
  onVolumeChange: (idx: number, volume: number) => void;
}

function trackLabel(t: TabTrackInfo): string {
  return `${t.name}${t.isPercussion ? ' (Trống)' : t.stringCount > 0 ? ` (${t.stringCount} dây)` : ''}`;
}

export function TrackPicker({
  tracks,
  activeTrackIndex,
  volumes,
  onSelectTrack,
  onVolumeChange,
}: TrackPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const active = tracks.find((t) => t.index === activeTrackIndex);

  return (
    <div className="track-picker" ref={rootRef}>
      <button
        type="button"
        className="track-picker-trigger"
        onClick={() => setOpen((v) => !v)}
        title="Chọn track hiển thị lên cần đàn 3D và chỉnh volume từng track"
        aria-expanded={open}
      >
        <span className="track-picker-name">{active ? trackLabel(active) : 'Track'}</span>
        <ChevronDown size={13} />
      </button>

      {open && (
        <div className="track-picker-menu" role="listbox">
          {tracks.map((t) => {
            const vol = volumes[t.index] ?? 1;
            const isActive = t.index === activeTrackIndex;
            return (
              <div
                key={t.index}
                role="option"
                aria-selected={isActive}
                className={`track-row ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTrack(t.index)}
              >
                <span className="track-row-name">{trackLabel(t)}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={vol}
                  className="track-volume"
                  aria-label={`Volume ${t.name}`}
                  title={`Volume: ${Math.round(vol * 100)}%`}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onVolumeChange(t.index, Number(e.target.value))}
                />
                <span className="track-row-vol">{Math.round(vol * 100)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
