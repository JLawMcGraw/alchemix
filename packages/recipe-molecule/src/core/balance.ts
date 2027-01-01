/**
 * Recipe Balance
 *
 * How strong, sweet, sour and bitter a drink is, before ice. Uses the amounts in the
 * recipe and the values in `profiles.ts`.
 */

import { classifyIngredient } from './classifier';
import { expandEachPattern, parseIngredient, toOunces } from './parser';
import { getIngredientProfile } from './profiles';
import type { ClassifiedIngredient } from './types';

/** Ounces of 80-proof spirit, Campari, simple syrup and lime juice that would do the same */
export interface Balance {
  spirit: number;
  bitter: number;
  sweet: number;
  acid: number;
}

export interface DrinkProfile {
  /** Everything but the ice (oz) */
  volume: number;
  /** Alcohol by volume before ice (%) */
  abv: number;
  /** Grams in the whole drink */
  sugar: number;
  /** Grams in the whole drink */
  acid: number;
  /** 0 none, 1 a hint, 2 clearly bitter, 3 very bitter */
  bitterness: 0 | 1 | 2 | 3;
  balance: Balance;
  /** Ingredients that only have a typical value for their type */
  estimated: string[];
}

const ML_PER_OZ = 29.57;
const SPIRIT_ABV = 40;
/** Grams in 100 ml of 1:1 syrup, and of lime juice */
const SYRUP_SUGAR = 60;
const LIME_ACID = 5.5;

/** What clings to the glass after a rinse (oz) */
const RINSE_OZ = 0.06;
const DASH_OZ = 0.03125;
/** What "to top" adds when the recipe doesn't say how much (oz) */
const TOP_OZ = 2;
/** Juice in one fruit (oz) */
const FRUIT_JUICE_OZ: [RegExp, number][] = [[/\blemons?\b/i, 1.5], [/\blimes?\b/i, 1], [/\boranges?\b/i, 2.5]];

/** Bitterness for each ounce of the drink, at the start of levels 1, 2 and 3 */
const BITTERNESS_LEVELS = [0.01, 0.12, 0.25];

/** Solid sugar is counted by weight: a cube is 4 g, and a teaspoon of loose sugar 4.2 g */
const CUBE_GRAMS = 4;
const LOOSE_SUGAR_GRAMS_PER_OZ = 25;

/** Grams of a solid sugar, or null for anything else */
function solidSugarGrams({ type, raw, name, amount, unit }: ClassifiedIngredient): number | null {
  if (type !== 'sweet' || !/\bsugar\b/i.test(name) || /syrup|rim\b|gastrique/i.test(raw)) return null;
  if (/cubes?\b/i.test(raw)) return (amount ?? 1) * CUBE_GRAMS;
  if (unit === 'gram') return amount ?? 0;
  return toOunces(amount, unit) * LOOSE_SUGAR_GRAMS_PER_OZ;
}

/** How much of an ingredient ends up in the drink (oz) */
function volumeOf({ type, raw, amount, unit }: ClassifiedIngredient): number {
  const isCocktailBitters = type === 'bitter' && /bitters/i.test(raw);

  if (amount === null) {
    if (/\brins(e|ed)\b/i.test(raw)) return RINSE_OZ;
    if (isCocktailBitters) return 2 * DASH_OZ;
    if (/\b(garnish|rim)\b/i.test(raw)) return 0;
    if (type === 'accent') return RINSE_OZ;
    if (type === 'dilution' || /\bto top\b|champagne|sparkling/i.test(raw)) return TOP_OZ;
  }

  if (unit === null) {
    if (isCocktailBitters) return (amount ?? 2) * DASH_OZ;
    const fruit = type === 'acid' && FRUIT_JUICE_OZ.find(([name]) => name.test(raw));
    if (fruit) return (amount ?? (/\bquarter orange/i.test(raw) ? 0.25 : /\bhalf\b/i.test(raw) ? 0.5 : 1)) * fruit[1];
  }

  return toOunces(amount, unit);
}

/**
 * Work out how strong, sweet, sour and bitter a drink is.
 *
 * @param ingredients - The recipe's lines
 * @param abvs - The strength of the bottle used for each line, where it's known
 *
 * @example
 * getDrinkProfile(['2 oz rum', '1 oz lime juice', '¾ oz simple syrup'])
 * // 21% alcohol, 14 g of sugar and 1.6 g of acid in 3.75 oz
 */
export function getDrinkProfile(ingredients: string[], abvs: (number | undefined)[] = []): DrinkProfile {
  let volume = 0;
  let alcohol = 0; // oz
  let sugar = 0;
  let acid = 0;
  let bitter = 0;
  const estimated: string[] = [];

  const lines = ingredients.flatMap((line, index) => expandEachPattern(line).map((text) => ({ text, abv: abvs[index] })));
  for (const { text, abv } of lines) {
    const ingredient = classifyIngredient(parseIngredient(text));
    if (ingredient.type === 'dilution' && /\bice\b/.test(ingredient.name)) continue;

    const grams = solidSugarGrams(ingredient);
    if (grams !== null) {
      sugar += grams;
      continue;
    }

    const profile = getIngredientProfile(ingredient);
    const hasPart = ['spirit', 'accent', 'acid', 'sweet', 'liqueur', 'wine', 'bitter', 'dilution', 'dairy'].includes(ingredient.type);
    if (!hasPart) continue;

    const ounces = volumeOf(ingredient);
    const per100ml = (ounces * ML_PER_OZ) / 100;
    volume += ounces;
    alcohol += (ounces * (abv ?? profile.abv)) / 100;
    sugar += per100ml * profile.sugar;
    acid += per100ml * profile.acid;
    bitter += ounces * profile.bitter;
    if (profile.isEstimate) estimated.push(ingredient.name);
  }

  const share = volume > 0 ? bitter / volume : 0;
  return {
    volume,
    abv: volume > 0 ? (alcohol / volume) * 100 : 0,
    sugar,
    acid,
    bitterness: BITTERNESS_LEVELS.filter((least) => share >= least).length as DrinkProfile['bitterness'],
    balance: {
      spirit: (alcohol * 100) / SPIRIT_ABV,
      bitter,
      sweet: (sugar * 100) / (SYRUP_SUGAR * ML_PER_OZ),
      acid: (acid * 100) / (LIME_ACID * ML_PER_OZ),
    },
    estimated,
  };
}

/**
 * A recipe's spirit, bitter, sweet and acid on one scale, for comparing them in a chart.
 *
 * @example
 * getBalance(['1 oz Campari']) // { spirit: 0.6, bitter: 1, sweet: 0.42, acid: 0 }
 */
export function getBalance(ingredients: string[]): Balance {
  return getDrinkProfile(ingredients).balance;
}
