import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStore } from '@/lib/store';
import { useMissingIngredients } from './useMissingIngredients';

describe('useMissingIngredients', () => {
  it('maps every mastery tier to the ingredients it lacks', () => {
    const base = { ingredients: [] };
    useStore.setState({
      craftableRecipes: [{ ...base, id: 1, name: 'Daiquiri' }],
      nearMissRecipes: [{ ...base, id: 2, name: 'Aviation', missingIngredient: 'creme de violette' }],
      needFewRecipes: [{ ...base, id: 3, name: 'Mai Tai', missingCount: 2, missingIngredients: ['orgeat', 'curacao'] }],
      majorGapsRecipes: [],
    });

    const { result } = renderHook(() => useMissingIngredients());

    expect(result.current.get(1)).toEqual([]);
    expect(result.current.get(2)).toEqual(['creme de violette']);
    expect(result.current.get(3)).toEqual(['orgeat', 'curacao']);
    expect(result.current.get(99)).toBeUndefined();
  });
});
