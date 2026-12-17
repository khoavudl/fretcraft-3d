import { useState, type RefObject } from 'react';
import { Upload } from 'lucide-react';
import type { TabLayoutMode, TabTheme } from '../types';

interface TabSheetViewProps {
  sheetRef: RefObject<HTMLDivElement>;
  scrollRef: RefObject<HTMLDivElement>;
  tabTheme: TabTheme;
  tabLayoutMode: TabLayoutMode;
  fileError: string | null;
  onFileDrop: (file: File) => void;
}

export function TabSheetView({
  sheetRef,
  scrollRef,
  tabTheme,
  tabLayoutMode,
  fileError,
  onFileDrop,
}: TabSheetViewProps) {
  const [isDragging, setIsDragging] = useState(false);

  return (
    <section
      className={`tab-sheet-pane ${tabTheme === 'light' ? 'is-light' : 'is-dark'} ${
        tabLayoutMode === 'strip' ? 'is-strip' : ''
      }`}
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
