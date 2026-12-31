import { describe, it, expect } from 'vitest';
import { joinWrappedIngredients, splitIngredients } from './ingredientLines';

describe('splitIngredients', () => {
  it.each([
    ['2 oz gin; 1 oz vermouth', ['2 oz gin', '1 oz vermouth']],
    ['2 oz gin | 1 oz vermouth', ['2 oz gin', '1 oz vermouth']],
    ['2 oz gin\r\n1 oz vermouth\n', ['2 oz gin', '1 oz vermouth']],
    ['Rum, Lime Juice, Simple Syrup', ['Rum', 'Lime Juice', 'Simple Syrup']],
    ['Gin', ['Gin']],
    ['  ', []],
  ])('splits %j', (text, expected) => {
    expect(splitIngredients(text)).toEqual(expected);
  });

  it('keeps a note that wraps onto the next line', () => {
    expect(splitIngredients('1 oz liqueur (such as Rothman or Giffard\nAbricot du Roussillon)\n1 oz rum')).toEqual([
      '1 oz liqueur (such as Rothman or Giffard Abricot du Roussillon)',
      '1 oz rum',
    ]);
  });

  it('ignores a semicolon inside a note', () => {
    expect(splitIngredients('5 cups sugar (depends on yield; see method)\n4 cups water')).toEqual([
      '5 cups sugar (depends on yield; see method)',
      '4 cups water',
    ]);
  });

  it('still splits after a "(" that never closes', () => {
    expect(splitIngredients('2 oz rum (aged\n1 oz lime juice')).toEqual(['2 oz rum (aged', '1 oz lime juice']);
  });
});

describe('joinWrappedIngredients', () => {
  it('joins a wrapped note', () => {
    expect(joinWrappedIngredients(['1 oz liqueur (or Giffard', 'Abricot du Roussillon)', '1 oz rum'])).toEqual([
      '1 oz liqueur (or Giffard Abricot du Roussillon)',
      '1 oz rum',
    ]);
  });

  it.each([
    [['2 oz rum (aged', '1 oz lime juice']],
    [['2 oz rum (aged', '1 oz lime juice (fresh)']],
    [['1 oz lime juice (fresh)', 'dry champagne']],
  ])('leaves %j alone', (lines) => {
    expect(joinWrappedIngredients(lines)).toEqual(lines);
  });
});
