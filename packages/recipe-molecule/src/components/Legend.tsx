/**
 * Legend Component
 *
 * Displays abbreviation key for ingredient types used in the molecule
 * Academic/monochrome style - shows "Ac = Acid" format
 * Only shows types that appear in the current recipe
 */

import type { MoleculeNode, IngredientType } from '../core/types';
import { TYPE_COLORS } from '../core/types';
import { TYPE_LABELS } from '../core/classifier';
import styles from '../styles/molecule.module.css';

interface LegendProps {
  nodes: MoleculeNode[];
}

export function Legend({ nodes }: LegendProps) {
  // Get unique types from nodes (exclude spirits and junctions - they don't need legend)
  const usedTypes = [...new Set(nodes.map(n => n.type))]
    .filter(t => t !== 'spirit' && t !== 'junction') as IngredientType[];

  // Sort by a logical order
  const typeOrder: IngredientType[] = [
    'accent',
    'acid',
    'sweet',
    'liqueur',
    'wine',
    'bitter',
    'salt',
    'dilution',
    'dairy',
    'egg',
    'garnish',
    'other',
  ];

  const sortedTypes = usedTypes.sort(
    (a, b) => typeOrder.indexOf(a) - typeOrder.indexOf(b)
  );

  if (sortedTypes.length === 0) return null;

  return (
    <div className={styles.legendContainer}>
      <div className={styles.legendTitle}>Recipe Chemical Structure</div>
      <div className={styles.legend}>
        {sortedTypes.map(type => (
          <div key={type} className={styles.legendItem}>
            <span className={styles.legendAbbr}>{TYPE_LABELS[type]}</span>
            <span className={styles.legendEquals}>=</span>
            <span className={styles.legendName}>{TYPE_COLORS[type].legend}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
