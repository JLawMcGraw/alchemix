'use client';

import React, { useMemo, useState } from 'react';

import { useToast } from '@/components/ui';
import { bottlesToShow, useIngredientMatches } from '@/hooks/useIngredientMatches';
import { notebookApi } from '@/lib/api';
import { baseName } from '@/lib/drinkVersions';
import type { Collection, Experiment, Recipe } from '@/types';
import { compareIngredients } from './compare';
import styles from './notebook.module.css';

interface ComparisonProps {
  /** Every version of the drink. With only one, two bottles are compared instead. */
  versions: Recipe[];
  collections: Collection[];
  onOpenRecipe: (recipe: Recipe) => void;
  onSaved: (experiment: Experiment) => void;
  onCancel: () => void;
}

/** Two versions of a drink, or one drink with two bottles, side by side with a verdict */
export function Comparison({ versions, collections, onOpenRecipe, onSaved, onCancel }: ComparisonProps) {
  const { showToast } = useToast();
  const [idA, setIdA] = useState(versions[0].id);
  const [idB, setIdB] = useState((versions[1] ?? versions[0]).id);
  const [line, setLine] = useState<number | null>(null);
  const [bottleA, setBottleA] = useState<string | null>(null);
  const [bottleB, setBottleB] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const recipeA = versions.find(({ id }) => id === idA) ?? versions[0];
  const recipeB = versions.find(({ id }) => id === idB) ?? versions[0];
  const isSameRecipe = recipeA.id === recipeB.id;
  const matches = useIngredientMatches(isSameRecipe ? recipeA : undefined);
  const rows = useMemo(() => compareIngredients(recipeA, recipeB), [recipeA, recipeB]);

  // Lines where the user has a choice of bottle
  const swaps = matches
    .map(({ ingredient, bottles }, index) => ({
      index,
      ingredient,
      bottles: bottlesToShow(ingredient, bottles).map(({ name }) => name),
    }))
    .filter(({ bottles }) => bottles.length > 1);
  const swap = isSameRecipe ? swaps.find(({ index }) => index === line) ?? swaps[0] : undefined;
  const useA = swap && (bottleA && swap.bottles.includes(bottleA) ? bottleA : swap.bottles[0]);
  const useB = swap && (bottleB && swap.bottles.includes(bottleB) ? bottleB : swap.bottles[1]);

  const book = (recipe: Recipe) => collections.find(({ id }) => id === recipe.collection_id)?.name ?? 'Uncategorized';
  /** Two versions can come from the same book, so those go by their own names, or are numbered */
  const versionName = (recipe: Recipe) => {
    const sameBook = versions.filter((other) => book(other) === book(recipe));
    if (sameBook.length > 1 && new Set(sameBook.map(({ name }) => name)).size === sameBook.length) return recipe.name;
    return sameBook.length > 1 ? `${book(recipe)} (${sameBook.indexOf(recipe) + 1})` : book(recipe);
  };
  const flavorOf = (name: string | undefined) =>
    swap && matches[swap.index]?.bottles.find((bottle) => bottle.name === name)?.note;
  const labelA = swap ? useA! : versionName(recipeA);
  const labelB = swap ? useB! : versionName(recipeB);
  const canJudge = labelA !== labelB;

  const save = async (winner: Experiment['winner']) => {
    setIsSaving(true);
    try {
      const saved = await notebookApi.addExperiment({
        title: baseName(recipeA.name),
        recipe_a_id: recipeA.id ?? null,
        recipe_b_id: recipeB.id ?? null,
        label_a: labelA,
        label_b: labelB,
        winner,
        note: note.trim() || null,
      });
      showToast('success', 'Saved to your notebook');
      onSaved(saved);
    } catch {
      showToast('error', 'Failed to save the result');
      setIsSaving(false);
    }
  };

  const renderSide = (side: 'A' | 'B') => {
    const recipe = side === 'A' ? recipeA : recipeB;
    return (
      <div className={styles.sideHead}>
        {versions.length > 1 ? (
          <select
            aria-label={`Version ${side}`}
            value={recipe.id}
            onChange={(event) => (side === 'A' ? setIdA : setIdB)(Number(event.target.value))}
          >
            {versions.map((version) => (
              <option key={version.id} value={version.id}>{versionName(version)}</option>
            ))}
          </select>
        ) : (
          <span>{versionName(recipe)}</span>
        )}
        {swap && (
          <select
            aria-label={`Bottle ${side}`}
            value={side === 'A' ? useA : useB}
            onChange={(event) => (side === 'A' ? setBottleA : setBottleB)(event.target.value)}
          >
            {swap.bottles.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        )}
        <button type="button" className={styles.link} onClick={() => onOpenRecipe(recipe)}>Open recipe</button>
      </div>
    );
  };

  return (
    <section className={styles.comparison} aria-labelledby="comparison-title">
      <div className={styles.comparisonHead}>
        <h2 id="comparison-title">{recipeA.name}</h2>
        <button type="button" className={styles.link} onClick={onCancel}>Pick another drink</button>
      </div>

      {swaps.length > 1 && isSameRecipe && (
        <label className={styles.swapPicker}>
          What changes
          <select value={swap?.index} onChange={(event) => setLine(Number(event.target.value))}>
            {swaps.map(({ index, ingredient }) => <option key={index} value={index}>{ingredient}</option>)}
          </select>
        </label>
      )}

      <div className={styles.sides}>
        {renderSide('A')}
        {renderSide('B')}
        {rows.map((row, index) => swap && row.a === swap.ingredient ? (
          <React.Fragment key={index}>
            <div className={styles.different}>{row.a}<span className={styles.poured}>{useA}</span>{flavorOf(useA) && <span className={styles.flavor}>{flavorOf(useA)}</span>}</div>
            <div className={styles.different}>{row.b}<span className={styles.poured}>{useB}</span>{flavorOf(useB) && <span className={styles.flavor}>{flavorOf(useB)}</span>}</div>
          </React.Fragment>
        ) : (
          <React.Fragment key={index}>
            <div className={row.isSame ? styles.same : styles.different}>{row.a ?? <span className={styles.none}>–</span>}</div>
            <div className={row.isSame ? styles.same : styles.different}>{row.b ?? <span className={styles.none}>–</span>}</div>
          </React.Fragment>
        ))}
      </div>

      {canJudge ? (
        <div className={styles.verdict}>
          <h3>Which one won?</h3>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Why? This is what the bartender learns from."
            aria-label="Notes on the comparison"
            maxLength={1000}
            rows={2}
          />
          <div className={styles.verdictButtons}>
            <button type="button" disabled={isSaving} onClick={() => save('a')}>{labelA}</button>
            <button type="button" disabled={isSaving} onClick={() => save('tie')}>A tie</button>
            <button type="button" disabled={isSaving} onClick={() => save('b')}>{labelB}</button>
          </div>
        </div>
      ) : (
        <p className={styles.hint}>
          {isSameRecipe
            ? 'There is only one bottle in your bar for each part of this drink, so there is nothing to compare yet.'
            : 'Pick two different versions to compare.'}
        </p>
      )}
    </section>
  );
}
