import type { VisualBeatPulse } from '../hooks/useTabPlayer';

interface CountInOverlayProps {
  pulse: VisualBeatPulse | null;
  trainerEnabled: boolean;
  speed: number;
  trainerTarget: number;
  trainerLap: number;
}

export function CountInOverlay({
  pulse,
  trainerEnabled,
  speed,
  trainerTarget,
  trainerLap,
}: CountInOverlayProps) {
  if (!pulse && !trainerEnabled) return null;

  const beats = [1, 2, 3, 4];

  return (
    <div className="tab-studio-hud" aria-live="polite">
      {pulse && (
        <div className="countin-dots" aria-label={`Phách ${pulse.beat}`}>
          {beats.map((b) => {
            const active = pulse.beat === b;
            return (
              <span
                key={b}
                className={`beat-dot ${active ? (b === 1 ? 'is-downbeat' : 'is-pulse') : ''}`}
              >
                {b}
              </span>
            );
          })}
        </div>
      )}

      {trainerEnabled && (
        <div className="trainer-badge">
          Tăng tốc: <strong>{Math.round(speed * 100)}%</strong> →{' '}
          {Math.round(trainerTarget * 100)}% · Vòng {trainerLap}
        </div>
      )}
    </div>
  );
}
