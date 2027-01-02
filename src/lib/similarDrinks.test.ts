import { describe, it, expect } from 'vitest';
import { compareDrink, describePosition, toComparable } from './similarDrinks';

/** Ten daiquiris, from tart to sweet */
const DAIQUIRIS = Array.from({ length: 10 }, (_, i) =>
  toComparable(`Daiquiri ${i}`, ['2 oz white rum', '1 oz lime juice', `${0.6 + i * 0.05} oz simple syrup`])
);
const draft = (...ingredients: string[]) => toComparable('Draft', ingredients);

describe('toComparable', () => {
  it('tells the style from the ingredients', () => {
    expect(draft('2 oz gin', '1 oz lemon juice').style).toBe('sour');
    expect(draft('2 oz gin', '1 oz lemon juice', 'Club soda to top').style).toBe('long sour');
    expect(draft('2 oz rye', '1 oz sweet vermouth').style).toBe('spirit-forward');
    expect(draft('2 oz vodka', '4 oz ginger beer').style).toBe('long');
    expect(draft('2 oz rum', '3 oz pineapple juice').style).toBe('fruity');
    expect(draft('2 oz rum', '1 oz lime juice', '1 oz cream').style).toBe('creamy');
  });

  it('does not call a drink with a piece of lime or ice a sour or a long drink', () => {
    expect(draft('2 oz rum', '1 lime disc', '4 oz crushed ice').style).toBe('spirit-forward');
  });
});

describe('describePosition', () => {
  const words: [string, string, string] = ['More sour', 'Less sour', 'As sour'];

  it('names the side only when a drink is outside the middle half', () => {
    expect(describePosition({ moreThan: 18, lessThan: 2, of: 20 }, words)).toBe('More sour than 18 of 20');
    expect(describePosition({ moreThan: 1, lessThan: 17, of: 20 }, words)).toBe('Less sour than 17 of 20');
    expect(describePosition({ moreThan: 9, lessThan: 10, of: 20 }, words)).toBe('As sour as most');
  });
});

describe('compareDrink', () => {
  it('places a drink among the similar ones', () => {
    const tart = compareDrink(draft('2 oz white rum', '2 oz lime juice', '0.75 oz simple syrup'), DAIQUIRIS);
    expect(tart?.sourness).toEqual({ moreThan: 10, lessThan: 0, of: 10 });
    const sweet = compareDrink(draft('2 oz white rum', '1 oz lime juice', '2 oz simple syrup'), DAIQUIRIS);
    expect(sweet?.sourness).toEqual({ moreThan: 0, lessThan: 10, of: 10 });
    expect(sweet?.sweetness.moreThan).toBe(10);
  });

  it('gives the ranges for a drink of the same size', () => {
    const single = compareDrink(draft('2 oz white rum', '1 oz lime juice', '0.8 oz simple syrup'), DAIQUIRIS);
    const double = compareDrink(draft('4 oz white rum', '2 oz lime juice', '1.6 oz simple syrup'), DAIQUIRIS);
    expect(single?.ranges.acid.low).toBeCloseTo(1, 1);
    expect(double?.ranges.acid.low).toBeCloseTo(2 * (single?.ranges.acid.low ?? 0));
  });

  it('puts the drinks with the most in common first', () => {
    const margarita = toComparable('Margarita', ['2 oz tequila', '1 oz lime juice', '1 oz Cointreau']);
    const result = compareDrink(draft('2 oz tequila', '1 oz lime juice', '0.5 oz Cointreau'), [...DAIQUIRIS, margarita]);
    expect(result?.similar[0].name).toBe('Margarita');
  });

  it('counts versions of one drink once', () => {
    const versions = ['Fog Cutter', 'Fog Cutter New'].map((name) => toComparable(name, ['2 oz white rum', '1 oz lime juice', '1 oz simple syrup']));
    const result = compareDrink(draft('2 oz white rum', '1 oz lime juice'), [...DAIQUIRIS, ...versions]);
    expect(result?.similar.filter(({ name }) => name.startsWith('Fog'))).toHaveLength(1);
  });

  it('has nothing to say with too few similar drinks', () => {
    expect(compareDrink(draft('2 oz rye', '1 oz sweet vermouth'), DAIQUIRIS)).toBeNull();
  });

  it('has no sourness for a drink without citrus', () => {
    const stirred = Array.from({ length: 8 }, (_, i) => toComparable(`Stirred ${i}`, ['2 oz rye', `${0.5 + i / 10} oz sweet vermouth`]));
    expect(compareDrink(draft('2 oz rye', '1 oz sweet vermouth'), stirred)?.sourness).toBeNull();
  });
});
