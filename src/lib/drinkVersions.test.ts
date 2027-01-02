import { describe, expect, it } from 'vitest';
import { baseName, isOwnDrink, nextVersionName } from './drinkVersions';

describe('drink versions', () => {
  it('counts on from the newest version, whichever one it starts from', () => {
    expect(nextVersionName('Night Shift', [])).toBe('Night Shift v2');
    expect(nextVersionName('Night Shift', ['Night Shift', 'night shift V3', 'Night Shift Sour v9'])).toBe('Night Shift v4');
    expect(nextVersionName('Night Shift v2', ['Night Shift'])).toBe('Night Shift v3');
    expect(baseName('Corpse Reviver No. 2')).toBe('Corpse Reviver No. 2');
  });

  it('knows the drinks made in the builder', () => {
    const collections = [{ id: 7, name: 'My Creations' }, { id: 8, name: 'Book' }];
    expect(isOwnDrink({ name: 'A', ingredients: [], collection_id: 7 }, collections)).toBe(true);
    expect(isOwnDrink({ name: 'B', ingredients: [], collection_id: 8 }, collections)).toBe(false);
    expect(isOwnDrink({ name: 'C', ingredients: [] }, [])).toBe(false);
  });
});
