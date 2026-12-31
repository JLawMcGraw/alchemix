/**
 * What kind of drink a recipe makes, worked out from its amounts
 *
 * The bartender sees recipes without amounts, so it can't tell a stirred drink
 * from a sour with a lot of rum in it, or one drink from a bowl of punch. These
 * labels tell it.
 */

export type RecipeStyle =
  /** Mostly spirit: no juice, soda, cream or egg, and little sugar */
  | 'spirit-forward'
  /** Makes enough for a group */
  | 'batch'
  /** A syrup, an infusion, an ice shape or a recipe with no usable ingredients */
  | 'not-a-drink';

const FRACTIONS: Record<string, number> = {
  '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8,
};

const OUNCES_PER_UNIT: [unit: RegExp, ounces: number][] = [
  [/^(?:fl\.? ?)?(?:ounces?|oz)\b/, 1],
  [/^ml\b/, 1 / 30],
  [/^cl\b/, 1 / 3],
  [/^(?:tablespoons?|tbsps?)\b/, 1 / 2],
  [/^(?:teaspoons?|tsps?|barspoons?)\b/, 1 / 6],
  [/^(?:dash(?:es)?|drops?)\b/, 1 / 32],
  [/^cups?\b/, 8],
  [/^parts?\b/, 1],
  [/^(?:\d+ ?ml )?(?:bottles?|fifths?)\b/, 25],
  [/^(?:liters?|litres?|quarts?)\b/, 33],
  [/^pints?\b/, 16],
];

const NUMBER = /^(\d+)\s*[/⁄]\s*(\d+)|^(\d+(?:\.\d+)?)?\s*([½¼¾⅓⅔⅛⅜⅝⅞])|^(\d+)[ -](\d+)\s*[/⁄]\s*(\d+)|^(\d*\.?\d+)/;

/** Ounces of liquid in an ingredient line, or null when it isn't measured that way ("1 egg") */
export function ingredientOunces(ingredient: string): number | null {
  const text = ingredient.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/^[\s*]*(?:about |scant |heaping )?/, '');
  // "1 1/2" has to be tried before "1"
  const mixed = /^(\d+)[ -](\d+)\s*[/⁄]\s*(\d+)/.exec(text);
  const match = mixed ?? NUMBER.exec(text);
  if (!match) return null;

  let amount: number;
  if (mixed) amount = Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  else if (match[1]) amount = Number(match[1]) / Number(match[2]);
  else if (match[4]) amount = Number(match[3] ?? 0) + FRACTIONS[match[4]];
  else amount = Number(match[0]);

  // Skip the end of a range: "2 to 4 dashes"
  const rest = text.slice(match[0].length).replace(/^\s*(?:-|–|to|or)\s*[\d½¼¾⅓⅔⅛⅜⅝⅞/⁄. ]+/, '').trim();
  const unit = OUNCES_PER_UNIT.find(([pattern]) => pattern.test(rest));
  return unit && Number.isFinite(amount) ? amount * unit[1] : null;
}

const NOT_A_DRINK_NAME = /\b(?:syrup|batter|orgeat|seasoning|tincture|infusion|liqueur|falernum(?: #\d+)?|ice (?:shell|cone))$/i;
const GARNISH =
  /\b(?:garnish|twists?|peels?|wedges?|wheels?|disc|coin|zest|slices?|chunk|sprigs?|bouquet|leaves|leaf|brandied cherr(?:y|ies)|nutmeg|pinch|ice)\b/;
const BITTERS = /\bbitters\b/;
/** Things that make a drink longer, softer or sour */
const LENGTHENER =
  /\b(?:juice|egg|eggs|yolk|milk|half[- ]and[- ]half|soda|seltzer|tonic|water|beer|ale|lager|stout|cola|coke|coffee|espresso|tea|cider|champagne|prosecco|cava|sparkling|puree|purée|cordial|shrub|gastrique|sorbet|ice cream|butter|batter|coconut cream|cream of coconut|heavy cream|whipped cream|light cream|yogurt)\b|\bcream$/;
const COFFEE_LIQUEUR = /\b(?:liqueur|kahl[uú]a|rum|vodka|bourbon|whiske?y|gin|tequila|brandy|cognac)\b/;
const WHOLE_FRUIT = /\b(?:lemons?|limes?|oranges?|grapefruits?|pineapple|berries|cucumber|strawberr(?:y|ies)|raspberr(?:y|ies))\b/;
const SWEETENER = /\b(?:syrup|sugar|honey|nectar|orgeat|grenadine|gomme|maple|molasses|jam|marmalade|preserves)\b/;
/** Too light to make a drink spirit-forward on their own */
const WINE = /\b(?:vermouth|sherry|port|madeira|wine|lillet|cocchi|dubonnet|bonal|punt e mes|carpano|dolin|quinquina|sake)\b/;
const SPICE = /\b(?:cinnamon|cloves?|allspice berries|vanilla bean|star anise|cardamom|ginger|peppercorns|salt|secret ingredients?)\b/;

const SINGLE_DRINK_MAX_OUNCES = 8;

/** The label for a recipe, or null when none applies (most sours, highballs and tiki drinks) */
export function getRecipeStyle(name: string, ingredients: string[]): RecipeStyle | null {
  if (NOT_A_DRINK_NAME.test(name.trim())) return 'not-a-drink';

  let alcohol = 0;
  let strong = 0;
  let sugar = 0;
  let isLengthened = false;
  let hasUnmeasured = false;
  let hasDrinkable = false;

  for (const ingredient of ingredients) {
    const text = ingredient
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/^.*\binfused\b/, '') // "coffee-infused vermouth" is vermouth
      .replace(/\s+/g, ' ')
      .trim();
    if (!text || BITTERS.test(text)) continue;
    const ounces = ingredientOunces(ingredient);
    const isJustWater = /\bwater\b/.test(text) && !/\b(?:soda|tonic|sparkling|coconut)\b/.test(text);

    if (LENGTHENER.test(text) && !COFFEE_LIQUEUR.test(text)) {
      if (!isJustWater) hasDrinkable = true;
      // A teaspoon of juice or water doesn't change what the drink is
      if (ounces === null || ounces >= 0.25) isLengthened = true;
    } else if (SWEETENER.test(text) && !COFFEE_LIQUEUR.test(text)) {
      sugar += ounces ?? 0;
    } else if (ounces === null) {
      if (GARNISH.test(text) || SPICE.test(text)) continue;
      if (WHOLE_FRUIT.test(text)) isLengthened = true;
      else hasUnmeasured = true; // An absinthe rinse, or "Rum" with no amount
    } else if (!GARNISH.test(text) && !SPICE.test(text)) {
      hasDrinkable = true;
      alcohol += ounces;
      if (!WINE.test(text)) strong += ounces;
    }
  }

  if (!hasDrinkable && !hasUnmeasured) return 'not-a-drink';
  if (alcohol > SINGLE_DRINK_MAX_OUNCES) return 'batch';
  if (!isLengthened && strong >= 1.25 && sugar <= alcohol / 4) return 'spirit-forward';
  return null;
}
