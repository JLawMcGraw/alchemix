import { Minus, Plus, X } from 'lucide-react';
import { formatAmount, stepAmount, UNITS, type DraftBottle, type DraftLine } from '@/lib/drinkDraft';
import styles from './new.module.css';

interface DraftLineRowProps {
  line: DraftLine;
  /** The user's own bottles that fit */
  bottles: DraftBottle[];
  /** The chosen bottle is one the user doesn't have */
  isMissing: boolean;
  onChange: (changes: Partial<DraftLine>) => void;
  onRemove: () => void;
}

/** What a unit starts at when it's chosen */
const FIRST_AMOUNTS: Record<string, number> = { oz: 0.5, dash: 2, tsp: 1, '': 1 };

/** One ingredient of the drink, with its amount */
export function DraftLineRow({ line, bottles, isMissing, onChange, onRemove }: DraftLineRowProps) {
  const { name, amount, unit, bottle, range } = line;
  const label = name || 'ingredient';
  const units = UNITS.includes(unit) ? UNITS : [unit, ...UNITS];
  // Keeps a bottle that has run out since, or that the bartender suggests buying
  const choices = bottle && !bottles.some((other) => other.name === bottle.name) ? [bottle, ...bottles] : bottles;

  return (
    <li className={styles.line}>
      <div className={styles.lineMain}>
        <input
          type="text"
          className={styles.lineName}
          value={name}
          aria-label="Ingredient"
          onChange={(event) => onChange({ name: event.target.value, bottle: undefined, range: undefined })}
        />
        <button type="button" className={styles.iconButton} onClick={onRemove} aria-label={`Remove ${label}`}>
          <X size={16} />
        </button>
      </div>
      <div className={styles.lineAmount}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => onChange({ amount: stepAmount(line, -1) })}
          disabled={amount === null || stepAmount(line, -1) >= amount}
          aria-label={`Less ${label}`}
        >
          <Minus size={16} />
        </button>
        <output aria-label={`Amount of ${label}`}>{amount === null ? '–' : formatAmount(amount)}</output>
        <button type="button" className={styles.iconButton} onClick={() => onChange({ amount: stepAmount(line, 1) })} aria-label={`More ${label}`}>
          <Plus size={16} />
        </button>
        <select
          value={unit}
          aria-label={`Unit for ${label}`}
          onChange={(event) => onChange({ unit: event.target.value, amount: FIRST_AMOUNTS[event.target.value] ?? 1, range: undefined })}
        >
          {units.map((choice) => (
            <option key={choice} value={choice}>{choice || 'count'}</option>
          ))}
        </select>
        {choices.length > 0 && (
          <select
            className={styles.bottle}
            value={bottle?.name ?? ''}
            aria-label={`Bottle for ${label}`}
            onChange={(event) => onChange({ bottle: choices.find((choice) => choice.name === event.target.value) })}
          >
            <option value="">Any bottle</option>
            {choices.map((choice) => (
              <option key={choice.name} value={choice.name}>{choice.abv ? `${choice.name} (${choice.abv}%)` : choice.name}</option>
            ))}
          </select>
        )}
      </div>
      {(range || isMissing) && (
        <p className={styles.lineNote}>
          {range && <span>Works from {formatAmount(range.from)} to {formatAmount(range.to)} {unit}</span>}
          {isMissing && <strong>Not in your bar{bottles.length > 0 && `, but ${bottles.length === 1 ? bottles[0].name : `${bottles.length} of yours`} could work`}</strong>}
        </p>
      )}
    </li>
  );
}
