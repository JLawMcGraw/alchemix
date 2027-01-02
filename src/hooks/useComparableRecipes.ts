import { useEffect, useState } from 'react';
import { toComparable, type ComparableDrink } from '@/lib/similarDrinks';
import { parseIngredients } from '@/lib/utils';
import type { Recipe } from '@/types';

/** Kept between visits, as a large collection takes a few seconds */
const known = new Map<string, ComparableDrink>();
/** How long to work before letting the page respond (ms) */
const SLICE_MS = 12;

/** The collection, ready to compare a drink with. Null until all of it is worked out. */
export function useComparableRecipes(recipes: Recipe[]): ComparableDrink[] | null {
  const [done, setDone] = useState<{ recipes: Recipe[]; drinks: ComparableDrink[] } | null>(null);

  useEffect(() => {
    const result: ComparableDrink[] = [];
    let timer: ReturnType<typeof setTimeout>;
    const work = () => {
      const start = performance.now();
      while (result.length < recipes.length) {
        if (performance.now() - start > SLICE_MS) {
          timer = setTimeout(work);
          return;
        }
        const { name, ingredients } = recipes[result.length];
        const lines = parseIngredients(ingredients);
        const key = JSON.stringify([name, lines]);
        const drink = known.get(key) ?? toComparable(name, lines);
        known.set(key, drink);
        result.push(drink);
      }
      setDone({ recipes, drinks: result });
    };
    timer = setTimeout(work);
    return () => clearTimeout(timer);
  }, [recipes]);

  return done?.recipes === recipes ? done.drinks : null;
}
