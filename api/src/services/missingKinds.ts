/**
 * What it takes to get a missing ingredient
 *
 * A missing orange and a missing bottle of Chartreuse are different problems: one
 * is on the way home, the other is a purchase. Syrups can be made in the kitchen,
 * sometimes from a recipe the user already has.
 */

import type { MissingItem, Readiness } from '@alchemix/types';
import { getRecipeStyle } from './bartender/recipeStyle';

/** Sold as a bottle, even when the name has a fruit in it ("orange liqueur") */
const BOTTLED =
  /\b(rum|rhum|gin|vodka|tequila|mezcal|whiske?y|bourbon|rye|scotch|brandy|cognac|armagnac|calvados|pisco|cachaca|aquavit|absinthe|liqueur|vermouth|sherry|port|madeira|wine|champagne|prosecco|amaro|bitters|tincture|schnapps|curacao|triple sec|sec|kirsch|eau[- ]de[- ]vie|creme de|cordial|shrubb|dram|falernum|cider|sake|aperitif|infused|chartreuse|heering|irish cream)\b/;

const GROCERY =
  /\b(juices?|nectar|puree|lemons?|limes?|oranges?|grapefruits?|pineapples?|tangerines?|clementines?|kumquats?|\w*berr(y|ies)|apples?|pears?|peach(es)?|apricots?|plums?|figs?|kiwis?|mangos?|bananas?|cherr(y|ies)|grapes?|melon|watermelon|cantaloupe|pomegranate|passion ?fruit|papaya|guava|lychees?|cucumbers?|celery|tomato(es)?|carrots?|bell pepper|jalapenos?|chil[ei]s?|basil|sage|thyme|rosemary|mint|cilantro|parsley|tarragon|dill|lavender|ginger|lemongrass|eggs?|yolks?|milk|cream|butter|yogurt|half[- ]and[- ]half|coconut|coconut (water|milk|cream)|honey|maple|molasses|agave|jam|preserves|marmalade|sugar|salt|pepper|vanilla|almond|cinnamon|nutmeg|cloves?|allspice berries|cardamom|star anise|coriander|cumin|tea|coffee|espresso|cocoa|chocolate|cola|coke|sprite|7-?up|soda|tonic|seltzer|ginger (beer|ale)|root beer|water|olives?|onions?|vinegar|tabasco|hot sauce|worcestershire|ice cream|sorbet|beer|ale|lager|stout|extract|rose water|orange flower water)\b/;

const HOMEMADE = /\b(syrup|orgeat|grenadine|gomme|batter|honey mix|spice mix|donn'?s mix|oleo[- ]saccharum|gastrique|shrub)\b/;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .trim();
}

/** The same for "SC Cinnamon Syrup", "House Cinnamon Syrup" and "cinnamon syrup" */
function houseKey(name: string): string {
  return normalize(name)
    .replace(/^(sc|house|homemade|smuggler's cove|donn's|simple)\s+/, '')
    .replace(/\s*#\s*\d+$/, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The user's recipes for syrups, infusions and other things that go into drinks, by name */
export function findHouseRecipes(recipes: { id: number; name: string; ingredients: string[] }[]): Map<string, number> {
  const byName = new Map<string, number>();
  for (const { id, name, ingredients } of recipes) {
    const key = houseKey(name);
    if (key && !byName.has(key) && getRecipeStyle(name, ingredients) === 'not-a-drink') byName.set(key, id);
  }
  return byName;
}

/**
 * Sorts a missing ingredient by how to get it. For "a or b", the easiest one counts.
 *
 * @example
 * describeMissing('orange juice', new Map()) // { name: 'orange juice', kind: 'grocery' }
 */
export function describeMissing(name: string, houseRecipes: Map<string, number>): MissingItem {
  const options = normalize(name).split(' or ');
  const recipeId = options.map((option) => houseRecipes.get(houseKey(option))).find((id) => id !== undefined);
  if (options.some((option) => GROCERY.test(option) && !BOTTLED.test(option) && !HOMEMADE.test(option))) {
    return { name, kind: 'grocery' };
  }
  if (recipeId !== undefined) return { name, kind: 'homemade', recipeId };
  if (options.some((option) => HOMEMADE.test(option) && !BOTTLED.test(option))) return { name, kind: 'homemade' };
  return { name, kind: 'bottle' };
}

/** How close a drink is, going by the hardest thing still missing */
export function getReadiness(missing: MissingItem[]): Readiness {
  const bottles = missing.filter(({ kind }) => kind === 'bottle').length;
  if (bottles > 1) return 'far';
  if (bottles === 1) return 'one-bottle';
  if (missing.some(({ kind }) => kind === 'homemade')) return 'homemade';
  return missing.length > 0 ? 'store' : 'ready';
}
