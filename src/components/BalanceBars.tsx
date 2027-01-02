import type { Balance } from '@alchemix/recipe-molecule';
import styles from './BalanceBars.module.css';

interface BalanceBarsProps {
  balance: Balance;
  /** Where the middle half of similar drinks falls, outlined on each bar */
  ranges?: Record<keyof Balance, { low: number; high: number }>;
  /** Ingredients that only have a typical value for their type */
  estimated?: string[];
}

const BARS: { part: keyof Balance; label: string; color: string }[] = [
  { part: 'spirit', label: 'Spirit', color: 'var(--bond-agave)' },
  { part: 'bitter', label: 'Bitter', color: 'var(--bond-botanical)' },
  { part: 'sweet', label: 'Sweet', color: 'var(--bond-sweet)' },
  { part: 'acid', label: 'Acid', color: 'var(--bond-acid)' },
];

function format(value: number): string {
  if (value === 0) return '0';
  if (value < 0.05) return 'trace'; // Such as a dash
  return value < 1 ? value.toFixed(2) : value.toFixed(1);
}

/** How strong, bitter, sweet and sour a drink is, on one scale */
export function BalanceBars({ balance, ranges, estimated = [] }: BalanceBarsProps) {
  const max = Math.max(...Object.values(balance), ...(ranges ? Object.values(ranges).map(({ high }) => high) : []), 0.01);
  const percent = (value: number) => `${(value / max) * 100}%`;

  return (
    <div className={styles.bars}>
      {BARS.map(({ part, label, color }) => {
        const range = ranges?.[part];
        const isWorthShowing = range && range.high >= 0.05;
        return (
          <div key={part} className={styles.row}>
            <span className={styles.label}>{label}</span>
            <div className={styles.track}>
              <div className={styles.fill} style={{ width: percent(balance[part]), backgroundColor: color }} />
              {isWorthShowing && (
                <div
                  className={styles.range}
                  style={{ left: percent(range.low), width: percent(range.high - range.low) }}
                  role="img"
                  aria-label={`Similar drinks: ${format(range.low)} to ${format(range.high)}`}
                  title={`Similar drinks: ${format(range.low)} to ${format(range.high)}`}
                />
              )}
            </div>
            <span className={styles.value}>{format(balance[part])}</span>
          </div>
        );
      })}
      {estimated.length > 0 && <p className={styles.note}>Estimated for {estimated.join(', ')}</p>}
    </div>
  );
}
