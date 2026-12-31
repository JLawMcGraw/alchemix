import { describe, expect, it } from 'vitest';
import { scaleIngredient, splitSteps } from './scaleIngredient';

const scaled = (text: string, factor: number): string => {
  const { amount, rest } = scaleIngredient(text, factor);
  return [amount, rest].filter(Boolean).join(' ');
};

describe('scaleIngredient', () => {
  it.each([
    ['1½ ounces gin', 2, '3 ounces gin'],
    ['1 1/2 ounces 151-proof Demerara rum', 2, '3 ounces 151-proof Demerara rum'],
    ['¾ ounce lime juice', 2, '1½ ounces lime juice'],
    ['1/2 oz honey syrup', 3, '1½ oz honey syrup'],
    ['1 dash Angostura bitters', 2, '2 dashes Angostura bitters'],
    ['Dash Angostura bitters', 3, '3 dashes Angostura bitters'],
    ['2 to 3 dashes absinthe', 2, '4 to 6 dashes absinthe'],
    ['30 ml (1 ounce) rum', 2, '60 ml (2 ounces) rum'],
    ['8 ounces (1 cup) crushed ice', 2, '16 ounces (2 cups) crushed ice'],
    ['6 drops (1/8 teaspoon) Pernod', 2, '12 drops (¼ teaspoon) Pernod'],
    ['1 (750 ml) bottle white rum', 2, '2 (750 ml) bottle white rum'],
    ['3 (6-inch) cinnamon sticks', 2, '6 (6-inch) cinnamon sticks'],
    ['151-proof rum', 2, '151-proof rum'],
    ['Mint sprig', 4, 'Mint sprig'],
    ['1/3 oz grenadine', 2, '⅔ oz grenadine'],
    ['4cl gin', 2, '8 cl gin'],
    ['2tsp sugar', 3, '6 tsp sugar'],
    ['1 ounce plus 1 teaspoon lime juice', 2, '2 ounces plus 2 teaspoons lime juice'],
    ['1 ounce and 1 orange twist', 2, '2 ounces and 1 orange twist'],
  ])('%s × %i', (text, factor, expected) => {
    expect(scaled(text, factor)).toBe(expected);
  });

  it('keeps the amount apart, so that it can stand out', () => {
    expect(scaleIngredient('2 oz gin', 1)).toEqual({ amount: '2', rest: 'oz gin' });
  });
});

describe('splitSteps', () => {
  it('makes a step of each sentence', () => {
    expect(splitSteps('Shake with ice. Strain into a coupe. Garnish with 1.5 oz. of foam.')).toEqual([
      'Shake with ice.', 'Strain into a coupe.', 'Garnish with 1.5 oz. of foam.',
    ]);
  });

  it('puts sentences back together that a book broke over lines', () => {
    expect(splitSteps('Pour into a pilsner glass, adding more crushed\nice to fill. Dust with nutmeg.\nGARNISH Mint sprig\nNOTE Use a chilled glass')).toEqual([
      'Pour into a pilsner glass, adding more crushed ice to fill.', 'Dust with nutmeg.', 'GARNISH Mint sprig', 'NOTE Use a chilled glass',
    ]);
  });

  it('drops the numbers of a numbered list', () => {
    expect(splitSteps('1. Muddle the mint\n2) Add rum')).toEqual(['Muddle the mint', 'Add rum']);
    expect(splitSteps(undefined)).toEqual([]);
  });
});
