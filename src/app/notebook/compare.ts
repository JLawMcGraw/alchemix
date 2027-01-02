import { classifyIngredient, parseIngredient } from '@alchemix/recipe-molecule';
import { parseIngredients } from '@/lib/utils';
import { baseName } from '@/lib/drinkVersions';
import type { Recipe } from '@/types';

/** The same for "Ti' Punch" and "Ti Punch" */
export function drinkKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/** The same for every version of a drink: "Night Shift" and "Night Shift v2" */
export function versionKey(name: string): string {
  return drinkKey(baseName(name));
}

/** Drinks the user has more than one recipe for, by name */
export function findVersions(recipes: Recipe[]): { name: string; recipes: Recipe[] }[] {
  const groups = new Map<string, Recipe[]>();
  for (const recipe of recipes) {
    const key = versionKey(recipe.name);
    if (key) groups.set(key, [...(groups.get(key) ?? []), recipe]);
  }
  return [...groups.values()]
    .filter((versions) => versions.length > 1)
    .map((versions) => ({ name: baseName(versions[0].name), recipes: versions }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface ComparedLine {
  a: string | null;
  b: string | null;
  isSame: boolean;
}

const FRACTIONS: Record<string, string> = { '½': ' 1/2', '¼': ' 1/4', '¾': ' 3/4', '⅓': ' 1/3', '⅔': ' 2/3', '⅛': ' 1/8' };

/** The same for "¾ oz Fresh lime juice" and "3/4 ounce lime juice" */
const plain = (line: string) =>
  line
    .toLowerCase()
    .replace(/[½¼¾⅓⅔⅛]/g, (symbol) => FRACTIONS[symbol])
    .replace(/\([^)]*\)/g, '')
    .replace(/\bounces?\b/g, 'oz')
    .replace(/\b(fresh|freshly|squeezed)\b/g, '')
    .replace(/[^\p{L}\p{N}/.]+/gu, ' ')
    .trim();
const words = (line: string) => new Set(plain(line).match(/\p{L}{4,}/gu)?.filter((word) => !/^(ounces?|fresh|dash(es)?|teaspoons?)$/.test(word)) ?? []);

/** Lines up two recipes, so that each row shows the two answers to the same question */
export function compareIngredients(a: Recipe, b: Recipe): ComparedLine[] {
  const read = (recipe: Recipe) =>
    parseIngredients(recipe.ingredients).map((text) => ({
      text,
      type: classifyIngredient(parseIngredient(text)).type,
      words: words(text),
    }));
  const left = read(a);
  const right = read(b);
  const partner = new Map<number, number>();
  const taken = new Set<number>();

  const pair = (isMatch: (x: (typeof left)[number], y: (typeof right)[number]) => boolean) => {
    left.forEach((x, i) => {
      if (partner.has(i)) return;
      const j = right.findIndex((y, index) => !taken.has(index) && isMatch(x, y));
      if (j < 0) return;
      partner.set(i, j);
      taken.add(j);
    });
  };
  // The closest pairs first, so that lime meets lime before it meets lemon
  pair((x, y) => plain(x.text) === plain(y.text));
  pair((x, y) => x.words.size > 0 && x.words.size === y.words.size && [...x.words].every((word) => y.words.has(word)));
  pair((x, y) => x.type === y.type && [...x.words].some((word) => y.words.has(word)));
  pair((x, y) => x.type === y.type);

  return [
    ...left.map(({ text }, i) => {
      const other = partner.has(i) ? right[partner.get(i)!].text : null;
      return { a: text, b: other, isSame: other !== null && plain(text) === plain(other) };
    }),
    ...right.filter((_, j) => !taken.has(j)).map(({ text }) => ({ a: null, b: text, isSame: false })),
  ];
}
