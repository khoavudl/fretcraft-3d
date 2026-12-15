import { useState, type RefObject } from 'react';
import { Upload } from 'lucide-react';
import type { TabTheme } from '../types';

interface TabSheetViewProps {
  sheetRef: RefObject<HTMLDivElement>;
  scrollRef: RefObject<HTMLDivElement>;
  tabTheme: TabTheme;
  fileError: string | null;
  onFileDrop: (file: File) => void;
}

export function TabSheetView({
  sheetRef,
  scrollRef,
  tabTheme,
  fileError,
  onFileDrop,
}: TabSheetViewProps) {
  const [isDragging, setIsDragging] = useState(false);

  return (
    <section
      className={`tab-sheet-pane ${tabTheme === 'light' ? 'is-light' : 'is-dark'}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onFileDrop(file);
      }}
    >
      <div className="tab-sheet-hint">
        Kéo chuột trên tab để lặp đoạn A–B · Kéo thả file Guitar Pro (.gp, .gp5, .gpx) vào đây
      </div>

      {fileError && <div className="tab-error-banner">{fileError}</div>}

      <div ref={scrollRef} className="tab-scroll-viewport">
        <div ref={sheetRef} className="alphatab-surface" />
      </div>

      {isDragging && (
        <div className="tab-drop-overlay">
          <Upload size={28} />
          <span>Thả file Guitar Pro vào đây để mở bản Tab</span>
        </div>
      )}
    </section>
  );
}
