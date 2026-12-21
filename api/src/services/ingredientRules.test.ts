import { describe, expect, it, vi } from 'vitest';

vi.mock('../database/db', () => ({ queryOne: vi.fn(), queryAll: vi.fn(), execute: vi.fn() }));

import { shoppingListService, type BottleData } from './ShoppingListService';

const bottle = (name: string, liquorType: string | null = null): BottleData => ({
  name,
  liquorType,
  detailedClassification: null,
});
const has = (ingredient: string, ...bottles: BottleData[]) =>
  shoppingListService.findMissingIngredients([ingredient], bottles).length === 0;

describe('ingredient matching rules', () => {
  it.each([
    ['1 oz Lime Juice', bottle('Limes')],
    ['1 oz Fresh Lemon Juice', bottle('Lemons')],
    ['1 Lime Wheel', bottle('Limes')],
    ['1 Orange Peel', bottle('Oranges')],
    ['2 Orange Slices', bottle('Oranges')],
    ['1 Lemon Twist', bottle('Lemon Juice')],
    ['Juice of 1 lime', bottle('Fresh Limes')],
    ['1 oz Orange Juice', bottle('Simply Orange', 'Orange Juice')],
  ])('citrus: %s is covered by %o', (ingredient, owned) => {
    expect(has(ingredient, owned)).toBe(true);
  });

  it.each([
    ['1 Orange Peel', bottle('Fee Brothers', 'Orange Bitters')],
    ['1 oz Orange Juice', bottle('Orange Curacao', 'Liqueur')],
    ['1 oz Lime Juice', bottle("Rose's Lime Cordial")],
    ['1 oz Lemon Juice', bottle('Lemon Hart 151', 'Demerara Rum')],
    ['1 oz Lemon Juice', bottle('Lime Juice')],
    ['3 drops Orange Flower Water', bottle('Oranges')],
  ])('citrus: %s is not covered by %o', (ingredient, owned) => {
    expect(has(ingredient, owned)).toBe(false);
  });

  it.each([
    ['2 oz Whiskey', bottle('Buffalo Trace', 'Bourbon')],
    ['2 oz Whisky', bottle('Rittenhouse', 'Rye')],
    ['2 oz Gin', bottle('Tanqueray', 'London Dry')],
    ['2 oz London Dry Gin', bottle('Tanqueray', 'London Dry')],
    ['2 oz Tequila', bottle('Espolon', 'Reposado')],
    ['2 oz Blanco Tequila', bottle('Espolon', 'Blanco')],
  ])('spirit family: %s is covered by %o', (ingredient, owned) => {
    expect(has(ingredient, owned)).toBe(true);
  });

  it.each([
    ['2 oz Bourbon', bottle('Rittenhouse', 'Rye')],
    ['2 oz Scotch', bottle('Buffalo Trace', 'Bourbon')],
    ['2 oz Irish Whiskey', bottle('Buffalo Trace', 'Bourbon')],
    ['2 oz Tequila', bottle('Del Maguey Vida', 'Mezcal')],
    ['2 oz Tequila', bottle('Vida Reposado', 'Mezcal')],
    ['2 oz Tequila', bottle('Dolin Blanco', 'Vermouth')],
    ['2 oz Tequila', bottle('Zacapa Reposado', 'Rum')],
    ['2 oz Gin', bottle('Sipsmith Sloe Gin', 'Liqueur')],
    ['2 oz Gin', bottle('Sipsmith Sloe Gin', 'Gin')],
    ['2 oz Brandy', bottle('Rothman Apricot Brandy', 'Liqueur')],
    ['2 oz Whiskey', bottle('Fireball', 'Whiskey Liqueur')],
  ])('spirit family: %s is not covered by %o', (ingredient, owned) => {
    expect(has(ingredient, owned)).toBe(false);
  });

  it('still matches a lookalike when the recipe asks for it by name', () => {
    expect(has('1 oz Sloe Gin', bottle('Sipsmith Sloe Gin', 'Liqueur'))).toBe(true);
    expect(has('1 oz Apricot Brandy', bottle('Rothman Apricot Brandy', 'Liqueur'))).toBe(true);
  });

  it.each([
    ['2-3 dashes Angostura bitters', 'angostura bitters'],
    ['8-10 Fresh basil leaves', 'basil leaves'],
    ['Club soda to top', 'club soda'],
    ['Salt for rim', 'salt'],
    ['1 Lime, quartered', 'lime'],
    ['Absinthe rinse', 'absinthe'],
    ['1 oz Passion fruit pur\u00e9e', 'passion fruit puree'],
    ['Lemon twist or olive for garnish', ''],
    ['4 oz Hot coffee', 'coffee'],
    ['1 oz Cointreau', 'cointreau'],
    ['0.5 oz Grand Marnier', 'grand marnier'],
    ['0.75 oz St-Germain', 'st-germain'],
  ])('reads "%s" as "%s"', (ingredient, expected) => {
    expect(shoppingListService.parseIngredientName(ingredient)).toBe(expected);
  });

  it('needs orange liqueur for a White Lady', () => {
    const whiteLady = ['2 oz Gin', '1 oz Cointreau', '1 oz Fresh lemon juice'];
    const bar = [bottle('Tanqueray', 'London Dry Gin'), bottle('Lemons')];
    expect(shoppingListService.findMissingIngredients(whiteLady, bar)).toEqual(['cointreau']);
    expect(shoppingListService.isCraftable(whiteLady, [...bar, bottle('Cointreau', 'Triple Sec')])).toBe(true);
  });

  it('counts an Old Fashioned as craftable with just bourbon', () => {
    const oldFashioned = ['2 oz Bourbon or rye whiskey', '1 Sugar cube', '2-3 dashes Angostura bitters', 'Orange peel for garnish'];
    expect(shoppingListService.isCraftable(oldFashioned, [bottle('Buffalo Trace', 'Bourbon')])).toBe(true);
  });

  it('matches herbs, plurals and generic orange liqueur', () => {
    expect(has('3 Basil Leaves', bottle('Basil'))).toBe(true);
    expect(has('1 Rosemary Sprig', bottle('Rosemary'))).toBe(true);
    expect(has('1 Maraschino Cherry', bottle('Maraschino Cherries'))).toBe(true);
    expect(has('1 Maraschino Cherry', bottle('Luxardo Maraschino Liqueur'))).toBe(false);
    expect(has('1 oz Orange Liqueur', bottle('Cointreau', 'Triple Sec'))).toBe(true);
    expect(has('1 oz Orange Liqueur', bottle('Chartreuse', 'Herbal Liqueur'))).toBe(false);
  });
});
