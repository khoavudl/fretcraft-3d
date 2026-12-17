import type { DetectedChord } from '../utils/chordDetector';

interface LiveChordCardProps {
  chord: DetectedChord;
}

const STRING_XS = [12, 20, 28, 36, 44, 52] as const;
const FRET_YS = [18, 31, 44, 57, 70] as const;

export function LiveChordCard({ chord }: LiveChordCardProps) {
  const { diagram } = chord;
  const { frets, baseFret, barre } = diagram;
  const showNut = baseFret === 1;

  return (
    <aside className="live-chord-card" aria-label={`Hợp âm hiện tại: ${chord.name}`}>
      <div className="live-chord-meta">
        <span className="live-chord-kicker">HỢP ÂM</span>
        <strong className="live-chord-name">{chord.name}</strong>
      </div>

      <svg
        className="live-chord-svg"
        width="64"
        height="76"
        viewBox="0 0 64 76"
        role="img"
        aria-label={`Thế bấm hợp âm ${chord.name}`}
      >
        {/* Base fret indicator when shifted up the neck */}
        {!showNut && (
          <text
            x="2"
            y="27"
            fill="rgba(244, 236, 225, 0.72)"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            {baseFret}
          </text>
        )}

        {/* Horizontal fret wires */}
        {FRET_YS.map((y, idx) => (
          <line
            key={y}
            x1={STRING_XS[0]}
            y1={y}
            x2={STRING_XS[5]}
            y2={y}
            stroke={idx === 0 && showNut ? '#F4ECE1' : 'rgba(244, 236, 225, 0.28)'}
            strokeWidth={idx === 0 && showNut ? 2.6 : 1}
          />
        ))}

        {/* Vertical strings (Low E -> High e) */}
        {STRING_XS.map((x, idx) => (
          <line
            key={x}
            x1={x}
            y1={FRET_YS[0]}
            x2={x}
            y2={FRET_YS[4]}
            stroke="rgba(244, 236, 225, 0.36)"
            strokeWidth={idx <= 2 ? 1.25 : 0.95}
          />
        ))}

        {/* Barre pill if applicable */}
        {barre &&
          (() => {
            const relFret = barre.fret - baseFret + 1;
            if (relFret < 1 || relFret > 4) return null;
            const y = FRET_YS[relFret - 1] + 6.5;
            const x1 = STRING_XS[Math.max(0, Math.min(5, barre.fromString))];
            const x2 = STRING_XS[Math.max(0, Math.min(5, barre.toString))];
            return (
              <line
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                stroke="#E8A045"
                strokeWidth="5.4"
                strokeLinecap="round"
                opacity="0.88"
              />
            );
          })()}

        {/* Open / Muted / Fretted finger dots */}
        {frets.slice(0, 6).map((fret, strIdx) => {
          const x = STRING_XS[strIdx];
          if (fret === null) {
            return (
              <text
                key={strIdx}
                x={x}
                y="11"
                textAnchor="middle"
                fill="rgba(244, 236, 225, 0.55)"
                fontSize="9"
                fontWeight="600"
                fontFamily="system-ui, sans-serif"
              >
                ×
              </text>
            );
          }
          if (fret === 0) {
            return (
              <circle
                key={strIdx}
                cx={x}
                cy="8.5"
                r="2.6"
                fill="none"
                stroke="rgba(244, 236, 225, 0.78)"
                strokeWidth="1.2"
              />
            );
          }
          const relFret = fret - baseFret + 1;
          if (relFret < 1 || relFret > 4) return null;
          const cy = FRET_YS[relFret - 1] + 6.5;
          return (
            <circle
              key={strIdx}
              cx={x}
              cy={cy}
              r="3.2"
              fill="#E8A045"
              stroke="#1A1613"
              strokeWidth="0.9"
            />
          );
        })}
      </svg>
    </aside>
  );
}
