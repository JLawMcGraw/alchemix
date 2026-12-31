import { useEffect, useState } from 'react';
import { recipeApi } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { IngredientMatch, Recipe } from '@/types';

const NONE: IngredientMatch[] = [];

/**
 * The user's bottles for each line of a recipe, best first. Empty until loaded,
 * and when it can't be loaded, since it only adds to what the recipe already says.
 */
export function useIngredientMatches(recipe: Pick<Recipe, 'id' | 'ingredients'> | null | undefined): IngredientMatch[] {
  const recipeId = recipe?.id;
  // Matches go by line, so they only fit the ingredients they were loaded for
  const lines = JSON.stringify(recipe?.ingredients);
  const inventoryVersion = useStore((state) => state.inventoryVersion);
  const [loaded, setLoaded] = useState<{ id: number; lines: string; matches: IngredientMatch[] } | null>(null);

  useEffect(() => {
    if (recipeId === undefined) return;
    let isCurrent = true;
    recipeApi
      .getBottles(recipeId)
      .then((matches) => {
        if (isCurrent) setLoaded({ id: recipeId, lines, matches });
      })
      .catch(console.error);
    return () => {
      isCurrent = false;
    };
  }, [recipeId, lines, inventoryVersion]);

  return loaded && loaded.id === recipeId && loaded.lines === lines ? loaded.matches : NONE;
}

/** False for "fresh lime juice" and "Lime / Lime Juice", where naming the bottle says nothing new */
function isWorthNaming(ingredient: string, bottle: string): boolean {
  const line = ingredient.toLowerCase();
  return (bottle.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).some((word) => !line.includes(word));
}

/**
 * The bottles to show under a recipe line, best first. Shows all or none: leaving out
 * only the ones the line names would promote a worse match, as with "151-proof rum
 * (such as Cruzan)" and a Cruzan 151.
 */
export function bottlesToShow<T extends { name: string }>(ingredient: string, bottles: T[] = []): T[] {
  return bottles.some(({ name }) => isWorthNaming(ingredient, name)) ? bottles : [];
}
