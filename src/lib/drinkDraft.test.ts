import { describe, it, expect } from 'vitest';
import { bottlesFor, designedLines, formatAmount, isInStock, lineToText, servingOf, stepAmount, textToLines } from './drinkDraft';
import { ALL_ELEMENTS, getElementBySymbol, type PeriodicElement } from './periodicTable';

const element = (symbol: string) => getElementBySymbol(symbol) as PeriodicElement;

describe('servingOf', () => {
  it('adds a usual amount under the name a recipe would use', () => {
    expect(servingOf(element('Rm'), false)).toEqual({ name: 'Rum', amount: 2, unit: 'oz' });
    expect(servingOf(element('Rm'), true).amount).toBe(0.5);
    expect(servingOf(element('Li'), true)).toEqual({ name: 'Lime juice', amount: 0.75, unit: 'oz' });
    expect(servingOf(element('An'), true)).toEqual({ name: 'Angostura bitters', amount: 2, unit: 'dash' });
  });

  it('has a serving for every element', () => {
    for (const each of ALL_ELEMENTS) expect(servingOf(each, true).name).not.toBe('');
  });
});

describe('bottlesFor', () => {
  const items = [
    { name: 'Hamilton 86', type: 'Rum', abv: '43%', stock_number: 1 },
    { name: 'Cruzan 151', type: 'Rum', abv: '75.5%', stock_number: 0 },
    { name: 'Beefeater', type: 'Gin', abv: '40%', stock_number: 1 },
    { name: 'Mystery Rum', type: 'Rum', stock_number: 1 },
  ];

  it('offers what is in stock and has a known strength', () => {
    expect(bottlesFor('Rum', items)).toEqual([{ name: 'Hamilton 86', abv: 43 }]);
    expect(bottlesFor('Lime juice', items)).toEqual([]);
  });
});

describe('designedLines', () => {
  const items = [{ name: 'Hamilton 86', type: 'Rum', abv: '43%', stock_number: 1 }, { name: 'Empty Gin', abv: '40%', stock_number: 0 }];
  const line = { name: 'X', amount: 1, unit: 'oz' as const, bottle: '', abv: null, range: null };

  it('uses your own bottle as you named it, and keeps one you do not have', () => {
    const lines = designedLines([{ ...line, bottle: 'hamilton 86', abv: 40 }, { ...line, bottle: 'Wild Turkey 81', abv: 40.5 }, { ...line, bottle: 'Amaro delle Sirene' }, line], items);
    expect(lines.map(({ bottle }) => bottle)).toEqual([{ name: 'Hamilton 86', abv: 43 }, { name: 'Wild Turkey 81', abv: 40.5 }, { name: 'Amaro delle Sirene' }, undefined]);
  });

  it('keeps the range of a line the bartender left alone', () => {
    const before = [{ id: 1, name: 'X', amount: 1, unit: 'oz', range: { from: 0.5, to: 1.5 } }];
    const lines = designedLines([line, { ...line, amount: 2 }, { ...line, range: { from: 1, to: 2 } }], items, before);
    expect(lines.map(({ range }) => range)).toEqual([{ from: 0.5, to: 1.5 }, undefined, { from: 1, to: 2 }]);
  });

  it('knows an empty or unknown bottle is not in stock', () => {
    expect(['hamilton 86', 'Empty Gin', 'Wild Turkey 81'].map((name) => isInStock(name, items))).toEqual([true, false, false]);
    expect(['Hamilton 86 Demerara Rum', 'Hamilton 151'].map((name) => isInStock(name, items))).toEqual([true, false]);
  });
});

describe('amounts', () => {
  it('steps to the next quarter ounce, dash or whole', () => {
    expect(stepAmount({ amount: 0.75, unit: 'oz' }, 1)).toBe(1);
    expect(stepAmount({ amount: 1 / 3, unit: 'oz' }, 1)).toBe(0.5);
    expect(stepAmount({ amount: 1 / 3, unit: 'oz' }, -1)).toBe(0.25);
    expect(stepAmount({ amount: 0.25, unit: 'oz' }, -1)).toBe(0.25);
    expect(stepAmount({ amount: 2, unit: 'dash' }, -1)).toBe(1);
    expect(stepAmount({ amount: null, unit: '' }, 1)).toBe(1);
  });

  it('writes fractions the way recipes do', () => {
    expect([0.75, 1.5, 2, 1 / 3, 0.3].map(formatAmount)).toEqual(['¾', '1½', '2', '⅓', '0.3']);
  });
});

describe('lines and text', () => {
  it('writes a line as in a recipe', () => {
    expect(lineToText({ name: 'Rum', amount: 2, unit: 'oz', bottle: { name: 'Hamilton 86', abv: 43 } })).toBe('2 oz Rum (Hamilton 86)');
    expect(lineToText({ name: 'Angostura bitters', amount: 2, unit: 'dash' })).toBe('2 dashes Angostura bitters');
    expect(lineToText({ name: 'Egg white', amount: 1, unit: '' })).toBe('1 Egg white');
    expect(lineToText({ name: 'Mint sprig', amount: null, unit: '' })).toBe('Mint sprig');
  });

  it('reads a line back without losing words', () => {
    expect(textToLines('¾ ounce Dolin dry vermouth')).toEqual([{ name: 'Dolin dry vermouth', amount: 0.75, unit: 'oz' }]);
    expect(textToLines('Orange peel')).toEqual([{ name: 'Orange peel', amount: null, unit: '' }]);
    expect(textToLines('1/2 oz each: gin and brandy').map(({ name }) => name)).toEqual(['gin', 'brandy']);
  });
});
