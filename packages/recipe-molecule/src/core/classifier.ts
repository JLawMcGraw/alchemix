/**
 * Ingredient Classifier
 *
 * Maps ingredient names to visual types (spirit, acid, sweet, etc.)
 * Uses weighted keyword matching with compound-aware scoring.
 *
 * ## Classification Algorithm
 *
 * 1. The word that says what a thing is decides: "whiskey barrel-aged bitters"
 *    are bitters, "lemon peel-infused rum" is rum
 * 2. Otherwise the most specific keyword wins: "maraschino cherry" beats "maraschino"
 * 3. Fallback to fuzzy matching for edge cases
 * 4. Unknown ingredients are 'other', never a guess
 * 5. A dash, rinse or small spoonful of a spirit is an 'accent'
 */

import type {
  ParsedIngredient,
  ClassifiedIngredient,
  IngredientType,
} from './types';
import { TYPE_COLORS } from './types';
import { toOunces } from './parser';

// ═══════════════════════════════════════════════════════════════
// CLASSIFICATION RULES (Keyword → Type)
// ═══════════════════════════════════════════════════════════════

const CLASSIFICATION_RULES: Record<IngredientType, string[]> = {
  spirit: [
    // Whiskey family
    'bourbon', 'whiskey', 'whisky', 'rye', 'scotch', 'irish whiskey',
    // Clear spirits
    'vodka', 'gin', 'tequila', 'mezcal', 'rum', 'rhum', 'rhum agricole',
    'white rum', 'dark rum', 'aged rum', 'overproof', 'cachaca', 'cachaça', 'pisco',
    // Brandy family
    'brandy', 'cognac', 'armagnac', 'calvados', 'applejack', 'grappa',
    // Other
    'absinthe', 'aquavit', 'baijiu', 'soju', 'sake', 'shochu', 'genever',
    'pernod', 'herbsaint', 'pastis', 'ricard',
    'arrack', 'kirsch', 'kirsch vieux', 'kirschwasser', 'eau de vie', 'okolehao', 'everclear',
    // Bottles whose name leaves out the spirit
    'bacardi', 'flor de caña', 'lemon hart', 'stroh',
  ],

  accent: [], // Decided by the amount - no keywords match

  acid: [
    // Citrus juices (compound first for priority)
    'lime juice', 'lemon juice', 'grapefruit juice', 'orange juice',
    'blood orange juice', 'yuzu juice', 'calamansi juice',
    // Single citrus (lower priority than compounds)
    'lime', 'lemon', 'grapefruit', 'yuzu', 'citrus', 'blood orange',
    // Tropical/fruit juices
    'grape juice', 'passion fruit juice', 'passionfruit juice', 'pineapple juice',
    'cranberry juice', 'pomegranate juice', 'guava juice', 'mango juice',
    'papaya juice', 'tamarind juice',
    // Other acids
    'vinegar', 'shrub', 'verjus', 'sour mix', 'lemon-lime',
    'tamarind', 'sumac', 'hibiscus tea',
    // Cranberry (often used as juice)
    'cranberry',
    'acid phosphate', 'citric acid', 'lactic acid', 'malic acid',
    "donn's mix", "don's mix", // Grapefruit juice and cinnamon syrup
  ],

  sweet: [
    // Nectars and purees (high priority - these are sweet, not garnish)
    'nectar', 'puree', 'purée',
    'guava nectar', 'mango nectar', 'passion fruit nectar', 'apricot nectar',
    'peach nectar', 'pear nectar', 'papaya nectar',
    'mango puree', 'raspberry puree', 'strawberry puree', 'passion fruit puree',
    'banana puree', 'guava puree', 'lychee puree',
    // Syrups
    'simple syrup', 'syrup', 'sugar syrup', 'rich syrup', 'demerara syrup',
    'honey syrup', 'honey', 'agave', 'agave syrup', 'maple syrup', 'maple',
    'grenadine', 'orgeat', 'gum syrup', 'gomme',
    'passion fruit syrup', 'passionfruit syrup', 'cinnamon syrup', 'vanilla syrup',
    'ginger syrup', 'lavender syrup', 'rose syrup', 'hibiscus syrup',
    'raspberry syrup', 'strawberry syrup', 'blueberry syrup',
    'caramel syrup', 'caramel', 'chocolate syrup', 'mocha syrup',
    'pumpkin spice syrup', 'cardamom syrup', 'thai basil syrup',
    // Sugar
    'molasses', 'marmalade', 'jam', 'jelly', 'preserves', 'horchata', 'gastrique',
    'falernum', 'elderflower cordial', 'kumquat cordial',
    "donn's spices", // Vanilla syrup and allspice
    'sugar', 'sugar cube', 'brown sugar', 'demerara', 'turbinado',
    // Cream of coconut (sweetened coconut product, NOT dairy)
    'cream of coconut', 'coco lopez', 'coco real',
  ],

  liqueur: [
    'liqueur', 'triple sec', 'cointreau', 'combier', 'grand marnier', 'curacao',
    'creole shrubb', 'maraschino', 'luxardo maraschino', 'amaretto', 'disaronno',
    'frangelico', 'nocino', 'kahlua', 'mr black', 'tia maria',
    'baileys', 'irish cream', 'cream liqueur', 'advocaat', 'licor 43',
    'st germain', 'chambord', 'midori', 'creme de', 'creme yvette', 'yvette',
    'cherry heering', 'heering', 'sloe gin', 'parfait amour',
    'allspice dram', 'st elizabeth', 'pimento dram', 'velvet falernum',
    // Herbal and spiced
    'chartreuse', 'genepy', 'drambuie', 'benedictine', 'b&b', 'galliano', 'strega',
    'tuaca', 'sambuca', 'anisette', 'kummel', 'barenjager', 'swedish punsch',
    'southern comfort', "pimm's", 'domaine de canton', 'ancho reyes',
    // Fruit. "Brandy" here is a sweetened liqueur, unlike apple brandy
    'cherry brandy', 'apricot brandy', 'peach brandy', 'blackberry brandy',
    'schnapps', 'cassis', 'limoncello', 'pama', 'soho', 'malibu',
    'marie framboise', 'abricot du roussillon', 'peche de vigne', 'black currant cordial',
    'flavored brandy',
  ],

  wine: [
    'vermouth', 'carpano', 'antica formula', 'punt e mes', 'noilly prat', 'cinzano',
    'lillet', 'cocchi', 'cocchi americano', 'dubonnet', 'byrrh', 'bonal',
    'quinquina', 'americano rosso', 'americano bianco',
    'sherry', 'cream sherry', 'fino', 'manzanilla', 'amontillado', 'oloroso',
    'palo cortado', 'pedro ximenez', 'px', 'moscatel',
    'port', 'ruby port', 'tawny port', 'vintage port',
    'madeira', 'sercial', 'verdelho', 'bual', 'malmsey', 'marsala',
    'pineau des charentes', 'ginger wine',
    // Table and sparkling
    'wine', 'red wine', 'white wine', 'sparkling rosé', 'dry rosé', 'rosé wine', 'sauternes',
    'chardonnay', 'sauvignon blanc', 'riesling', 'pinot noir',
    'champagne', 'prosecco', 'cava', 'sparkling wine', 'cremant', 'sekt',
  ],

  bitter: [
    // Bitters (aromatic)
    'bitters', 'angostura', 'peychauds', "peychaud's", 'orange bitters',
    'aromatic bitters', 'chocolate bitters', 'mole bitters', 'celery bitters',
    'grapefruit bitters', 'lavender bitters', 'coffee bitters',
    // Amari & Italian bitters
    'campari', 'aperol', 'aperitivo', 'cynar', 'fernet', 'fernet-branca', 'averna',
    'montenegro', 'nonino', 'amaro', 'ramazotti', 'meletti',
    'ramazzotti', 'zucca', 'herbstura', // Herbstura: Herbsaint and Angostura
    'lucano', 'braulio', 'sfumato', 'nardini',
    'cappelletti', 'contratto', 'gran classico', 'luxardo bitter',
    // French aperitifs
    'amer picon', 'amer', 'suze', 'salers', 'gentiane',
    // Herbal bitters
    'becherovka', 'jagermeister', 'jägermeister',
    'underberg', 'unicum', 'zwack',
    // Coffee/bitter flavors
    'espresso', 'coffee', 'cold brew',
  ],

  salt: [
    'salt', 'kosher salt', 'sea salt', 'fleur de sel', 'rim', 'salted rim',
    'tajin', 'chili salt', 'celery salt', 'smoked salt',
    // Spicy
    'pepper', 'black pepper', 'chili', 'jalapeño', 'habanero', 'hot sauce',
    'tabasco', 'sriracha', 'cayenne', 'serrano', 'ghost pepper',
    'chile', 'peppercorn', 'li hing mui', 'seasoning',
    'chipotle', 'ancho', 'guajillo', 'worcestershire', 'soy sauce',
  ],

  dilution: [
    // Ice
    'ice', 'cubed ice', 'crushed ice', 'cracked ice', 'pebble ice',
    // Water/Soda
    'water', 'soda', 'soda water', 'club soda', 'sparkling water',
    'seltzer', 'sparkling', 'carbonated',
    // Flavored sodas (before generic soda matches)
    'guava soda', 'pineapple soda', 'tamarind soda', 'hibiscus soda',
    'mexican coke', 'jarritos', 'bundaberg',
    // Tonic & Mixers
    'tonic', 'tonic water', 'fever tree', 'ginger beer', 'ginger ale',
    'cola', 'coke', 'pepsi', 'sprite', 'lemonade', '7up', 'seven up',
    'root beer', 'cream soda', 'dr pepper',
    // Beer (for beer cocktails)
    'beer', 'lager', 'pilsner', 'ipa', 'ale', 'stout', 'porter', 'hefeweizen',
    // Tea & other
    'tea', 'iced tea', 'green tea', 'black tea', 'earl grey', 'chai',
    'kombucha', 'coconut water', 'yerba mate', 'cider',
    // Juices used as mixers (not primary acid)
    'celery juice', 'carrot juice', 'tomato juice', 'clamato', 'v8',
  ],

  garnish: [
    // Garnish indicators
    'garnish', 'for garnish', 'to garnish', 'pinch',
    // Citrus garnishes (compound for specificity)
    'orange peel', 'lemon peel', 'lime peel', 'grapefruit peel',
    'orange twist', 'lemon twist', 'lime twist', 'grapefruit twist',
    'orange wheel', 'lemon wheel', 'lime wheel',
    'orange wedge', 'lemon wedge', 'lime wedge',
    'orange slice', 'lemon slice', 'lime slice',
    // Generic citrus garnish words
    'peel', 'twist', 'zest', 'wheel', 'wedge', 'expressed',
    // Fruit garnishes
    'cherry', 'maraschino cherry', 'luxardo cherry', 'brandied cherry',
    'olive', 'olives', 'cocktail onion', 'pickled onion', 'pearl onion',
    'pineapple wedge', 'pineapple chunk', 'pineapple leaf',
    'strawberry', 'raspberry', 'blackberry', 'blueberry',
    'apple slice', 'apple fan', 'banana',
    'grape', 'grapes', 'melon ball',
    'raspberries', 'blackberries', 'blueberries', 'strawberries', 'cherries',
    'pineapple', 'orange', 'tangerine', 'kumquat', 'apple', 'pear', 'peach', 'lychee', 'kiwi', 'coconut',
    'ginger', 'vanilla bean', 'almond', 'pistachio', 'chocolate',
    // Herbs
    'mint', 'mint sprig', 'mint leaf', 'mint leaves',
    'basil', 'basil leaf', 'thai basil',
    'rosemary', 'rosemary sprig', 'thyme', 'thyme sprig',
    'sage', 'sage leaf', 'cilantro', 'dill', 'tarragon',
    'lavender sprig', 'edible flower', 'orchid', 'nasturtium',
    // Vegetables
    'cucumber', 'cucumber slice', 'cucumber ribbon',
    'celery', 'celery stalk',
    // Spices/aromatics (as garnish)
    'nutmeg', 'grated nutmeg', 'cinnamon', 'cinnamon stick',
    'star anise', 'clove', 'cardamom pod',
    'coffee beans', 'espresso beans',
    'cocoa powder', 'chocolate shavings',
    'allspice', 'anise seed', 'cloves', 'hibiscus flowers', 'star fruit',
    // Bar tools/decorations
    'umbrella', 'flag', 'skewer', 'pick', 'straw',
    // Dehydrated
    'dehydrated', 'dried', 'candied',
  ],

  dairy: [
    'cream', 'heavy cream', 'whipping cream', 'half and half', 'half & half',
    'light cream', 'single cream', 'double cream',
    'milk', 'whole milk', 'skim milk', 'oat milk', 'almond milk', 'soy milk',
    'coconut milk', 'coconut cream', // Note: NOT cream of coconut (that's sweet)
    'butter', 'clarified butter', 'brown butter',
    'ice cream', 'vanilla bean ice cream', 'yogurt', 'kefir', 'buttermilk',
  ],

  egg: [
    'egg', 'egg white', 'egg yolk', 'whole egg', 'aquafaba',
    'meringue', 'pasteurized egg',
  ],

  // Flavorings with no type of their own, and whatever nothing else matches
  other: ['almond extract', 'vanilla extract', 'extract', 'orange flower water', 'rose flower water', 'rose water', 'blossom water'],

  junction: [], // Internal type for layout - no keywords match
};

// ═══════════════════════════════════════════════════════════════
// CLASSIFIER
// ═══════════════════════════════════════════════════════════════

/**
 * Classify a single ingredient
 */
export function classifyIngredient(parsed: ParsedIngredient): ClassifiedIngredient {
  const named = determineType(parsed.name);
  const type = named === 'spirit' && isSmallPour(parsed) ? 'accent' : named;
  const color = TYPE_COLORS[type].fill;

  return {
    ...parsed,
    type,
    color,
  };
}

/** Less than this much of a spirit is a seasoning, not a base (oz) */
const SMALL_POUR_OZ = 0.25;

/** A dash, a rinse or a small spoonful. A spirit with no amount at all is still a base. */
function isSmallPour({ raw, amount, unit }: ParsedIngredient): boolean {
  if (amount === null) return /\b(rinse|rinsed|dash|mist|spritz)\b/i.test(raw);
  return unit !== null && toOunces(amount, unit) < SMALL_POUR_OZ;
}

/**
 * Classify multiple ingredients
 */
export function classifyIngredients(
  parsed: ParsedIngredient[]
): ClassifiedIngredient[] {
  return parsed.map(classifyIngredient);
}

/** The same for "Crème Yvette" and "creme yvette", "St. Germain" and "St-Germain" */
function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f.]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[-\u2010-\u2015]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Leaves out notes and what a bottle was infused with, so "chile-infused tequila" is tequila */
export function essence(name: string): string {
  const withoutNotes = plain(name).replace(/\([^)]*\)?|\bcut into\b.*/g, ' ').trim();
  const text = withoutNotes || plain(name);
  const [, before, after] = text.match(/^(.*?)\b(?:infused|washed)\b(.*)$/) ?? [];
  if (after === undefined) return text;
  return (/^\s*with\b/.test(after) ? before : after).trim() || text;
}

/** Words that settle what a thing is, whatever else is in its name. The first match decides. */
const DECIDING_WORDS: [RegExp, IngredientType][] = [
  [/\b(bitters|suze|salers|campari|aperol|cynar|fernet)\b/, 'bitter'],
  [/\b(syrup|molasses)\b/, 'sweet'], // Before garnish, for orange peel syrup
  [/\b(peel|twist|zest|wheel|wedge)s?\b/, 'garnish'],
  [/\b(liqueur|schnapps|curacao|triple sec)\b/, 'liqueur'],
  [/\bvinegar\b/, 'acid'],
  [/^(?!.*\b(celery|carrot|tomato)\b).*\bjuice\b/, 'acid'],
  [/(?<!sour |honey |donn?'s )\bmix\b/, 'other'], // A house mix could be anything
  [/\bvermouth\b/, 'wine'],
];

/**
 * Check if a keyword matches as a word boundary (not as substring of another word)
 * e.g., "gin" should match "gin" but not "virgin"
 */
function matchesKeyword(text: string, keyword: string): boolean {
  // Escape special regex characters in keyword
  const escaped = plain(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}s?\\b`, 'i');
  return regex.test(text);
}

/**
 * Type priority for tie-breaking when word counts are equal.
 * Lower number = higher priority.
 */
const TYPE_PRIORITY: Record<IngredientType, number> = {
  spirit: 1,
  accent: 1,
  acid: 2,
  liqueur: 3,
  sweet: 4,
  wine: 5,
  bitter: 6,
  salt: 7,
  dairy: 8,
  egg: 9,
  dilution: 10,
  garnish: 11,
  other: 12,
  junction: 13,
};

interface MatchResult {
  type: IngredientType;
  keyword: string;
  wordCount: number;
  isExact: boolean;
}

/**
 * Find all matching keywords for a given ingredient name.
 */
function findAllMatches(text: string): MatchResult[] {
  const matches: MatchResult[] = [];

  for (const type of Object.keys(CLASSIFICATION_RULES) as IngredientType[]) {
    if (type === 'junction') continue;

    const keywords = CLASSIFICATION_RULES[type];
    for (const keyword of keywords) {
      if (matchesKeyword(text, keyword)) {
        matches.push({
          type,
          keyword,
          wordCount: keyword.split(/\s+/).length,
          isExact: text === plain(keyword),
        });
      }
    }
  }

  return matches;
}

/**
 * Determine ingredient type from name using compound-aware matching.
 *
 * Priority order:
 * 1. Exact matches (ingredient name equals keyword)
 * 2. Compound matches (multi-word keywords beat single-word)
 * 3. Type priority (spirits > acids > sweets > etc.)
 * 4. Keyword length (as final tie-breaker)
 *
 * Examples:
 * - "maraschino cherry" → garnish (compound "maraschino cherry" beats single "maraschino")
 * - "demerara rum" → spirit ("rum" and "demerara" both 1-word, spirit has higher priority)
 * - "lime juice" → acid (compound "lime juice" beats single "lime")
 *
 * @param name - Normalized ingredient name
 * @returns The most likely ingredient type
 */
function determineType(name: string): IngredientType {
  const lower = essence(name);

  const decided = DECIDING_WORDS.find(([word]) => word.test(lower));
  if (decided) return decided[1];

  // Find all matching keywords
  const matches = findAllMatches(lower);

  if (matches.length === 0) {
    // Fuzzy fallback: check for partial matches
    const fuzzyType = fuzzyMatch(lower);
    if (fuzzyType) return fuzzyType;

    // Say so rather than guess
    return 'other';
  }

  // Sort matches by priority:
  // 1. Exact matches first
  // 2. More words (compound) > fewer words
  // 3. Higher type priority (lower number)
  // 4. Longer keyword length
  matches.sort((a, b) => {
    // Exact match wins
    if (a.isExact !== b.isExact) {
      return a.isExact ? -1 : 1;
    }

    // More words wins (compound matches beat single-word)
    if (a.wordCount !== b.wordCount) {
      return b.wordCount - a.wordCount;
    }

    // Higher type priority wins (lower number = higher priority)
    if (TYPE_PRIORITY[a.type] !== TYPE_PRIORITY[b.type]) {
      return TYPE_PRIORITY[a.type] - TYPE_PRIORITY[b.type];
    }

    // Longer keyword wins (tie-breaker)
    return b.keyword.length - a.keyword.length;
  });

  return matches[0].type;
}

/**
 * Fuzzy matching for edge cases
 */
function fuzzyMatch(name: string): IngredientType | null {
  // Check for spirit indicators
  if (name.match(/\b(proof|aged|barrel|cask|distilled|reserve|vintage)\b/i)) {
    return 'spirit';
  }

  // Check for sweet indicators (before acid - nectar/puree are sweet)
  if (name.includes('nectar') || name.includes('puree') || name.includes('purée')) {
    return 'sweet';
  }

  // Check for juice (acid)
  if (name.includes('juice')) {
    return 'acid';
  }

  // Check for bitters
  if (name.includes('bitter') || name.includes('amaro')) {
    return 'bitter';
  }

  // Check for soda/mixer indicators
  if (name.includes('soda') || name.includes('tonic') || name.includes('beer')) {
    return 'dilution';
  }

  // Check for garnish indicators
  if (name.match(/\b(sprig|leaf|leaves|wheel|wedge|twist|peel|slice|garnish|for garnish)\b/i)) {
    return 'garnish';
  }

  // Check for cream/dairy
  if (name.includes('cream') || name.includes('milk')) {
    // But not "cream of coconut" which is sweet
    if (name.includes('cream of coconut') || name.includes('coco lopez')) {
      return 'sweet';
    }
    return 'dairy';
  }

  return null;
}

// ═══════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════

/**
 * Type abbreviation labels - periodic table style (second letter lowercase)
 * Used for non-spirit ingredients
 */
export const TYPE_LABELS: Record<IngredientType, string> = {
  spirit: 'Sp',   // Fallback - spirits use actual spirit name
  accent: 'Sp',
  acid: 'Ac',
  sweet: 'Sw',
  liqueur: 'Lq',
  wine: 'Wi',
  bitter: 'Bt',
  salt: 'Na',     // Sodium - actual salt element!
  dilution: 'Mx',
  garnish: 'Ga',
  dairy: 'Da',    // Dairy
  egg: 'Eg',
  other: 'Ot',
  junction: '',   // Invisible
};

/**
 * Spirit name mapping - extracts the spirit type from ingredient name
 * Returns uppercase spirit name for display (RUM, GIN, WHISKEY, etc.)
 */
const SPIRIT_KEYWORDS = [
  'bourbon', 'whiskey', 'whisky', 'rye', 'scotch', 'irish whiskey',
  'vodka', 'gin', 'tequila', 'mezcal', 'rum', 'rhum', 'rhum agricole',
  'brandy', 'cognac', 'armagnac', 'calvados', 'applejack', 'grappa',
  'absinthe', 'aquavit', 'cachaca', 'cachaça', 'pisco', 'sake', 'soju', 'shochu', 'genever', 'baijiu',
  'pernod', 'herbsaint', 'pastis', 'ricard', 'arrack', 'kirsch', 'kirschwasser', 'eau de vie', 'okolehao',
  'bacardi', 'flor de caña', 'lemon hart', 'stroh',
];

function getSpiritName(name: string): string {
  const lower = essence(name);

  for (const keyword of SPIRIT_KEYWORDS) {
    if (matchesKeyword(lower, keyword)) {
      // Special cases for display - group similar spirits
      if (keyword === 'whisky' || keyword === 'bourbon' || keyword === 'rye' || keyword === 'scotch' || keyword === 'irish whiskey') {
        return 'WHISKEY';
      }
      if (keyword === 'cognac' || keyword === 'armagnac' || keyword === 'calvados' || keyword === 'applejack' || keyword === 'grappa' || keyword === 'kirsch' || keyword === 'kirschwasser' || keyword === 'eau de vie') {
        return 'BRANDY';
      }
      if (keyword === 'cachaca' || keyword === 'cachaça') {
        return 'CACHAÇA';
      }
      if (keyword === 'pernod' || keyword === 'herbsaint') {
        return 'ABSINTHE';
      }
      if (keyword === 'ricard') {
        return 'PASTIS';
      }
      if (['rhum', 'rhum agricole', 'bacardi', 'flor de caña', 'lemon hart', 'stroh'].includes(keyword)) {
        return 'RUM';
      }
      if (keyword === 'shochu') {
        return 'SHOCHU';
      }
      if (keyword === 'baijiu') {
        return 'BAIJIU';
      }
      if (keyword === 'genever') {
        return 'GENEVER';
      }
      return keyword.toUpperCase();
    }
  }

  // Fallback to generic
  return 'SPIRIT';
}

/**
 * Get display label based on ingredient type
 * Spirits: Full spirit name (RUM, GIN, WHISKEY, etc.)
 * Others: Abbreviated type (Ac, Sw, Bt, Ga, etc.)
 *
 * @param type - The type, when it's known. The name alone can't tell a dash from a pour.
 */
export function getDisplayLabel(
  name: string,
  type: IngredientType = determineType(name)
): { label: string; sublabel?: string } {
  // Spirits get their full spirit name
  if (type === 'spirit') {
    return { label: getSpiritName(name) };
  }

  // Other ingredients get abbreviated type label
  return { label: TYPE_LABELS[type] };
}

/**
 * Get full type name for legends/tooltips
 */
export function getTypeName(type: IngredientType): string {
  return TYPE_COLORS[type].legend;
}

/**
 * Calculate chaos level based on ingredient commonness
 * More unusual ingredients = higher chaos = more organic layout
 */
export function calculateChaos(ingredients: ClassifiedIngredient[]): number {
  const commonIngredients = [
    'vodka', 'gin', 'bourbon', 'tequila', 'rum', 'whiskey',
    'lime', 'lemon', 'simple syrup', 'bitters', 'vermouth',
    'triple sec', 'cointreau', 'campari', 'sugar',
  ];

  const commonCount = ingredients.filter(i =>
    commonIngredients.some(c => i.name.toLowerCase().includes(c))
  ).length;

  const ratio = commonCount / Math.max(ingredients.length, 1);

  // Invert: more common = less chaos
  // Clamp between 0.2 and 0.8 for reasonable layouts
  return Math.max(0.2, Math.min(0.8, 1 - ratio));
}
