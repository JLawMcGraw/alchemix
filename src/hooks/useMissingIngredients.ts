import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '@/lib/store';

/** Map of recipe id to the ingredients the user lacks. Craftable recipes map to []. */
export function useMissingIngredients(): Map<number, string[]> {
  const { craftable, nearMiss, needFew, majorGaps } = useStore(
    useShallow((state) => ({
      craftable: state.craftableRecipes,
      nearMiss: state.nearMissRecipes,
      needFew: state.needFewRecipes,
      majorGaps: state.majorGapsRecipes,
    }))
  );

  return useMemo(() => {
    const missing = new Map<number, string[]>();
    (craftable ?? []).forEach((r) => missing.set(r.id, []));
    (nearMiss ?? []).forEach((r) => missing.set(r.id, [r.missingIngredient]));
    [...(needFew ?? []), ...(majorGaps ?? [])].forEach((r) => missing.set(r.id, r.missingIngredients ?? []));
    return missing;
  }, [craftable, nearMiss, needFew, majorGaps]);
}
