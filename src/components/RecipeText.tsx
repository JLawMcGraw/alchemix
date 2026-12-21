'use client';

import React, { useMemo } from 'react';
import type { Collection, Recipe } from '@/types';
import styles from './RecipeText.module.css';

interface RecipeTextProps {
  /** Text from the bartender, with recipe names in **bold** */
  text: string;
  recipes: Recipe[];
  /** Tells apart versions of a drink from different books: **Negroni (Death & Co.)** */
  collections: Collection[];
  onRecipeClick: (recipe: Recipe) => void;
}

/** Names match regardless of case, spacing or apostrophe style. */
function nameKey(name: string): string {
  return name.replace(/[‘’ʼ`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Renders bartender text, turning bold recipe names into links. */
export function RecipeText({ text, recipes, collections, onRecipeClick }: RecipeTextProps) {
  const recipesByName = useMemo(() => {
    const collectionNames = new Map(collections.map(({ id, name }) => [id, name]));
    const byName = new Map<string, Recipe>();
    for (const recipe of recipes) {
      const collection = collectionNames.get(recipe.collection_id ?? undefined) ?? 'Uncategorized';
      byName.set(nameKey(recipe.name), recipe);
      byName.set(nameKey(`${recipe.name} (${collection})`), recipe);
    }
    return byName;
  }, [recipes, collections]);

  // Odd parts sit between ** markers. A last odd part has no closing marker yet (mid-stream).
  const parts = text.split('**');

  return (
    <>
      {parts.map((part, index) => {
        const isBold = index % 2 === 1 && index < parts.length - 1;
        if (!isBold) return <React.Fragment key={index}>{part}</React.Fragment>;

        const recipe = recipesByName.get(nameKey(part));
        if (!recipe) return <strong key={index}>{part}</strong>;
        return (
          <button key={index} type="button" className={styles.recipeLink} onClick={() => onRecipeClick(recipe)}>
            {part}
          </button>
        );
      })}
    </>
  );
}
