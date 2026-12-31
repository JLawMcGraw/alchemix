import { describe, expect, it } from 'vitest';
import { shoppingListService, type BottleData } from './ShoppingListService';
import { shortTastingNote } from './tastingNotes';

describe('shortTastingNote', () => {
  it.each([
    ['Nose: Oak, vanilla\nPalate: Dark fruit, smoky tobacco\nFinish: Long', 'Dark fruit, smoky tobacco'],
    ['Nose\n\nZesty orange\n\nBody\n\nIntensely orange, bittersweet\n\nFinish\n\nLingering', 'Intensely orange, bittersweet'],
    ['Pot still white rum. Banana yogurt and papaya.', 'Pot still white rum. Banana yogurt and papaya'],
    ['', null],
    [null, null],
  ])('%j', (notes, expected) => expect(shortTastingNote(notes)).toBe(expected));

  it('cuts long notes between two flavors', () => {
    const note = shortTastingNote(`Palate: ${Array.from({ length: 30 }, (_, i) => `flavor${i}`).join(', ')}`)!;
    expect(note.length).toBeLessThanOrEqual(111);
    expect(note).toMatch(/flavor\d+…$/);
  });
});

describe('notes on matched bottles', () => {
  const rum = (name: string, notes: string | null): BottleData => ({
    name, liquorType: 'Aged Rum', detailedClassification: null, abv: '40%', location: null, notes,
  });

  it('come with the bottle, and never change which ones match or their order', () => {
    const plain = shoppingListService.matchBottles(['2 oz aged rum'], [rum('A', null), rum('B', null)])[0].bottles;
    const noted = shoppingListService.matchBottles(['2 oz aged rum'], [rum('A', 'Palate: White, light'), rum('B', 'Palate: Oak')])[0].bottles;
    expect(plain).toEqual([{ name: 'A', isCloseMatch: true }, { name: 'B', isCloseMatch: true }]);
    expect(noted).toEqual([{ ...plain[0], note: 'White, light' }, { ...plain[1], note: 'Oak' }]);
  });
});
