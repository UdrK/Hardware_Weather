import React from 'react';

export interface RetroProgressBarProps {
  value: number;
  max?: number;
  width?: number;
  showPercent?: boolean;
  className?: string;
}

/**
 * Pixel-aligned block progress bar (`[████████░░░░] 50%`) immune to Unicode
 * box-drawing font fallback height mismatches.
 */
export const RetroProgressBar: React.FC<RetroProgressBarProps> = ({
  value,
  max = 100,
  width = 18,
  showPercent = true,
  className = '',
}) => {
  const safeMax = max <= 0 ? 100 : max;
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  const filled = Math.round(ratio * width);
  const percent = Math.round(ratio * 100);

  return (
    <span
      className={`tui-progress ${className}`.trim()}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={safeMax}
    >
      <span className="hw-pbar-wrap">
        <span>[</span>
        <span className="hw-pbar-track" aria-hidden="true">
          {Array.from({ length: width }, (_, i) => (
            <span
              key={i}
              className={`hw-pbar-cell ${i < filled ? 'is-filled' : ''}`}
            />
          ))}
        </span>
        <span>]</span>
      </span>
      {showPercent && <span>{percent}%</span>}
    </span>
  );
};
