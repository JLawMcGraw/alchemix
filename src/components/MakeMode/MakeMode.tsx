'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { Check, Minus, Plus, X } from 'lucide-react';

import { GlassIcon } from '@/components/GlassIcon';
import { useToast } from '@/components/ui';
import { bottlesToShow, useIngredientMatches } from '@/hooks/useIngredientMatches';
import { isOwnDrink } from '@/lib/drinkVersions';
import { readGlass } from '@/lib/glass';
import { splitInstructions } from '@/lib/homemade';
import { scaleIngredient, splitSteps } from '@/lib/scaleIngredient';
import { useStore } from '@/lib/store';
import { parseIngredients } from '@/lib/utils';
import type { DrinkRating, Recipe } from '@/types';
import { BottlePicker } from './BottlePicker';
import styles from './MakeMode.module.css';

const RATINGS: { rating: DrinkRating; label: string }[] = [
  { rating: 3, label: 'Loved it' },
  { rating: 2, label: 'Good' },
  { rating: 1, label: 'Not for me' },
];

const MAX_SERVINGS = 12;
/** Long enough to put the glass down first */
const OFFER_DURATION = 12000;

interface MakeModeProps {
  recipe: Recipe;
  onClose: () => void;
  /** Called once the drink is in the notebook */
  onMade?: () => void;
}

/** Keeps the phone awake while hands are busy. Not every browser can, and that's fine. */
function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let isDone = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null;
        if (isDone) await lock?.release();
      } catch {
        // Low battery or no permission
      }
    };
    void request();
    // The browser lets go of the lock when the tab is hidden
    document.addEventListener('visibilitychange', request);
    return () => {
      isDone = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release().catch(() => undefined);
    };
  }, []);
}

/** A recipe to follow with a shaker in hand: big amounts, your own bottles, steps to tick off */
export function MakeMode({ recipe, onClose, onMade }: MakeModeProps) {
  const markRecipeMade = useStore((state) => state.markRecipeMade);
  const collections = useStore((state) => state.collections);
  const router = useRouter();
  const { showToast } = useToast();
  const matches = useIngredientMatches(recipe);
  const [servings, setServings] = useState(1);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [rating, setRating] = useState<DrinkRating | null>(null);
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useWakeLock();

  const ingredients = useMemo(() => parseIngredients(recipe.ingredients), [recipe.ingredients]);
  const glass = useMemo(() => readGlass(recipe), [recipe]);
  const { homemade, method } = useMemo(() => splitInstructions(recipe.instructions), [recipe.instructions]);
  const steps = useMemo(() => splitSteps(method), [method]);

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  // Caught before the recipe underneath sees them, wherever the focus is: a click on
  // plain text moves it out of the dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea');
      if (!focusable?.length) return;
      const [first, last] = [focusable[0], focusable[focusable.length - 1]];
      const isInside = dialogRef.current?.contains(document.activeElement);
      if (!isInside || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const toggle = (key: string) =>
    setDone((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** The bottles worth naming for a line, best first */
  const bottlesFor = (index: number) =>
    bottlesToShow(ingredients[index], matches[index]?.bottles);

  const handleSave = async () => {
    if (!recipe.id || isSaving) return;
    setIsSaving(true);
    const bottles = ingredients
      .map((_, index) => chosen[index] ?? bottlesFor(index)[0]?.name)
      .filter((name): name is string => Boolean(name));
    try {
      await markRecipeMade(recipe.id, true, {
        ...(rating !== null && { rating }),
        ...(note.trim() && { note: note.trim() }),
        bottles: [...new Set(bottles)],
      });
      const canImprove = (rating !== null || note.trim()) && isOwnDrink(recipe, collections);
      showToast('success', `${recipe.name} is in your notebook`, canImprove ? {
        actions: [{ label: 'Make a new version', onClick: () => router.push(`/recipes/new?version=${recipe.id}`) }],
        duration: OFFER_DURATION,
      } : undefined);
      onMade?.();
      onClose();
    } catch {
      showToast('error', 'Failed to save. Your notes are still here, so try again.');
      setIsSaving(false);
    }
  };

  return createPortal(
    <div
      className={styles.screen}
      role="dialog"
      aria-modal="true"
      aria-labelledby="make-title"
      ref={dialogRef}
    >
      <header className={styles.header}>
        <h2 id="make-title" className={styles.title}>{recipe.name}</h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Stop making" ref={closeRef}>
          <X size={22} />
        </button>
      </header>

      <div className={styles.body}>
        <div className={styles.setup}>
          <div className={styles.servings} role="group" aria-label="How many times the recipe">
            <button type="button" onClick={() => setServings(servings - 1)} disabled={servings === 1} aria-label="Make less">
              <Minus size={18} />
            </button>
            <span aria-live="polite">× {servings}</span>
            <button type="button" onClick={() => setServings(servings + 1)} disabled={servings === MAX_SERVINGS} aria-label="Make more">
              <Plus size={18} />
            </button>
          </div>
          {glass ? (
            <span className={styles.glass}><GlassIcon glass={glass} />{glass.label}</span>
          ) : (
            recipe.glass && <span className={styles.glass}>{recipe.glass}</span>
          )}
        </div>

        {homemade.length > 0 && (
          <section className={styles.homemade} aria-labelledby="homemade-title">
            <h3 id="homemade-title">Make ahead</h3>
            <ul>
              {homemade.map(({ name, instructions }, index) => (
                <li key={index}>{name && <strong>{name}</strong>}{instructions}</li>
              ))}
            </ul>
          </section>
        )}

        <ul className={styles.ingredients}>
          {ingredients.map((ingredient, index) => {
            const { amount, rest } = scaleIngredient(ingredient, servings);
            const bottles = bottlesFor(index);
            const isDone = done.has(`i${index}`);
            const picked = chosen[index] ?? bottles[0]?.name;
            const isClose = bottles.find(({ name }) => name === picked)?.isCloseMatch ?? true;
            return (
              <li key={index} className={isDone ? styles.done : undefined}>
                <button type="button" className={styles.ingredient} aria-pressed={isDone} onClick={() => toggle(`i${index}`)}>
                  <span className={styles.tick}>{isDone && <Check size={16} strokeWidth={3} />}</span>
                  <span className={styles.amount}>{amount}</span>
                  <span className={styles.what}>{rest}</span>
                </button>
                {bottles.length === 1 && (
                  <p className={styles.bottle}>{isClose ? picked : `${picked} (closest you have)`}</p>
                )}
                {bottles.length > 1 && (
                  <BottlePicker
                    bottles={bottles}
                    picked={picked}
                    ingredient={rest}
                    onPick={(name) => setChosen({ ...chosen, [index]: name })}
                  />
                )}
                {matches[index]?.status === 'missing' && <p className={styles.lacking}>You don&apos;t have this</p>}
              </li>
            );
          })}
        </ul>

        {steps.length > 0 && (
          <ol className={styles.steps}>
            {steps.map((step, index) => {
              const isDone = done.has(`s${index}`);
              return (
                <li key={index} className={isDone ? styles.done : undefined}>
                  <button type="button" className={styles.step} aria-pressed={isDone} onClick={() => toggle(`s${index}`)}>
                    <span className={styles.stepNumber}>{isDone ? <Check size={16} strokeWidth={3} /> : index + 1}</span>
                    <span>{step}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <section className={styles.review} aria-labelledby="review-title">
          <h3 id="review-title">How was it?</h3>
          <div className={styles.ratings}>
            {RATINGS.map((option) => (
              <button
                key={option.rating}
                type="button"
                aria-pressed={rating === option.rating}
                className={rating === option.rating ? styles.ratingActive : undefined}
                onClick={() => setRating(rating === option.rating ? null : option.rating)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What would you change? Less lime, a longer shake, another rum…"
            aria-label="Notes"
            maxLength={1000}
            rows={2}
          />
          <button type="button" className={styles.save} onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Saving…' : 'I made it'}
          </button>
        </section>
      </div>
    </div>,
    document.body
  );
}
