import { describe, expect, it } from 'vitest';
import { bottlesToShow } from './useIngredientMatches';

const cruzan = { name: 'Cruzan 151 Proof Rum' };
const hamilton = { name: 'Hamilton 151 Overproof' };

describe('bottlesToShow', () => {
  it('keeps the best bottle first when the recipe names it', () => {
    expect(bottlesToShow('1 ounce amber 151-proof Caribbean rum (such as Cruzan or Bacardi)', [cruzan, hamilton])).toEqual([cruzan, hamilton]);
  });

  it('shows nothing when the only bottle is what the line says', () => {
    expect(bottlesToShow('1 ounce fresh lime juice', [{ name: 'Lime / Lime Juice' }])).toEqual([]);
    expect(bottlesToShow('1 ounce fresh lime juice')).toEqual([]);
  });
});
