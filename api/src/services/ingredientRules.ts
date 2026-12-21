/**
 * Bar-knowledge rules used by ShoppingListService when matching a recipe
 * ingredient to a bottle. All inputs are lowercase with accents removed.
 */

const CITRUS = 'lime|lemon|orange|grapefruit';

/** Words that describe a form of the fruit rather than a different product. */
const CITRUS_FORMS =
  /\b(juice|of|a|fresh|whole|half|peel|twist|wheel|wedge|slice|zest|disc|round|coin|strip|\d+)s?\b/g;

/** Products named after a citrus fruit that cannot stand in for it. */
const CITRUS_PRODUCTS =
  /\b(rum|gin|vodka|whiske?y|bourbon|tequila|brandy|liqueur|curacao|triple sec|bitters|amaro|vermouth|wine|beer|cordial|syrup|soda|tonic|seltzer|schnapps|flower|blossom|leaf|leaves|marmalade|lemon hart)\b/;

const PRODUCE_PLURALS: [RegExp, string][] = [
  [/\b(lime|lemon|orange|grapefruit|olive|cucumber|pineapple|apple|jalapeno)s\b/g, '$1'],
  [/\b(cherr|\w*berr)ies\b/g, '$1y'],
  [/\bpeaches\b/g, 'peach'],
];

/** Liqueurs that carry a base spirit's name but do not work in its place. */
const LOOKALIKES: { pattern: RegExp; base: RegExp }[] = [
  { pattern: /\bsloe gin\b/, base: /\bgin\b/g },
  { pattern: /\b(apricot|cherry|peach|blackberry|ginger|coffee) brandy\b/, base: /\bbrandy\b/g },
  { pattern: /\bwhiske?y (liqueur|cream)\b/, base: /\bwhiske?y\b/g },
  { pattern: /\brum (liqueur|cream)\b/, base: /\brum\b/g },
];

/**
 * Styles people enter as a bottle's type without naming the spirit itself.
 * `unless` covers other products that share the style word.
 */
const IMPLIED_SPIRITS: { style: RegExp; unless?: RegExp; spirit: string }[] = [
  { style: /\b(bourbon|rye|scotch|whiske?y)\b/, unless: /\b(rye bread|beer)\b/, spirit: 'whiskey whisky' },
  { style: /\b(london dry|old tom)\b/, spirit: 'gin' },
  {
    style: /\b(blanco|reposado|anejo)\b/,
    unless: /\b(mezcal|rum|ron|vermouth|vermut|sotol|raicilla|wine|brandy)\b/,
    spirit: 'tequila',
  },
];

export function singularizeProduce(text: string): string {
  return PRODUCE_PLURALS.reduce((result, [pattern, singular]) => result.replace(pattern, singular), text);
}

/** The citrus fruit an ingredient is made from ("lime wheel" -> "lime"), or null. */
export function getCitrusFruit(ingredient: string): string | null {
  const fruit = ingredient.replace(CITRUS_FORMS, ' ').replace(/\s+/g, ' ').trim();
  return new RegExp(`^(${CITRUS})$`).test(fruit) ? fruit : null;
}

/** Whole fruit and its juice cover each other; bitters, liqueurs and cordials do not. */
export function bottleProvidesCitrus(fields: string[], fruit: string): boolean {
  const text = fields.join(' ');
  if (CITRUS_PRODUCTS.test(text)) return false;
  return new RegExp(`\\b${fruit}\\b`).test(text) || (fruit === 'orange' && /\boj\b/.test(text));
}

/** "basil leaves" and "rosemary sprig" are covered by the herb itself. */
export function stripHerbForm(ingredient: string): string {
  return ingredient.replace(/\b(leaf|leaves|sprigs?)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Bottle fields as they should be compared against one specific ingredient. */
export function resolveBottleFields(fields: string[], ingredient: string): string[] {
  let resolved = fields;
  const text = fields.join(' ');

  for (const { pattern, base } of LOOKALIKES) {
    if (pattern.test(text) && !pattern.test(ingredient)) {
      resolved = resolved.map((field) => field.replace(base, ' ').replace(/\s+/g, ' ').trim());
    }
  }

  const remaining = resolved.join(' ');
  const implied = IMPLIED_SPIRITS
    .filter(({ style, unless }) => style.test(remaining) && !unless?.test(remaining))
    .map(({ spirit }) => spirit);

  return [...resolved, ...implied];
}
