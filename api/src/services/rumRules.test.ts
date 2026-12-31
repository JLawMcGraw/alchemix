import { describe, expect, it } from 'vitest';
import { shoppingListService, type BottleData } from './ShoppingListService';
import { readRumCall } from './rumRules';

const bottle = (name: string, liquorType: string, abv = '40%', location: string | null = null): BottleData => ({
  name, liquorType, detailedClassification: null, abv, location,
});

const BAR = {
  white: bottle('Cruzan Estate Light Rum (White)', 'Rum', '40%', 'St. Croix, USVI'),
  agedLight: bottle('Cruzan Light Rum Aged 5 Years', 'Rum', '40%', 'St. Croix, USVI'),
  singleBarrel: bottle('Cruzan Single Barrel Premium Extra Aged Rum', 'Rum', '40%', 'St. Croix, USVI'),
  demerara: bottle('El Dorado Aged 8 Years', 'Demerara Rum', '40', 'East Bank Demerara, Guyana'),
  black: bottle('Hamilton Jamaican Pot Still Black', 'Rum', '46.50%', 'Worthy Park Estate, Jamaica'),
  hampden: bottle('Hampden Estate Pagos Rum', 'Rum', '52', 'Trelawny, Jamaica'),
  hamilton151: bottle('Hamilton 151 Overproof', 'Demerara Overproof Rum', '75.50%', 'Guyana'),
  cruzan151: bottle('Cruzan 151 Proof Rum', 'Overproof Rum', '75.50%', 'St. Croix, USVI'),
  threeStars: bottle('Plantation Rum 3 Stars', 'Rum', '41%', 'Barbados, Jamaica, Trinidad (Blended in France)'),
  agricoleBlanc: bottle('Neisson Rhum Agricole Blanc', 'Rhum Agricole', '50', 'Martinique'),
  agricoleAged: bottle('Neisson Eleve Sous Bois Rhum', 'Rhum Agricole', '50%', 'Martinique'),
  mango: bottle('Cruzan Mango Rum', 'Flavored Rum', '21%', 'St. Croix, USVI'),
};
const ALL = Object.values(BAR);

const pick = (ingredient: string): string[] =>
  shoppingListService.matchBottles([ingredient], ALL)[0].bottles.map(({ name }) => name);

describe('matching rum', () => {
  it.each([
    ['1 oz dark Jamaican rum', BAR.black],
    ['2 ounces black blended rum', BAR.black],
    ['2 ounces Appleton Estate V/X rum', BAR.hampden],
    ['1 ounce Demerara rum', BAR.demerara],
    ['1½ ounces 151-proof Demerara rum (Lemon Hart or El Dorado)', BAR.hamilton151],
    ['1 ounce black blended overproof rum', BAR.hamilton151],
    ['2 ounces La Favorite Rhum Agricole Blanc', BAR.agricoleBlanc],
    ['1 ounce cane AOC Martinique rhum agricole vieux', BAR.agricoleAged],
    ['2 oz light Puerto Rican rum', BAR.white],
    ['2 ounces blended aged rum (Jamaica)', BAR.hampden],
  ])('%s', (ingredient, expected) => {
    expect(pick(ingredient)[0]).toBe(expected.name);
  });

  it('keeps flavored, overproof, white and agricole rum out of an aged rum drink', () => {
    const picks = pick('2 ounces blended aged rum');
    expect(picks.slice(0, 2).sort()).toEqual([BAR.singleBarrel.name, BAR.demerara.name].sort());
    for (const wrong of [BAR.mango, BAR.cruzan151, BAR.hamilton151, BAR.white, BAR.threeStars, BAR.agricoleBlanc]) {
      expect(picks).not.toContain(wrong.name);
    }
  });

  describe('Coconut Cartel, an aged rum that only sounds flavored', () => {
    const cartel = bottle('Coconut Cartel Special Dark Rum', 'Rum', '40', 'Guatemala');
    const isMissing = (ingredient: string): boolean =>
      shoppingListService.findMissingIngredients([ingredient], [cartel]).length > 0;

    it.each(['2 ounces blended aged rum', '1 oz dark rum', '2 oz rum', '2 oz Coconut Cartel rum'])('makes %s', (ingredient) => {
      expect(isMissing(ingredient)).toBe(false);
      expect(shoppingListService.matchBottles([ingredient], [cartel, BAR.mango])[0].bottles.map(({ name }) => name)).toEqual([cartel.name]);
    });

    it.each(['1 ounce coconut rum', '2 ounces coconut water', '1 coconut', '1 ounce coconut cream', '2 oz white rum', '1 oz dark Jamaican rum'])(
      'does not stand in for %s',
      (ingredient) => expect(isMissing(ingredient)).toBe(true)
    );

    it('leaves real coconut rum flavored', () => {
      const malibu = bottle('Malibu Coconut Rum', 'Rum', '40');
      expect(shoppingListService.findMissingIngredients(['1 ounce coconut rum'], [malibu])).toEqual([]);
      expect(shoppingListService.findMissingIngredients(['2 ounces blended aged rum'], [malibu])).toHaveLength(1);
    });
  });

  it('uses a different 151 for each when a recipe wants two', () => {
    const bar = [BAR.hamilton151, BAR.cruzan151];
    const picks = shoppingListService
      .matchBottles(['1 ounce amber 151-proof Caribbean rum (such as Cruzan or Bacardi)', '½ ounce Lemon Hart 151-proof Demerara rum'], bar)
      .map(({ bottles }) => bottles[0].name);
    expect(picks).toEqual([BAR.cruzan151.name, BAR.hamilton151.name]);
  });

  it('puts the brand a recipe names first among equals', () => {
    const gins = [bottle('Bombay Sapphire', 'London Dry Gin'), bottle('Beefeater', 'London Dry Gin')];
    expect(shoppingListService.matchBottles(['1 ounce gin (Beefeater preferred)'], gins)[0].bottles[0].name).toBe('Beefeater');
  });

  it('does not see El Dorado in Ron del Barrilito', () => {
    expect(shoppingListService.matchBottles(['1 ounce Ron del Barrilito 3-Star Rum'], [BAR.singleBarrel, BAR.demerara])[0].bottles[0].name).toBe(
      BAR.singleBarrel.name
    );
  });

  it('marks a stand-in as one', () => {
    const [{ bottles }] = shoppingListService.matchBottles(['1½ ounces 151-proof Demerara rum'], ALL);
    expect(bottles).toEqual([
      { name: BAR.hamilton151.name, isCloseMatch: true },
      { name: BAR.cruzan151.name, isCloseMatch: false },
    ]);
  });

  it.each([
    ['2 ounces blended aged rum', [BAR.mango]],
    ['2 ounces blended aged rum', [BAR.cruzan151]],
    ['2 oz white rum', [BAR.demerara]],
    ['½ ounce Cruzan black strap rum', ALL],
    ['1 ounce dark Jamaican rum', [BAR.threeStars]],
    ['1 ounce coconut rum', ALL],
  ])('counts %s as missing without the right bottle', (ingredient, bottles) => {
    expect(shoppingListService.findMissingIngredients([ingredient], bottles)).toHaveLength(1);
  });

  it('accepts any plain rum when that is all a recipe asks for', () => {
    expect(shoppingListService.findMissingIngredients(['2 oz rum'], [BAR.white])).toEqual([]);
    expect(shoppingListService.findMissingIngredients(['2 oz rum'], [BAR.mango])).toHaveLength(1);
  });

  it('works without strength or origin', () => {
    const plain: BottleData = { name: 'White Rum', liquorType: 'Rum', detailedClassification: null };
    expect(shoppingListService.findMissingIngredients(['2 oz White Rum'], [plain])).toEqual([]);
  });

  it.each(['½ ounce Rhum Clément Créole Shrubb', '1 oz spiced rum', '2 oz raisin-infused rum', '1 oz gin'])(
    'leaves %s to be matched by name',
    (ingredient) => expect(readRumCall(ingredient)).toBeNull()
  );
});

describe('rum labels that are easy to misread', () => {
  const best = (ingredient: string, ...bar: BottleData[]) => shoppingListService.matchBottles([ingredient], bar)[0].bottles[0];

  it.each([
    ['1 ounce Smith & Cross rum', bottle('Smith & Cross', 'Rum', '57%')],
    ['1 ounce Plantation OFTD rum', bottle('Plantation O.F.T.D.', 'Rum', '69%')],
    ['1 ounce navy strength rum', bottle('Pusser\'s Gunpowder Proof', 'Rum', '57%')],
    ['2 oz white rum', bottle('Havana Club 3 Años', 'Rum')],
    ['2 oz white rum', bottle('El Dorado 3 Year', 'Rum')],
    ['2 oz Havana Club 3 rum', bottle('Havana Club Añejo 3 Años', 'Rum')],
    ['2 oz white rum', bottle('Bacardi', 'Rum')],
    ['2 oz white rum', bottle('House', 'Rum')],
    ['2 oz white rum', bottle('Cruzan White', 'Rum', '80')],
    ['2 oz white rum', bottle('Cruzan White', 'Rum', '80 proof')],
    ['1 oz 151-proof rum', bottle('Cruzan 151', 'Rum', '151')],
    ['2 oz rhum agricole', { ...bottle('Rhum J.M', 'Rhum Agricole', '40%', 'Martinique'), detailedClassification: 'Sugar Cane Rum' }],
  ])('%s: have it', (ingredient, owned) => expect(best(ingredient, owned)?.name).toBe(owned.name));

  it('still pours another Jamaican rum where Smith & Cross is asked for and missing', () => {
    expect(best('1 ounce Smith & Cross rum', BAR.black, BAR.white)?.name).toBe(BAR.black.name);
  });

  it('pours a white rum, not an aged Demerara, for El Dorado 3', () => {
    expect(best('½ ounce El Dorado 3-year rum', BAR.demerara, BAR.white)?.name).toBe(BAR.white.name);
  });

  it('puts a rum with a known color before one without', () => {
    expect(best('2 oz white rum', bottle('House', 'Rum'), BAR.white)?.name).toBe(BAR.white.name);
    expect(best('2 oz white rum', bottle('Bacardi Gold', 'Rum'))).toBeUndefined();
    expect(best('2 oz dark rum', bottle('House', 'Rum'))).toBeUndefined();
  });

  it('does not take an ordinary rum with its proof in the strength field for a 151', () => {
    expect(best('1 oz 151-proof rum', bottle('Cruzan White', 'Rum', '80'))).toBeUndefined();
  });
});

describe('matching other bottles', () => {
  it('does not pour a flavored vodka where a recipe wants vodka', () => {
    const berry = bottle('Belvedere Wild Berry', 'Vodka');
    expect(shoppingListService.findMissingIngredients(['2 oz vodka'], [berry])).toEqual(['vodka']);
    expect(shoppingListService.findMissingIngredients(['2 oz vodka'], [berry, bottle('Kirkland', 'Vodka')])).toEqual([]);
  });

  it('does not pour a flavored rum where a recipe wants the fruit', () => {
    const strawberryRum = bottle('Cruzan Strawberry Rum', 'Flavored Rum');
    expect(shoppingListService.matchBottles(['1 strawberry'], [strawberryRum])[0].bottles).toEqual([]);
    expect(shoppingListService.matchBottles(['3 strawberries'], [strawberryRum])[0].bottles).toEqual([]);
    expect(shoppingListService.matchBottles(['1 oz strawberry rum'], [strawberryRum])[0].bottles).toHaveLength(1);
  });

  it('tells basics, bottles and missing things apart', () => {
    const matches = shoppingListService.matchBottles(['1 oz simple syrup', '2 oz gin', '1 oz Campari'], [bottle('Beefeater', 'Gin')]);
    expect(matches.map(({ status }) => status)).toEqual(['basic', 'have', 'missing']);
  });
});
