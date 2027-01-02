import { expandEachPattern, splitAmount } from '@alchemix/recipe-molecule';
import type { DesignedDrink, HomemadeIngredient, Recipe } from '@/types';
import { joinInstructions, splitInstructions } from '@/lib/homemade';
import { elementForItem, itemMatchesElement, PERIODIC_SECTIONS, type PeriodicElement } from '@/lib/periodicTable';
import { parseIngredients } from '@/lib/utils';

/**
 * Drink Draft
 *
 * The lines of a drink being made in the builder, and how they become a recipe's text.
 */

export interface DraftBottle {
  name: string;
  /** Missing when the strength isn't known, which counts as the usual one for its kind */
  abv?: number;
}

export interface DraftLine {
  id: number;
  name: string;
  /** Null for a garnish or anything else without an amount */
  amount: number | null;
  /** '' when counted, as in "1 egg white" */
  unit: string;
  /** One of the user's bottles, or one the bartender suggests buying */
  bottle?: DraftBottle;
  /** Amounts that would still work, from the bartender */
  range?: { from: number; to: number };
}

export interface DrinkDraft {
  name: string;
  glass: string;
  /** What to make before the drink itself */
  homemade: HomemadeIngredient[];
  instructions: string;
  lines: DraftLine[];
  /** What the user wrote after tasting the version this one starts from */
  tastingNote?: string;
}

export const EMPTY_DRAFT: DrinkDraft = { name: '', glass: '', homemade: [], instructions: '', lines: [] };
export const UNITS = ['oz', 'dash', 'tsp', ''];

const STEPS: Record<string, number> = { oz: 0.25, dash: 1, tsp: 0.5 };
const FRACTIONS: [number, string][] = [[1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']];
const PLURALS: Record<string, string> = { dash: 'dashes', drop: 'drops', cup: 'cups', bottle: 'bottles', slice: 'slices', piece: 'pieces', cube: 'cubes' };

type Serving = Pick<DraftLine, 'name' | 'amount' | 'unit'>;

/** What a recipe calls an element, and a usual amount, where the section's rule doesn't fit */
const SERVINGS: Record<string, Serving> = {
  Pi: { name: 'Pineapple juice', amount: 1, unit: 'oz' },
  Or: { name: 'Orange juice', amount: 1, unit: 'oz' },
  Tj: { name: 'Tomato juice', amount: 4, unit: 'oz' },
  Hn: { name: 'Honey syrup', amount: 0.5, unit: 'oz' },
  Dm: { name: 'Demerara syrup', amount: 0.5, unit: 'oz' },
  Ma: { name: 'Maple syrup', amount: 0.5, unit: 'oz' },
  An: { name: 'Angostura bitters', amount: 2, unit: 'dash' },
  Py: { name: "Peychaud's bitters", amount: 2, unit: 'dash' },
  Ab: { name: 'Absinthe', amount: 1, unit: 'dash' },
  Ad: { name: 'Allspice Dram', amount: 0.25, unit: 'oz' },
  Ew: { name: 'Egg white', amount: 1, unit: '' },
  Ey: { name: 'Egg yolk', amount: 1, unit: '' },
  Cr: { name: 'Cream', amount: 0.75, unit: 'oz' },
  Nc: { name: 'Cream of coconut', amount: 1, unit: 'oz' },
  Es: { name: 'Espresso', amount: 1, unit: 'oz' },
  Mt: { name: 'Mint sprig', amount: null, unit: '' },
  Su: { name: 'Sugar', amount: 1, unit: 'tsp' },
};

/** The line that tapping an element adds */
export function servingOf(element: PeriodicElement, hasSpirit: boolean): Serving {
  const own = SERVINGS[element.symbol];
  if (own) return own;
  const { name } = element;
  const section = PERIODIC_SECTIONS.find(({ elements }) => elements.includes(element))?.title;
  switch (section) {
    case 'BASE SPIRITS':
      return { name, amount: hasSpirit ? 0.5 : 2, unit: 'oz' };
    case 'CITRUS & ACIDS':
      return { name: `${name} juice`, amount: 0.75, unit: 'oz' };
    case 'LIQUEURS':
      return { name, amount: 0.5, unit: 'oz' };
    case 'SWEETENERS': // As much as the citrus, like the typical sour
      return { name, amount: 0.75, unit: 'oz' };
    case 'BITTERS & BOTANICALS':
      return /bitters/i.test(name) ? { name, amount: 2, unit: 'dash' } : { name, amount: 0.75, unit: 'oz' };
    case 'MIXERS & OTHER':
      return { name, amount: 2, unit: 'oz' };
    default:
      return { name, amount: null, unit: '' };
  }
}

interface BarItem {
  name: string;
  type?: string;
  abv?: string | number | null;
  stock_number?: number;
}

/** The user's bottles in stock that a line could be poured from */
export function bottlesFor(name: string, items: BarItem[]): { name: string; abv: number }[] {
  const element = elementForItem({ name });
  if (!element) return [];
  return items
    .filter((item) => (item.stock_number ?? 0) > 0 && itemMatchesElement(item, element))
    .map((item) => ({ name: item.name, abv: parseFloat(String(item.abv ?? '')) }))
    .filter(({ abv }) => abv > 0);
}

/** One step up or down, to the nearest whole step: ⅓ oz goes to ¼ or ½ */
export function stepAmount({ amount, unit }: Pick<DraftLine, 'amount' | 'unit'>, direction: 1 | -1): number {
  const step = STEPS[unit] ?? 1;
  const steps = (amount ?? 0) / step;
  const next = direction > 0 ? Math.floor(steps + 1.001) : Math.ceil(steps - 1.001);
  return Math.max(next, 1) * step;
}

/** 1.75 as "1¾" */
export function formatAmount(amount: number): string {
  const whole = Math.floor(amount + 0.01);
  const rest = amount - whole;
  if (rest < 0.01) return String(whole);
  const fraction = FRACTIONS.find(([value]) => Math.abs(value - rest) < 0.01)?.[1];
  return fraction ? `${whole || ''}${fraction}` : String(Number(amount.toFixed(2)));
}

/** A line as it's written in a recipe: "2 oz Rum (Hamilton 86)" */
export function lineToText({ name, amount, unit, bottle }: Omit<DraftLine, 'id'>): string {
  const plural = amount !== null && amount > 1 ? PLURALS[unit] ?? unit : unit;
  return [amount === null ? '' : formatAmount(amount), amount === null ? '' : plural, name.trim(), bottle ? `(${bottle.name})` : '']
    .filter(Boolean)
    .join(' ');
}

/** A recipe's line, ready to change in the builder */
export function textToLines(text: string): Omit<DraftLine, 'id'>[] {
  return expandEachPattern(text).map((line) => {
    const { amount, unit, rest } = splitAmount(line);
    return { name: rest || line, amount: rest ? amount : null, unit: rest ? unit ?? '' : '' };
  });
}

/** A copy of a recipe, ready to change. Bottles the user owns bring their strength along. In a drink
 *  from the builder, brackets after a measured ingredient are always a bottle, owned or not. */
export function draftFromRecipe(recipe: Recipe, name: string, items: BarItem[], isOwn = false): DrinkDraft {
  const { homemade, method } = splitInstructions(recipe.instructions);
  const lines = parseIngredients(recipe.ingredients).flatMap(textToLines).map((line) => {
    const [, plainName, bottleName] = /^(.+) \(([^()]+)\)$/.exec(line.name) ?? [];
    const item = bottleName && items.find((other) => isNamed(other, bottleName));
    if (!item) return bottleName && isOwn && line.unit ? { ...line, name: plainName, bottle: { name: bottleName } } : line;
    return { ...line, name: plainName, bottle: { name: item.name, abv: parseFloat(String(item.abv ?? '')) || undefined } };
  });
  return { name, glass: recipe.glass ?? '', homemade, instructions: method, lines: numbered(lines) };
}

/** Gives new lines numbers that the draft doesn't use yet */
export function numbered(lines: Omit<DraftLine, 'id'>[], existing: DraftLine[] = []): DraftLine[] {
  const first = Math.max(0, ...existing.map(({ id }) => id)) + 1;
  return lines.map((line, index) => ({ ...line, id: first + index }));
}

/** The bartender's ingredients as lines. The user's own bottles keep the name and strength from
 *  their bar, and lines it left alone keep the range they had. */
export function designedLines(ingredients: DesignedDrink['ingredients'], items: BarItem[], before: DraftLine[] = []): DraftLine[] {
  return numbered(
    ingredients.map(({ name, amount, unit, bottle, abv: statedAbv, range: newRange }) => {
      const item = items.find((other) => isNamed(other, bottle));
      const abv = parseFloat(String(item?.abv ?? '')) || statedAbv || undefined;
      const unchanged = before.find((line) => line.name === name && line.amount === amount && line.unit === unit);
      const range = newRange ?? unchanged?.range;
      return {
        name,
        amount,
        unit: amount === null ? '' : unit,
        ...(bottle.trim() && { bottle: { name: item?.name ?? bottle.trim(), abv } }),
        ...(range && { range }),
      };
    })
  );
}

const wordsOf = (name: string): string[] => name.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];

/** The same bottle, even if one name says more: "Maker's Mark Bourbon" and "Maker's Mark" */
function isNamed(item: BarItem, name: string): boolean {
  const [short, long] = [wordsOf(item.name), wordsOf(name)].sort((a, b) => a.length - b.length);
  return short.length > 0 && short.every((word) => long.includes(word)) && (short.length > 1 || short[0] === long[0]);
}

/** Whether a bottle is in the bar, and not empty */
export function isInStock(name: string, items: BarItem[]): boolean {
  return items.some((item) => (item.stock_number ?? 0) > 0 && isNamed(item, name));
}

/** Whether two drafts would be saved as the same recipe */
export function isSameDrink(a: DrinkDraft, b: DrinkDraft): boolean {
  const key = ({ name, glass, homemade, instructions, lines }: DrinkDraft) =>
    JSON.stringify([name, glass, joinInstructions(homemade, instructions), lines.map(lineToText)]);
  return key(a) === key(b);
}
