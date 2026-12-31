'use client';

import { Minus, Plus } from 'lucide-react';
import styles from './StockStepper.module.css';

export interface StockStepperProps {
  /** Item name, for screen readers */
  name: string;
  count: number;
  /** Called with 1 or -1 */
  onAdjust: (delta: number) => void;
}

/**
 * One-tap stock buttons. Zero reads "Out": the item stays in the bar, ready to restock.
 */
export function StockStepper({ name, count, onAdjust }: StockStepperProps) {
  return (
    <div className={styles.stepper} role="group" aria-label={`${name} stock`}>
      <button
        type="button"
        className={styles.button}
        onClick={() => onAdjust(-1)}
        disabled={count <= 0}
        aria-label={`Take one ${name} from stock`}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <span className={`${styles.count} ${count <= 0 ? styles.out : ''}`} aria-live="polite">
        {count > 0 ? count : 'Out'}
      </span>
      <button
        type="button"
        className={styles.button}
        onClick={() => onAdjust(1)}
        aria-label={`Add one ${name} to stock`}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
