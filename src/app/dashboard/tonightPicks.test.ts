import { describe, expect, it } from 'vitest';
import type { Recipe } from '@/types';
import { pickTonight } from './tonightPicks';

const recipe = (id: number, last_made_at?: string) =>
  ({ id, name: `Recipe ${id}`, ingredients: [], last_made_at }) as unknown as Recipe;
const evening = new Date(2026, 11, 20, 19);

describe('pickTonight', () => {
  it('only picks candidates, at most three', () => {
    const recipes = [1, 2, 3, 4, 5].map((id) => recipe(id));
    const picks = pickTonight(recipes, new Set([1, 2, 3, 4]), evening);
    expect(picks).toHaveLength(3);
    expect(picks.map((r) => r.id)).not.toContain(5);
  });

  it('puts untried recipes first, then the least recently made', () => {
    const recipes = [recipe(1, '2026-12-19'), recipe(2, '2026-01-01'), recipe(3)];
    expect(pickTonight(recipes, new Set([1, 2, 3]), evening).map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it('is stable within a day and changes between days', () => {
    const recipes = Array.from({ length: 40 }, (_, i) => recipe(i + 1));
    const ids = new Set(recipes.map((r) => r.id!));
    const pick = (date: Date) => pickTonight(recipes, ids, date).map((r) => r.id);
    expect(pick(evening)).toEqual(pick(new Date(2026, 11, 20, 22)));
    expect(pick(evening)).not.toEqual(pick(new Date(2026, 11, 21, 19)));
  });
});
