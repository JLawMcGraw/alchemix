import { describe, expect, it } from 'vitest';
import type { Recipe } from '@/types';
import { compareIngredients, findVersions } from './compare';

const recipe = (id: number, name: string, ingredients: string[] = []): Recipe => ({ id, name, ingredients });

describe('findVersions', () => {
  it('groups the same drink from different books, however it is spelled', () => {
    const versions = findVersions([recipe(1, "Ti' Punch"), recipe(2, 'Negroni'), recipe(3, 'Ti Punch')]);
    expect(versions).toHaveLength(1);
    expect(versions[0].recipes.map(({ id }) => id)).toEqual([1, 3]);
  });

  it('groups the versions of an own drink', () => {
    const [group] = findVersions([recipe(1, 'Night Shift v2'), recipe(2, 'Night Shift')]);
    expect(group).toMatchObject({ name: 'Night Shift', recipes: [{ id: 1 }, { id: 2 }] });
  });
});

describe('compareIngredients', () => {
  it('lines up what does the same job and marks what differs', () => {
    const rows = compareIngredients(
      recipe(1, 'A', ['2 oz white rum', '1 oz lime juice', '¾ oz simple syrup']),
      recipe(2, 'B', ['¾ oz simple syrup', '2 oz aged rum', '¾ oz lime juice', '1 dash Angostura bitters'])
    );
    expect(rows).toEqual([
      { a: '2 oz white rum', b: '2 oz aged rum', isSame: false },
      { a: '1 oz lime juice', b: '¾ oz lime juice', isSame: false },
      { a: '¾ oz simple syrup', b: '¾ oz simple syrup', isSame: true },
      { a: null, b: '1 dash Angostura bitters', isSame: false },
    ]);
  });

  it('sees through different spellings of the same amount', () => {
    const rows = compareIngredients(recipe(1, 'A', ['3/4 oz Fresh lime juice']), recipe(2, 'B', ['¾ ounce lime juice']));
    expect(rows[0].isSame).toBe(true);
  });
});
