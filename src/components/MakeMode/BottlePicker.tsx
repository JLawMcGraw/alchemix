import React, { useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

import type { IngredientMatch } from '@/types';
import styles from './MakeMode.module.css';

interface BottlePickerProps {
  bottles: IngredientMatch['bottles'];
  picked: string;
  /** What it's for, as read out to screen readers */
  ingredient: string;
  onPick: (name: string) => void;
}

/** The bottle to pour and what it tastes like, with the others that work a tap away */
export function BottlePicker({ bottles, picked, ingredient, onPick }: BottlePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const current = bottles.find(({ name }) => name === picked) ?? bottles[0];

  const pick = (name: string) => {
    onPick(name);
    setIsOpen(false);
    toggleRef.current?.focus();
  };

  return (
    <div className={styles.picker}>
      <button
        type="button"
        ref={toggleRef}
        className={styles.pickerToggle}
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-label={`Bottle for ${ingredient}: ${current.name}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className={styles.bottleName}>{current.name}{!current.isCloseMatch && ' (stand-in)'}</span>
        <ChevronDown size={16} className={isOpen ? styles.chevronOpen : undefined} />
      </button>
      {!isOpen && current.note && <p className={styles.flavor}>{current.note}</p>}
      <div id={listId} role="group" aria-label={`Bottles for ${ingredient}`} hidden={!isOpen} className={styles.options}>
        {bottles.map(({ name, isCloseMatch, note }) => (
          <button key={name} type="button" className={styles.option} aria-pressed={name === current.name} onClick={() => pick(name)}>
            <span className={styles.bottleName}>
              {name}{!isCloseMatch && ' (stand-in)'}
              {name === current.name && <Check size={14} strokeWidth={3} />}
            </span>
            {note && <span className={styles.flavor}>{note}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
