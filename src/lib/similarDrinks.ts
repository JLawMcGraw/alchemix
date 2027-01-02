import { classifyIngredient, getDrinkProfile, getIngredientProfile, parseIngredient, type Balance, type DrinkProfile } from '@alchemix/recipe-molecule';
import { elementForItem } from '@/lib/periodicTable';

/**
 * Similar Drinks
 *
 * Shows where a drink sits among the closest recipes in the collection. It says how the
 * drink compares, not what to change: good recipes vary so much that advice was often
 * wrong. See "Comparing Drinks, Not Advising" in Documentation/DEV_NOTES.md.
 */

export type DrinkStyle = 'sour' | 'long sour' | 'spirit-forward' | 'long' | 'fruity' | 'creamy';

/** A recipe with everything worked out that a comparison needs */
export interface ComparableDrink {
  name: string;
  style: DrinkStyle;
  /** Symbol of the main spirit's element */
  base: string | null;
  /** Symbols of the ingredients' elements, without garnishes and mixers */
  elements: Set<string>;
  profile: DrinkProfile;
}

export interface Position {
  /** How many of the similar drinks have less of it */
  moreThan: number;
  /** How many have more of it */
  lessThan: number;
  of: number;
}

export interface DrinkComparison {
  style: DrinkStyle;
  /** The closest recipes, best first */
  similar: ComparableDrink[];
  /** The middle half of the similar drinks, for a drink of this size (oz) */
  ranges: Record<keyof Balance, { low: number; high: number }>;
  /** Alcohol before ice */
  strength: Position;
  /** Acid for its sugar. Null for a drink without citrus. */
  sourness: Position | null;
  /** Sugar for its size */
  sweetness: Position;
}

const SIMILAR_COUNT = 20;
/** With fewer than this, a comparison says little */
const MIN_SIMILAR = 8;
/** Below this it's a syrup or a drink without alcohol (%) */
const MIN_ABV = 4;
/** What the same main spirit adds to how alike two drinks are, from 0 to 1 */
const SAME_BASE = 0.15;

/** The same for "Fog Cutter" and "Fog Cutter New", so one drink can't fill the list */
function drinkKey(name: string): string {
  return name.toLowerCase().replace(/\bnew\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * Work out the style and the numbers of a drink. The style comes from what's in it, not the amounts.
 * `abvs` are the strengths of the bottles used, where they're known.
 */
export function toComparable(name: string, ingredients: string[], abvs?: (number | undefined)[]): ComparableDrink {
  const lines = ingredients.map((line) => classifyIngredient(parseIngredient(line)));

  const isCitrus = lines.some((line) => {
    const { acid, sugar } = getIngredientProfile(line);
    return acid >= 4 && sugar < 10;
  });
  const isLong = lines.some(({ type, name: ingredient, raw }) =>
    type === 'dilution' ? !/\bice\b|^water/.test(ingredient) : /champagne|sparkling|prosecco/i.test(raw)
  );

  let style: DrinkStyle = 'spirit-forward';
  if (lines.some(({ type }) => type === 'dairy')) style = 'creamy';
  else if (isCitrus) style = isLong ? 'long sour' : 'sour';
  else if (isLong) style = 'long';
  else if (lines.some((line) => line.type === 'acid' && getIngredientProfile(line).acid > 0)) style = 'fruity';

  const symbolOf = (ingredient: string) => elementForItem({ name: ingredient })?.symbol;
  const spirits = lines.filter(({ type }) => type === 'spirit').sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));

  return {
    name,
    style,
    base: (spirits[0] && symbolOf(spirits[0].name)) ?? null,
    elements: new Set(
      lines.filter(({ type }) => !['garnish', 'dilution', 'other'].includes(type)).map((line) => symbolOf(line.name) ?? line.type)
    ),
    profile: getDrinkProfile(ingredients, abvs),
  };
}

/**
 * Say where a drink sits, such as "More sour than 18 of 20".
 *
 * @param words - For more, less and about the same, as in ['More sour', 'Less sour', 'As sour']
 */
export function describePosition({ moreThan, lessThan, of }: Position, [more, less, same]: [string, string, string]): string {
  if (moreThan >= of * 0.75) return `${more} than ${moreThan} of ${of}`;
  if (lessThan >= of * 0.75) return `${less} than ${lessThan} of ${of}`;
  return `${same} as most`;
}

/** Share of the ingredients that two drinks have in common, and a little for the same spirit */
function likeness(a: ComparableDrink, b: ComparableDrink): number {
  const shared = [...a.elements].filter((symbol) => b.elements.has(symbol)).length;
  const all = a.elements.size + b.elements.size - shared;
  return (all > 0 ? shared / all : 0) + (a.base !== null && a.base === b.base ? SAME_BASE : 0);
}

function quantile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * share;
  const below = Math.floor(index);
  const above = Math.min(below + 1, sorted.length - 1);
  return sorted[below] + (sorted[above] - sorted[below]) * (index - below);
}

/**
 * Compare a drink with the recipes most like it: the same style, then the most
 * ingredients in common.
 *
 * @param collection - The recipes, from `toComparable`. Leave out the drink itself.
 * @returns Null when too few recipes are like it
 *
 * @example
 * const collection = recipes.map((recipe) => toComparable(recipe.name, parseIngredients(recipe.ingredients)));
 * compareDrink(toComparable('Draft', ['2 oz rum', '2 oz lime juice', '¾ oz simple syrup']), collection)?.sourness
 * // { moreThan: 20, lessThan: 0, of: 20 }
 */
export function compareDrink(drink: ComparableDrink, collection: ComparableDrink[]): DrinkComparison | null {
  const seen = new Set<string>();
  const similar = collection
    .filter(({ style, profile }) => style === drink.style && profile.abv >= MIN_ABV)
    .map((other) => ({ other, score: likeness(drink, other) }))
    .sort((a, b) => b.score - a.score)
    .map(({ other }) => other)
    .filter(({ name }) => !seen.has(drinkKey(name)) && seen.add(drinkKey(name)))
    .slice(0, SIMILAR_COUNT);
  if (similar.length < MIN_SIMILAR || drink.profile.volume === 0) return null;

  const position = (measure: (profile: DrinkProfile) => number): Position => ({
    moreThan: similar.filter(({ profile }) => measure(profile) < measure(drink.profile)).length,
    lessThan: similar.filter(({ profile }) => measure(profile) > measure(drink.profile)).length,
    of: similar.length,
  });
  const range = (part: keyof Balance) => {
    const amounts = similar.map(({ profile }) => (profile.balance[part] / profile.volume) * drink.profile.volume);
    return { low: quantile(amounts, 0.25), high: quantile(amounts, 0.75) };
  };

  return {
    style: drink.style,
    similar,
    ranges: { spirit: range('spirit'), bitter: range('bitter'), sweet: range('sweet'), acid: range('acid') },
    strength: position(({ abv }) => abv),
    sourness: drink.style === 'sour' || drink.style === 'long sour' ? position(({ acid, sugar }) => acid / (sugar + 0.1)) : null,
    sweetness: position(({ sugar, volume }) => sugar / volume),
  };
}
