import { Lightbulb } from 'lucide-react';
import { STRING_LABELS } from '@/shared';
import type { PluckedNoteInfo } from '@/shared';

interface TheoryTipBarProps {
  tip: string;
  activeNote: PluckedNoteInfo | null;
}

export function TheoryTipBar({ tip, activeNote }: TheoryTipBarProps) {
  return (
    <div className="theory-tip-bar">
      <div className="tip-text-wrap">
        <Lightbulb size={15} className="tip-icon" />
        <p className="tip-text">{tip}</p>
      </div>

      {activeNote && (
        <div className="note-readout">
          <span className="readout-pos">
            Dây {STRING_LABELS[activeNote.stringIndex]} ·{' '}
            {activeNote.fret === 0 ? 'Buông (0)' : `Ngăn ${activeNote.fret}`}
          </span>
          <span className="readout-note">{activeNote.noteNameWithOctave}</span>
          <span className="readout-interval">{activeNote.intervalLabel}</span>
        </div>
      )}
    </div>
  );
}
