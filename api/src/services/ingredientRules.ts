/**
 * Bar-knowledge rules used by ShoppingListService when matching a recipe
 * ingredient to a bottle. All inputs are lowercase with accents removed.
 */
import { hideFlavorBrands } from './rumRules';

const CITRUS = 'lime|lemon|orange|grapefruit';

/** Words that describe a form of the fruit rather than a different product. */
const CITRUS_FORMS =
  /\b(juice|of|a|fresh|whole|half|quarter|small|medium|large|long|rounded|chunk|spiral-cut|fine|rind|white|pink|ruby|peel|twist|wheel|wedge|slice|zest|disc|round|coin|strip|\d+)s?\b/g;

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
  { pattern: /\b(apple|pear|apricot|cherry|peach|blackberry|ginger|coffee) brandy\b/, base: /\bbrandy\b/g },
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

const FLAVORED_BOTTLE =
  /\b(vanilla|chocolate|coconut|mango|\w*berry|cherry|pineapple|banana|apple|pear|peach|apricot|citrus|citron|orange|coffee|ginger|honey|sorrel|flavou?red)\b.*\b(rum|vodka|gin|tequila|whiske?y|bourbon)\b/;
/** The fruit or spice by itself, which a bottle flavored with it can't replace. */
const BARE_FLAVOR =
  /^((fresh|ripe|whole|frozen) )*(vanilla|chocolate|coconut|mango|\w*berry|cherry|pineapple|banana|apple|pear|peach|apricot|coffee|ginger|honey|sorrel)s?$/;
const FLAVORED_BASE = /\b(rum|vodka|gin|tequila|whiske?y|bourbon)\b/g;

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
  // A recipe that names the brand still has to find it
  let resolved = hideFlavorBrands(ingredient) === ingredient ? fields.map(hideFlavorBrands) : fields;
  const text = resolved.join(' ');

  // Strawberry vodka isn't a strawberry
  if (FLAVORED_BOTTLE.test(text) && BARE_FLAVOR.test(ingredient)) return [];

  // Strawberry vodka doesn't stand in for vodka
  if (FLAVORED_BOTTLE.test(text) && !FLAVORED_BOTTLE.test(ingredient)) {
    resolved = resolved.map((field) => field.replace(FLAVORED_BASE, ' ').replace(/\s+/g, ' ').trim());
  }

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

/** Lowercase, without accents, footnote marks, notes in brackets or curly quotes. */
export function cleanIngredient(text: string): string {
  let clean = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u2044/g, '/')
    .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\*/g, '')
    .replace(/\s*\([^)]*(\)|$)\s*/g, ' ');
  // A second ingredient an import ran on: "Pernod 3 ounces crushed ice"
  clean = clean.replace(/(?<=[a-z]{3}) \d+ ounces\b.*$/, '');
  // The end of a note that an import split off: "Abricot du Roussillon)"
  clean = clean.replace(/^[^)]*\)/, '');
  // Every choice in a list: "Plymouth, Beefeater, or Tanqueray gin"
  if (/^[^,]+,[^,]+.*,\s*or\s/.test(clean)) clean = clean.replace(/,\s*(or\s+)?/g, ' or ');
  return clean.replace(/\s+/g, ' ').trim();
}

/** Decoration that never stops someone making the drink, like anything "for garnish". */
export function isGarnish(ingredient: string): boolean {
  return /\b(twists?|flag|fan|crescent|coin|ribbon|bouquet|cocktail pick|brandied cherr(y|ies)|rim)( with .*)?$/.test(ingredient);
}

/** Made at home from more than the bottle itself, or a different product because of its flavor. */
const INFUSED = /(?<!cinnamon-)\binfus(ed|ion)\b|\bflavou?red\b/;
const FLAVORED_SPIRIT =
  /\b(vanilla|chocolate|coconut|mango|\w*berry|cherry|pineapple|banana|apple|pear|peach|apricot|citrus|lemon(?! hart)|orange|spiced|coffee|ginger|honey)\b.*\b(rum|vodka|gin|tequila|whiske?y|bourbon)$/;

/**
 * Recipes in books often name one bottle ("Rittenhouse 100 rye"). Any bottle of
 * the same style makes the drink, so each entry gives the style to look for.
 * The first match wins. Styles that taste clearly different stay separate.
 */
const STYLES: [RegExp, string][] = [
  // Bitters
  [/\borange bitters$/, 'orange bitters'],
  [/\b(aromatic|old fashion(ed)?|angostura) bitters$/, 'angostura bitters'],
  [/\bpeychaud'?s\b.*\bbitters$/, "peychaud's bitters"],
  [/\bmole bitters$/, 'mole bitters'],
  [/\btiki bitters$/, 'tiki bitters'],
  [/\bwhiskey barrel\b.*\bbitters$/, 'whiskey barrel-aged bitters'],
  // Gin
  [/\bsloe gin$/, 'sloe gin'],
  [/\bold tom gin$/, 'old tom gin'],
  [/\bgenever$/, 'genever'],
  [/\bgin$/, 'gin'],
  // Whiskey
  [/\b(laphroaig|lagavulin|ardbeg|caol ila|bowmore|port charlotte|islay)\b/, 'islay scotch'],
  [/\bscotch( whisky)?$/, 'scotch whisky'],
  [/\birish whiske?y$/, 'irish whiskey'],
  [/\b(japanese|yamazaki|suntory|nikka)\b.*\bwhiske?y$/, 'japanese whisky'],
  [/\bbourbon( whiskey)?$/, 'bourbon'],
  [/\brye( whiskey)?$/, 'rye whiskey'],
  // Agave
  [/\banejo tequila$/, 'anejo tequila'],
  [/\breposado tequila$/, 'reposado tequila'],
  [/\b(blanco|plata|platinum|silver|white) tequila$/, 'blanco tequila'],
  [/^(?!.*\bcrema\b).*\bmezcal$/, 'mezcal'],
  // Brandy
  [/\bcognac\b/, 'cognac'],
  [/\bcalvados$/, 'calvados'],
  [/\b(apple brandy|applejack)$/, 'apple brandy'],
  [/\bpear brandy$/, 'pear brandy'],
  [/\bkirsch\b/, 'kirsch'],
  [/\bpisco$/, 'pisco'],
  [/\bcachaca$/, 'cachaca'],
  [/\baquavit$/, 'aquavit'],
  [/\bvodka$/, 'vodka'],
  // Rum
  [/\bblack ?strap rum$/, 'black strap rum'],
  [/\b151\b.*\brum$/, '151 rum'],
  [/\b(agricole|martinique)\b/, 'rhum agricole'],
  [/\b(gosling'?s|black seal)\b.*\brum$/, 'black rum'],
  [/\b(jamaican|smith & cross|appleton|coruba)\b.*\brum$/, 'jamaican rum'],
  [/\b(white|light|silver|extra[- ]dry|banks 5|3-year|cana brava)\b.*\brum$/, 'white rum'],
  [/\b(demerara|el dorado|lemon hart)\b.*\brum$/, 'demerara rum'],
  [
    /\b(gold|amber|aged|anejo|reserva|\d+[- ]year|barbados|barbancourt|cuban|navy|scarlet ibis|santa teresa|zacapa|barrilito|mount gay|pampero|pyrat)\b.*\brum$/,
    'aged rum',
  ],
  // Fortified and sparkling wine
  [/\b(blanc|bianco)\b.*\bvermouth$|\bvermouth bianco$/, 'blanc vermouth'],
  [/\b(sweet|rouge|rosso|antica|italian|red)\b.*\bvermouth$|\bvermouth di torino$/, 'sweet vermouth'],
  [/\b(dry|french) vermouth$/, 'dry vermouth'],
  [/\bamontillado sherry$/, 'amontillado sherry'],
  [/\b(fino|manzanilla) sherry$/, 'fino sherry'],
  [/\boloroso sherry$/, 'oloroso sherry'],
  [/\beast india solera sherry$/, 'east india solera sherry'],
  [/\bcream sherry$/, 'cream sherry'],
  [/\btawny port$/, 'tawny port'],
  [/\bruby port$/, 'ruby port'],
  [/\b(champagne|prosecco|cava|sparkling wine)$/, 'sparkling wine'],
  // Liqueurs
  [/\babsinthe\b/, 'absinthe'],
  [/\bmaraschino liqueur$/, 'maraschino liqueur'],
  [/\bpimento (liqueur|dram)$|\ballspice (liqueur|dram)$/, 'allspice dram'],
  [/\b(cherry heering|drambuie|galliano(?! ristretto)|licor 43|kummel|royal combier)\b/, '$1'],
  [/\bcreole shrubb$/, 'creole shrubb'],
  [/\bst\.?[- ]germain\b|\belderflower liqueur$/, 'elderflower liqueur'],
  [/\bwhite creme de cacao$/, 'white creme de cacao'],
  [/\bwhite creme de menthe$/, 'white creme de menthe'],
  [/\bcreme de violette$/, 'creme de violette'],
  [/\bamaretto$/, 'amaretto'],
  [/\bblue curacao$/, 'blue curacao'],
  [/\bcuracao$/, 'orange curacao'],
  [/\b(apricot|peach|pear|ginger|coffee|banana) liqueur$/, '$1 liqueur'],
  // Syrups and mixers
  [/^(?!.*\b(ginger|passion fruit)\b).*\bhoney (syrup|mix)$/, 'honey syrup'],
  [/\bcinnamon(-infused| bark)?( sugar)? syrup\b/, 'cinnamon syrup'],
  [/^cold process( \S+)? simple syrup$/, 'simple syrup'],
  [/\bpassion ?fruit puree$/, 'passion fruit puree'],
  [/\bgrapefruit juice$/, 'grapefruit juice'],
  [/\bcucumber( (wheel|slice)s?)?$/, 'cucumber'],
  [/\bmaple syrup$/, 'maple syrup'],
  [/\bagave (syrup|nectar)$/, 'agave syrup'],
  [/\bdemerara( simple| sugar)? syrup$/, 'demerara syrup'],
  [/\b(coco lopez|coconut cream|cream of coconut)\b/, 'coconut cream'],
  [/\bginger beer$/, 'ginger beer'],
  [/\b(cranberry|pineapple|apple|tomato) juice$/, '$1 juice'],
];

/** The style an ingredient belongs to ("plymouth gin" -> "gin"), or null if there is no safe one. */
export function getStyle(ingredient: string): string | null {
  if (INFUSED.test(ingredient) || FLAVORED_SPIRIT.test(ingredient)) return null;
  for (const [pattern, style] of STYLES) {
    const match = pattern.exec(ingredient);
    if (match) return style.replace('$1', match[1] ?? '');
  }
  return null;
}

/** Kitchen basics under the names recipes give them. */
const PANTRY_FORMS =
  /^((white|granulated|superfine|powdered|table|caster|packed|golden|light|brown) )*sugar( cubes?)?$|^(kosher|sea|table) salt$|^(whole|medium|large) (eggs?|milk)$|^egg yolks?$|^(heavy whipping|light) cream$|^half & half$|^([\w-]+ )?ice cubes?$|^(chopped|peeled)$|^(hot|boiling|warm|cold) water$|^(grated|ground|powdered) (cinnamon|nutmeg)$|^((ground|cracked) )?black pepper$|^(black|hot|chilled)( black)? coffee$/;

export function isPantryForm(ingredient: string): boolean {
  return PANTRY_FORMS.test(ingredient);
}

/**
 * One line can call for several things: "each: gin, brandy, and bourbon",
 * "1 lemon twist and 1 orange twist".
 */
export function splitIngredient(text: string): string[] {
  const each = /\beach:?\s+(.*,.*)$/i.exec(text);
  if (each) return each[1].split(/,\s*(?:and\s+)?|\s+and\s+/i).filter(Boolean);
  const citrusPair = /^(lemon|lime|orange) and (lemon|lime|orange) (\w+)$/i.exec(text.trim());
  if (citrusPair) return [`${citrusPair[1]} ${citrusPair[3]}`, `${citrusPair[2]} ${citrusPair[3]}`];
  if (/^\d+ [a-z ]+ and \d+ [a-z ]+$/i.test(text.trim())) return text.split(/\s+and\s+/i);
  return [text];
}

/** True if the words are one typing slip apart: a letter added, dropped, changed or swapped. */
function isOneSlipApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const [restA, restB] = [a.slice(start), b.slice(start)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** Short words are left alone, because "cherry" and "sherry" are both right. */
const MIN_CORRECTED_LENGTH = 7;

/** Fixes misspelled words using the words in `known`. Returns null if nothing changed. */
export function correctSpelling(text: string, known: Set<string>): string | null {
  const corrected = text.replace(/[a-z]+/g, (word) => {
    if (word.length < MIN_CORRECTED_LENGTH || known.has(word)) return word;
    for (const candidate of known) {
      if (candidate.length >= MIN_CORRECTED_LENGTH && isOneSlipApart(word, candidate)) return candidate;
    }
    return word;
  });
  return corrected === text ? null : corrected;
}
