import { useState } from 'react';
import { ChevronDown, ChevronUp, Music, Volume2, Waves } from 'lucide-react';
import {
  FLAT_NAMES,
  PENTATONIC_BOX_CAGED_MAP,
  SHARP_NAMES,
} from '@/features/music-theory';
import { STRING_LABELS } from '@/shared';
import type {
  AccidentalMode,
  ChordQuality,
  ColorToneLayer,
  CombinedMode,
  FretRangePreset,
  LabelMode,
  LearningState,
  PentatonicBox,
  PentatonicScaleMode,
  PitchClass,
  PluckedNoteInfo,
  TriadInversionSelection,
  TriadStringSet,
  VoicingGroup,
} from '@/shared';
import { NoteLegend } from './NoteLegend';

interface ControlDockProps {
  state: LearningState;
  tip: string;
  activeNote: PluckedNoteInfo | null;
  onRootChange: (pc: PitchClass) => void;
  onQualityChange: (q: ChordQuality) => void;
  onAccidentalChange: (mode: AccidentalMode) => void;
  onLabelModeChange: (mode: LabelMode) => void;
  onFretRangeChange: (range: FretRangePreset) => void;
  onNaturalsOnlyChange: (val: boolean) => void;
  onShowOctaveLinksChange: (val: boolean) => void;
  onVoicingGroupChange: (g: VoicingGroup) => void;
  onTriadInversionChange: (inv: TriadInversionSelection) => void;
  onTriadStringSetChange: (set: TriadStringSet) => void;
  onPentatonicModeChange: (mode: PentatonicScaleMode) => void;
  onPentatonicBoxChange: (box: 'ALL' | PentatonicBox) => void;
  onShowCagedOnPentaChange: (val: boolean) => void;
  onCombinedModeChange: (mode: CombinedMode) => void;
  onShowChordTonesInCombinedChange: (val: boolean) => void;
  onColorTonesChange: (layer: ColorToneLayer) => void;
  onStrum: () => void;
  onArpeggio: () => void;
}

const PITCH_CLASSES: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const VOICING_GROUPS: Array<{ id: VoicingGroup; label: string }> = [
  { id: '6-string', label: '6 dây' },
  { id: '5-string', label: '5 dây' },
  { id: '4-string', label: '4 dây (D)' },
  { id: '4-string-drop2', label: '4 dây (Drop-2)' },
  { id: '3-string-triad', label: '3 dây (Triad)' },
];

const QUALITIES: Array<{ id: ChordQuality; label: string }> = [
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor' },
  { id: '7', label: '7' },
  { id: 'maj7', label: 'Maj7' },
  { id: 'm7', label: 'm7' },
];

const COMBINED_MODES: Array<{ id: CombinedMode; label: string }> = [
  { id: 'extended', label: 'Chạy chéo' },
  { id: '1+2', label: 'Box 1–2' },
  { id: '2+3', label: 'Box 2–3' },
  { id: '3+4', label: 'Box 3–4' },
  { id: '4+5', label: 'Box 4–5' },
  { id: '5+1', label: 'Box 5–1' },
];

const TRIAD_STRING_SETS: Array<{ id: TriadStringSet; label: string }> = [
  { id: '3-2-1', label: '3–2–1' },
  { id: '4-3-2', label: '4–3–2' },
  { id: '5-4-3', label: '5–4–3' },
];

const COLOR_TONE_OPTIONS: Array<{ id: ColorToneLayer; label: string }> = [
  { id: 'none', label: 'Tắt' },
  { id: 'blues', label: '+Blues b5' },
  { id: 'aeolian', label: '+Aeolian' },
  { id: 'dorian', label: '+Dorian' },
  { id: 'mixolydian', label: '+Mixo' },
];

export function ControlDock(props: ControlDockProps) {
  const { state, tip, activeNote } = props;
  const noteNames = state.accidentalMode === 'flat' ? FLAT_NAMES : SHARP_NAMES;
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-height: 520px)').matches,
  );

  const renderKeyPicker = (label: string) => (
    <div className="note-grid" role="group" aria-label={label} title={label}>
      {PITCH_CLASSES.map((pc) => (
        <button
          key={pc}
          type="button"
          className={`note-chip ${state.rootPc === pc ? 'is-active' : ''}`}
          onClick={() => props.onRootChange(pc)}
        >
          {noteNames[pc]}
        </button>
      ))}
    </div>
  );

  const renderLabelModeToggle = (includeFinger: boolean) => (
    <div className="segmented-group" role="group" aria-label="Nhãn hiển thị" title="Nhãn trên chấm tròn">
      <button
        type="button"
        className={`seg-btn ${state.labelMode === 'note' ? 'is-active' : ''}`}
        onClick={() => props.onLabelModeChange('note')}
      >
        Nốt
      </button>
      <button
        type="button"
        className={`seg-btn ${state.labelMode === 'interval' ? 'is-active' : ''}`}
        onClick={() => props.onLabelModeChange('interval')}
      >
        Bậc
      </button>
      {includeFinger && (
        <button
          type="button"
          className={`seg-btn ${state.labelMode === 'finger' ? 'is-active' : ''}`}
          onClick={() => props.onLabelModeChange('finger')}
        >
          Ngón
        </button>
      )}
    </div>
  );

  const renderAccidentalToggle = () => (
    <div className="segmented-group" role="group" aria-label="Dấu hóa" title="Dấu hóa (# / b)">
      <button
        type="button"
        className={`seg-btn ${state.accidentalMode === 'sharp' ? 'is-active' : ''}`}
        onClick={() => props.onAccidentalChange('sharp')}
      >
        #
      </button>
      <button
        type="button"
        className={`seg-btn ${state.accidentalMode === 'flat' ? 'is-active' : ''}`}
        onClick={() => props.onAccidentalChange('flat')}
      >
        b
      </button>
    </div>
  );

  const renderColorToneToggle = () => (
    <div className="segmented-group" role="group" aria-label="Nốt màu" title="Cộng thêm nốt màu">
      {COLOR_TONE_OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          className={`seg-btn ${(state.colorTones ?? 'none') === opt.id ? 'is-active' : ''}`}
          onClick={() => props.onColorTonesChange(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  return (
    <section
      className={`studio-dock ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Bảng tra cứu cần đàn"
    >
      <div className="studio-dock-head">
        <div className="dock-head-left">
          <p className="tip-text">{tip}</p>
          <NoteLegend appMode="lookup" stage={state.stage} colorTones={state.colorTones} />
        </div>

        <div className="dock-head-right">
          {activeNote && (
            <div className="note-readout">
              <span className="readout-pos">
                Dây {STRING_LABELS[activeNote.stringIndex]} ·{' '}
                {activeNote.fret === 0 ? 'Buông' : `Ngăn ${activeNote.fret}`}
              </span>
              <span className="readout-note">{activeNote.noteNameWithOctave}</span>
              <span className="readout-interval">{activeNote.intervalLabel}</span>
            </div>
          )}
          <button
            type="button"
            className="dock-collapse-btn"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Mở bảng điều khiển' : 'Thu gọn bảng điều khiển'}
            title={collapsed ? 'Mở bảng điều khiển' : 'Thu gọn bảng điều khiển'}
          >
            {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>
      </div>

      <div className="studio-dock-body">
        {state.stage === 'naturals' && (
          <div className="dock-row">
            <div className="segmented-group" title="Phạm vi ngăn">
              {(['0-5', '0-12', '0-20'] as FretRangePreset[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`seg-btn ${state.fretRange === r ? 'is-active' : ''}`}
                  onClick={() => props.onFretRangeChange(r)}
                >
                  Ngăn {r}
                </button>
              ))}
            </div>

            <div className="segmented-group" title="Bộ lọc nốt">
              <button
                type="button"
                className={`seg-btn ${state.naturalsOnly ? 'is-active' : ''}`}
                onClick={() => props.onNaturalsOnlyChange(true)}
              >
                Tự nhiên
              </button>
              <button
                type="button"
                className={`seg-btn ${!state.naturalsOnly ? 'is-active' : ''}`}
                onClick={() => props.onNaturalsOnlyChange(false)}
              >
                Đủ 12 nốt
              </button>
            </div>

            {!state.naturalsOnly && renderAccidentalToggle()}
            {renderKeyPicker('Chủ âm')}
          </div>
        )}

        {state.stage === 'octaves' && (
          <div className="dock-row">
            {renderKeyPicker('Chọn nốt cần tìm')}

            <button
              type="button"
              className={`toggle-btn ${state.showOctaveLinks ? 'is-active' : ''}`}
              onClick={() => props.onShowOctaveLinksChange(!state.showOctaveLinks)}
            >
              Nối quãng 8
            </button>

            <div className="dock-actions">
              <button type="button" className="primary-btn" onClick={props.onStrum} title="Nghe chuỗi quãng 8">
                <Volume2 size={15} />
                Nghe
              </button>
            </div>
          </div>
        )}

        {state.stage === 'voicings' && (
          <div className="dock-row">
            {renderKeyPicker('Chủ âm')}

            <div className="segmented-group" title="Thế tay hợp âm">
              {VOICING_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`seg-btn ${state.voicingGroup === g.id ? 'is-active' : ''}`}
                  onClick={() => props.onVoicingGroupChange(g.id)}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="segmented-group" title="Chất hợp âm">
              {QUALITIES.filter((q) =>
                state.voicingGroup === '3-string-triad'
                  ? q.id === 'major' || q.id === 'minor'
                  : true,
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={`seg-btn ${state.quality === q.id ? 'is-active' : ''}`}
                  onClick={() => props.onQualityChange(q.id)}
                >
                  {q.label}
                </button>
              ))}
            </div>

            {state.voicingGroup === '3-string-triad' && (
              <>
                <div className="segmented-group" title="Bộ 3 dây Triad">
                  {TRIAD_STRING_SETS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`seg-btn ${(state.triadStringSet ?? '3-2-1') === s.id ? 'is-active' : ''}`}
                      onClick={() => props.onTriadStringSetChange(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="segmented-group" title="Thế đảo Triad">
                  {([0, 1, 2, 'ALL'] as TriadInversionSelection[]).map((inv) => (
                    <button
                      key={String(inv)}
                      type="button"
                      className={`seg-btn ${state.triadInversion === inv ? 'is-active' : ''}`}
                      onClick={() => props.onTriadInversionChange(inv)}
                    >
                      {inv === 'ALL' ? 'Cả 3' : inv === 0 ? 'Gốc' : `Đảo ${inv}`}
                    </button>
                  ))}
                </div>
              </>
            )}

            {renderLabelModeToggle(true)}

            <div className="dock-actions">
              <button type="button" className="primary-btn" onClick={props.onStrum} title="Quạt hợp âm">
                <Waves size={15} />
                Quạt
              </button>
              <button type="button" className="secondary-btn" onClick={props.onArpeggio} title="Rải từng dây">
                <Music size={15} />
                Rải
              </button>
            </div>
          </div>
        )}

        {state.stage === 'caged-penta' && (
          <div className="dock-row">
            {renderKeyPicker('Giọng')}

            <div className="segmented-group" title="Âm giai">
              <button
                type="button"
                className={`seg-btn ${state.pentatonicMode === 'minor' ? 'is-active' : ''}`}
                onClick={() => props.onPentatonicModeChange('minor')}
              >
                Minor
              </button>
              <button
                type="button"
                className={`seg-btn ${state.pentatonicMode === 'major' ? 'is-active' : ''}`}
                onClick={() => props.onPentatonicModeChange('major')}
              >
                Major
              </button>
            </div>

            <div className="segmented-group" title="Thế khóa CAGED">
              <button
                type="button"
                className={`seg-btn ${state.pentatonicBox === 'ALL' ? 'is-active' : ''}`}
                onClick={() => props.onPentatonicBoxChange('ALL')}
              >
                Cả 5
              </button>
              {([1, 2, 3, 4, 5] as PentatonicBox[]).map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`seg-btn ${state.pentatonicBox === b ? 'is-active' : ''}`}
                  onClick={() => props.onPentatonicBoxChange(b)}
                >
                  {PENTATONIC_BOX_CAGED_MAP[b].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`toggle-btn ${state.showCagedOnPenta ? 'is-active' : ''}`}
              onClick={() => props.onShowCagedOnPentaChange(!state.showCagedOnPenta)}
            >
              CAGED
            </button>

            {renderColorToneToggle()}

            {renderLabelModeToggle(true)}

            <div className="dock-actions">
              <button type="button" className="primary-btn" onClick={props.onStrum} title="Nghe mẫu thang âm">
                <Volume2 size={15} />
                Nghe
              </button>
            </div>
          </div>
        )}

        {state.stage === 'combined' && (
          <div className="dock-row">
            {renderKeyPicker('Giọng')}

            <div className="segmented-group" title="Âm giai">
              <button
                type="button"
                className={`seg-btn ${state.pentatonicMode === 'minor' ? 'is-active' : ''}`}
                onClick={() => props.onPentatonicModeChange('minor')}
              >
                Minor
              </button>
              <button
                type="button"
                className={`seg-btn ${state.pentatonicMode === 'major' ? 'is-active' : ''}`}
                onClick={() => props.onPentatonicModeChange('major')}
              >
                Major
              </button>
            </div>

            <div className="segmented-group" title="Đường nối dọc cần">
              {COMBINED_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`seg-btn ${state.combinedMode === m.id ? 'is-active' : ''}`}
                  onClick={() => props.onCombinedModeChange(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`toggle-btn ${state.showChordTonesInCombined ? 'is-active' : ''}`}
              onClick={() =>
                props.onShowChordTonesInCombinedChange(!state.showChordTonesInCombined)
              }
            >
              Hợp âm
            </button>

            {renderColorToneToggle()}

            {renderLabelModeToggle(false)}

            <div className="dock-actions">
              <button type="button" className="primary-btn" onClick={props.onStrum} title="Nghe mẫu">
                <Volume2 size={15} />
                Nghe
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
