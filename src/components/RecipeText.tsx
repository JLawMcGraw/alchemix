'use client';

import React, { useMemo } from 'react';
import type { Recipe } from '@/types';
import styles from './RecipeText.module.css';

interface RecipeTextProps {
  /** Text from the bartender, with recipe names in **bold** */
  text: string;
  recipes: Recipe[];
  onRecipeClick: (recipe: Recipe) => void;
}

/** Names match regardless of case, spacing or apostrophe style. */
function nameKey(name: string): string {
  return name.replace(/[‘’ʼ`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Renders bartender text, turning bold recipe names into links. */
export function RecipeText({ text, recipes, onRecipeClick }: RecipeTextProps) {
  const recipesByName = useMemo(
    () => new Map(recipes.map((recipe) => [nameKey(recipe.name), recipe])),
    [recipes]
  );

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
