import { describe, expect, it } from 'vitest';
import { getRecipeStyle, ingredientOunces } from './recipeStyle';

describe('ingredientOunces', () => {
  it.each([
    ['1½ ounces rye', 1.5],
    ['1 1/2 oz gin', 1.5],
    ['3/4 oz lime juice', 0.75],
    ['.5 oz Campari', 0.5],
    ['30ml lime juice', 1],
    ['2 cups orgeat', 16],
    ['16 ounces (2 cups) lime juice', 16],
    ['3 fifths (3 full 750 ml bottles) rum', 75],
    ['2 (750 ml) bottles rum', 50],
    ['1 tablespoon sugar', 0.5],
  ])('%s', (ingredient, expected) => expect(ingredientOunces(ingredient)).toBeCloseTo(expected));

  it('reads the low end of a range', () => {
    expect(ingredientOunces('2 to 4 dashes bitters')).toBeCloseTo(2 / 32);
  });

  it.each(['1 egg white', 'Rum', 'Lemon twist'])('has no amount for %s', (ingredient) => {
    expect(ingredientOunces(ingredient)).toBeNull();
  });
});

describe('getRecipeStyle', () => {
  it.each<[string, string[]]>([
    ['Bombo', ['¼ ounce SC Demerara syrup', '2 ounces blended aged rum']],
    ['Corn and Oil', ['½ ounce Velvet Falernum', '2 ounces aged rum', '2 to 4 dashes Angostura bitters']],
    ['Old Fashioned', ['2 oz Bourbon', '1 Sugar cube', 'Orange peel for garnish']],
    ["Ti' Punch", ['2 oz Rhum agricole', '1/2 oz Cane syrup', '1 Lime disc']],
    ['Sazerac', ['Absinthe (rinse)', '2 oz Rye', "3 dashes Peychaud's bitters"]],
    ['Manhattan', ['2½ ounces rye', '¾ ounce coffee-infused sweet vermouth', '1 brandied cherry']],
  ])('%s is spirit-forward', (name, ingredients) => {
    expect(getRecipeStyle(name, ingredients)).toBe('spirit-forward');
  });

  // Drinks that were wrongly offered as spirit-forward
  it.each<[string, string[]]>([
    ['Kapu Kai', ['¾ ounce lime juice', '¾ ounce syrup', '1½ ounces rum']],
    ["Planter's Punch", ['1 ounce lime juice', '¾ ounce syrup', '3 ounces Jamaican rum']],
    ['Hot rum', ['4 ounces boiling water', '2 ounces rum']],
    ['Caipirinha', ['2 oz Cachaça', '1 Lime, quartered', '2 tsp Sugar']],
    ['Espresso Martini', ['2 oz Vodka', '1 oz Fresh espresso', '1/2 oz Coffee liqueur']],
    ['Bamboo', ['1 1/2 oz Fino sherry', '1 1/2 oz Dry vermouth']],
  ])('%s is not', (name, ingredients) => {
    expect(getRecipeStyle(name, ingredients)).toBeNull();
  });

  it('spots recipes for a group', () => {
    expect(
      getRecipeStyle('Barbancourt Rum Cup', ['16 ounces (2 cups) lime juice', '16 ounces orgeat syrup', '3 fifths rum'])
    ).toBe('batch');
  });

  it.each<[string, string[]]>([
    ['Sugar Syrup', ['Sugar', 'Water']],
    ['SC Honey Mix', ['1½ cups honey', '1½ cups water']],
    ['Pimento Liqueur', ['1 bottle rum', '2 cups sugar']],
    ['Navy Grog Ice Cone', []],
    ['Secret Barrel', ['SECRET INGREDIENTS']],
  ])('%s is not a drink', (name, ingredients) => {
    expect(getRecipeStyle(name, ingredients)).toBe('not-a-drink');
  });

  it('still counts a recipe without amounts as a drink', () => {
    expect(getRecipeStyle('Rum and Coke', ['Rum', 'Coke'])).toBeNull();
  });
});
