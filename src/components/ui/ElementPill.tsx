import type { CSSProperties } from 'react';
import { GROUP_COLORS, type PeriodicElement } from '@/lib/periodicTable';
import styles from './ElementPill.module.css';

export interface ElementPillProps {
  element: PeriodicElement;
  /** Makes the pill a button */
  onClick?: () => void;
}

/** An item's place in the periodic table, such as "Rm Rum" */
export function ElementPill({ element, onClick }: ElementPillProps) {
  const style = { '--element-color': GROUP_COLORS[element.group] } as CSSProperties;
  const content = (
    <>
      <span className={styles.symbol}>{element.symbol}</span>{' '}
      {element.name}
    </>
  );

  if (!onClick) {
    return (
      <span className={styles.pill} style={style}>
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${styles.pill} ${styles.clickable}`}
      style={style}
      onClick={onClick}
      title={`Show all ${element.name} in your bar`}
    >
      {content}
    </button>
  );
}
