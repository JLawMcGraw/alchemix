import { describe, expect, it } from 'vitest';
import type { MissingItem } from '@alchemix/types';
import { describeMissing, findHouseRecipes, getReadiness } from './missingKinds';

const NO_RECIPES = new Map<string, number>();

describe('describeMissing', () => {
  it.each(['orange juice', 'basil leaves', 'coconut cream', 'ginger beer', 'passion fruit puree or passion fruit juice', 'vanilla extract'])(
    '%s comes from the store',
    (name) => expect(describeMissing(name, NO_RECIPES).kind).toBe('grocery')
  );

  it.each(['cinnamon syrup', 'raspberry syrup', "donn's mix #1"])('%s is made at home', (name) =>
    expect(describeMissing(name, NO_RECIPES).kind).toBe('homemade')
  );

  it.each(['sweet vermouth', 'orange liqueur', 'cherry heering', 'pear brandy', 'orange bitters', 'coconut rum', 'irish cream', 'green chartreuse'])(
    '%s is a bottle',
    (name) => expect(describeMissing(name, NO_RECIPES).kind).toBe('bottle')
  );

  it("points to the user's own recipe, whatever the book calls it", () => {
    const house = findHouseRecipes([
      { id: 7, name: 'SC Cinnamon Syrup', ingredients: ['2 cups water', '4 cups sugar', '3 cinnamon sticks'] },
      { id: 8, name: 'Hibiscus Liqueur', ingredients: ['1 cup dried hibiscus', '1 bottle rum'] },
      { id: 9, name: 'Daiquiri', ingredients: ['2 oz white rum', '1 oz lime juice'] },
    ]);
    expect(describeMissing('cinnamon syrup', house)).toEqual({ name: 'cinnamon syrup', kind: 'homemade', recipeId: 7 });
    expect(describeMissing('hibiscus liqueur', house)).toEqual({ name: 'hibiscus liqueur', kind: 'homemade', recipeId: 8 });
    expect(house.has('daiquiri')).toBe(false);
  });
});

describe('getReadiness', () => {
  const item = (kind: MissingItem['kind']): MissingItem => ({ name: kind, kind });

  it.each([
    [[], 'ready'],
    [[item('grocery'), item('grocery'), item('grocery')], 'store'],
    [[item('grocery'), item('homemade')], 'homemade'],
    [[item('grocery'), item('homemade'), item('bottle')], 'one-bottle'],
    [[item('bottle'), item('bottle')], 'far'],
  ])('goes by the hardest thing missing (%#)', (missing, expected) => {
    expect(getReadiness(missing)).toBe(expected);
  });
});
