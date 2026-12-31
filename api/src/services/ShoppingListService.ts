/**
 * Shopping List Service
 *
 * Provides intelligent shopping recommendations based on recipe analysis.
 * Extracted from shoppingList.ts routes for better separation of concerns.
 *
 * Core Algorithm:
 * 1. Parse ingredient names from recipe strings
 * 2. Match ingredients against user's inventory (with synonyms)
 * 3. Identify craftable vs. near-miss recipes
 * 4. Recommend ingredients that unlock the most new recipes
 *
 * Features:
 * - Multi-tier ingredient matching (exact, substring, token-based)
 * - Synonym support for spirit variants
 * - Boolean operator handling ("bourbon or rye")
 * - Common pantry items auto-available
 */

import type { DrinkReadiness, IngredientMatch, MissingKind } from '@alchemix/types';
import { queryOne, queryAll, execute } from '../database/db';
import { Recipe } from '../types';
import { logger } from '../utils/logger';
import {
  bottleProvidesCitrus,
  cleanIngredient,
  correctSpelling,
  getCitrusFruit,
  getStyle,
  isGarnish,
  isPantryForm,
  resolveBottleFields,
  singularizeProduce,
  splitIngredient,
  stripHerbForm,
} from './ingredientRules';
import { shortTastingNote } from './tastingNotes';
import { getRecipeStyle } from './bartender/recipeStyle';
import { describeMissing, findHouseRecipes, getReadiness } from './missingKinds';
import { GOOD_RUM_FIT, MIN_RUM_FIT, rateRum, readRumCall } from './rumRules';

/**
 * Bottle Data Interface
 *
 * Extended bottle information including spirit classifications from database.
 */
export interface BottleData {
  name: string;
  liquorType: string | null;
  detailedClassification: string | null;
  /** As stored, such as "40%" */
  abv?: string | null;
  /** Where it's distilled */
  location?: string | null;
  /** Tasting notes. Shown with a match, but never used to decide one. */
  notes?: string | null;
}

/**
 * Shopping List Item Interface
 */
export interface ShoppingListItem {
  id: number;
  user_id: number;
  name: string;
  checked: boolean;
  created_at: string;
}

/**
 * Recommendation Interface
 */
export interface ShoppingRecommendation {
  ingredient: string;
  unlocks: number;
  kind: MissingKind;
  /** The user's own recipe for it, when it's homemade and they have one */
  recipeId?: number;
}

/**
 * Recipe with parsed ingredients
 */
export interface ParsedRecipe {
  id: number;
  name: string;
  ingredients: string[];
}

/**
 * Recipe with missing ingredients
 */
export interface RecipeWithMissing extends ParsedRecipe {
  missingIngredients: string[];
}

/**
 * Shopping list statistics
 */
export interface ShoppingStats {
  totalRecipes: number;
  craftable: number;
  nearMisses: number;
  inventoryItems: number;
  missing2to3: number;
  missing4plus: number;
}

/**
 * Smart shopping list response
 */
export interface SmartShoppingResult {
  recommendations: ShoppingRecommendation[];
  stats: ShoppingStats;
  craftableRecipes: ParsedRecipe[];
  nearMissRecipes: (ParsedRecipe & { missingIngredient: string })[];
  needFewRecipes: (ParsedRecipe & { missingCount: number; missingIngredients: string[] })[];
  majorGapsRecipes: (ParsedRecipe & { missingCount: number; missingIngredients: string[] })[];
  /** How close each drink is. Syrups, infusions and the like are left out. */
  readiness: DrinkReadiness[];
}

/**
 * Synonym Map
 *
 * Maps ingredient names to their equivalents to improve matching accuracy.
 */
const SYNONYMS: Record<string, string[]> = {
  // Light rum variants
  'light rum': ['white rum', 'silver rum', 'light puerto rican rum', 'puerto rican rum', 'light virgin islands rum', 'virgin islands rum'],
  'white rum': ['light rum', 'silver rum', 'light puerto rican rum', 'puerto rican rum', 'light virgin islands rum', 'virgin islands rum'],
  'silver rum': ['white rum', 'light rum', 'light puerto rican rum', 'puerto rican rum', 'light virgin islands rum', 'virgin islands rum'],
  'light puerto rican rum': ['light rum', 'white rum', 'silver rum', 'puerto rican rum'],
  'puerto rican rum': ['light rum', 'white rum', 'silver rum', 'light puerto rican rum'],
  'light virgin islands rum': ['light rum', 'white rum', 'silver rum', 'virgin islands rum'],
  'virgin islands rum': ['light rum', 'white rum', 'silver rum', 'light virgin islands rum'],

  // Dark/Gold/Aged rum variants
  'gold rum': ['amber rum', 'aged rum', 'dark rum', 'gold puerto rican rum', 'gold jamaican rum'],
  'amber rum': ['gold rum', 'aged rum', 'dark rum'],
  'aged rum': ['gold rum', 'amber rum', 'dark rum'],
  'dark rum': ['gold rum', 'amber rum', 'aged rum', 'gold puerto rican rum', 'gold jamaican rum', 'jamaican rum', 'black rum', 'black blended rum', 'dark jamaican rum'],
  'black rum': ['dark rum', 'black blended rum', 'goslings black seal', 'dark jamaican rum', 'jamaican black'],
  'black blended rum': ['dark rum', 'black rum', 'goslings black seal'],
  'gold puerto rican rum': ['gold rum', 'dark rum', 'aged rum', 'amber rum'],
  'gold jamaican rum': ['gold rum', 'dark rum', 'aged rum', 'amber rum', 'jamaican rum', 'dark jamaican rum'],
  'jamaican rum': ['dark rum', 'gold rum', 'gold jamaican rum', 'dark jamaican rum', 'jamaican black', 'black jamaican rum'],
  'dark jamaican rum': ['jamaican rum', 'jamaican black', 'black jamaican rum', 'dark rum', 'gold jamaican rum', 'black rum'],
  'jamaican black': ['dark jamaican rum', 'jamaican rum', 'black jamaican rum', 'dark rum', 'black rum'],
  'black jamaican rum': ['dark jamaican rum', 'jamaican rum', 'jamaican black', 'dark rum', 'black rum'],

  // High-proof rum variants
  '151 rum': ['151-proof rum', 'overproof rum'],
  '151-proof rum': ['151 rum', 'overproof rum'],
  'overproof rum': ['151 rum', '151-proof rum'],

  // Demerara rum variants
  'demerara 151': ['demerara overproof', 'demerara 151-proof rum', '151-proof demerara rum', 'demerara overproof rum', 'overproof demerara rum'],
  'demerara overproof': ['demerara 151', 'demerara 151-proof rum', '151-proof demerara rum', 'demerara overproof rum', 'overproof demerara rum'],
  'demerara 151-proof rum': ['demerara 151', 'demerara overproof', '151-proof demerara rum', 'demerara overproof rum', 'overproof demerara rum'],
  '151-proof demerara rum': ['demerara 151', 'demerara overproof', 'demerara 151-proof rum', 'demerara overproof rum', 'overproof demerara rum'],
  'demerara overproof rum': ['demerara 151', 'demerara overproof', 'demerara 151-proof rum', '151-proof demerara rum', 'overproof demerara rum'],
  'overproof demerara rum': ['demerara 151', 'demerara overproof', 'demerara 151-proof rum', '151-proof demerara rum', 'demerara overproof rum'],

  // Sparkling wine
  'sparkling wine': ['champagne', 'prosecco', 'cava', 'cremant'],
  'elderflower liqueur': ['st germain', 'st-germain', 'st. germain'],
  'apple brandy': ['applejack', 'calvados'],

  // Regional rum variants
  'martinique rum': ['rhum agricole', 'agricole', 'amber martinique rum', 'martinique rhum agricole'],
  'amber martinique rum': ['rhum agricole', 'agricole', 'martinique rum', 'martinique rhum agricole'],
  'rhum agricole': ['martinique rum', 'agricole', 'amber martinique rum', 'martinique rhum agricole'],
  'agricole': ['martinique rum', 'rhum agricole', 'amber martinique rum', 'martinique rhum agricole'],
  'martinique rhum agricole': ['rhum agricole', 'martinique rum', 'agricole'],

  // Tequila variants
  'silver tequila': ['blanco tequila', 'white tequila', 'plata tequila'],
  'blanco tequila': ['silver tequila', 'white tequila', 'plata tequila'],
  'white tequila': ['silver tequila', 'blanco tequila', 'plata tequila'],

  // Whiskey/Bourbon/Rye
  'bourbon': ['bourbon whiskey'],
  'bourbon whiskey': ['bourbon'],
  'rye': ['rye whiskey'],
  'rye whiskey': ['rye'],
  'scotch': ['scotch whisky', 'blended scotch'],
  'scotch whisky': ['scotch', 'blended scotch'],

  // Brandy variants
  'cognac': ['brandy'],
  'armagnac': ['brandy'],
  'brandy': ['cognac', 'armagnac'],

  // Syrup equivalencies
  'grenadine': ['pomegranate syrup'],
  'pomegranate syrup': ['grenadine'],
  'simple syrup': ['sugar syrup', 'white sugar syrup'],
  'sugar syrup': ['simple syrup', 'white sugar syrup'],

  // Liqueur equivalencies
  'chambord': ['black raspberry liqueur', 'raspberry liqueur'],
  'black raspberry liqueur': ['chambord', 'raspberry liqueur'],
  'raspberry liqueur': ['chambord', 'black raspberry liqueur'],

  // Curacao variants
  'curacao': ['orange curacao', 'dry curacao'],
  'orange curacao': ['curacao', 'dry curacao'],
  'dry curacao': ['curacao', 'orange curacao'],

  // Triple sec / Cointreau
  'orange liqueur': ['triple sec', 'cointreau', 'grand marnier', 'curacao', 'orange curacao', 'dry curacao'],
  'triple sec': ['cointreau'],
  'cointreau': ['triple sec'],

  // Anise spirits
  'pernod': ['pastis', 'absinthe'],
  'pastis': ['pernod', 'absinthe'],
  'absinthe': ['pernod', 'pastis'],

  // Carbonated water variants
  'seltzer': ['sparkling water', 'club soda', 'carbonated water', 'soda water'],
  'sparkling water': ['seltzer', 'club soda', 'carbonated water', 'soda water'],
  'club soda': ['seltzer', 'sparkling water', 'carbonated water', 'soda water'],
  'carbonated water': ['seltzer', 'sparkling water', 'club soda', 'soda water'],
  'soda water': ['seltzer', 'sparkling water', 'club soda', 'carbonated water'],

  // Vermouth variants
  'sweet vermouth': ['red vermouth', 'rosso vermouth', 'italian vermouth'],
  'red vermouth': ['sweet vermouth', 'rosso vermouth', 'italian vermouth'],
  'rosso vermouth': ['sweet vermouth', 'red vermouth', 'italian vermouth'],
  'italian vermouth': ['sweet vermouth', 'red vermouth', 'rosso vermouth'],
  'dry vermouth': ['white vermouth', 'french vermouth', 'extra dry vermouth'],
  'white vermouth': ['dry vermouth', 'french vermouth', 'extra dry vermouth'],
  'french vermouth': ['dry vermouth', 'white vermouth', 'extra dry vermouth'],
  'extra dry vermouth': ['dry vermouth', 'white vermouth', 'french vermouth'],

  // Citrus juice shortcuts
  'lime juice': ['lime', 'fresh lime juice', 'fresh lime', 'lime disc', 'lime wedge', 'lime slice'],
  'lime': ['lime juice', 'fresh lime juice', 'fresh lime', 'lime disc', 'lime wedge', 'lime slice'],
  'fresh lime juice': ['lime juice', 'lime', 'fresh lime', 'lime disc', 'lime wedge', 'lime slice'],
  'fresh lime': ['lime juice', 'lime', 'fresh lime juice', 'lime disc', 'lime wedge', 'lime slice'],
  // Lime preparations (Ti Punch style) — all resolve to having fresh lime
  'lime disc': ['lime', 'lime juice', 'fresh lime juice', 'fresh lime', 'lime wedge', 'lime slice'],
  'lime wedge': ['lime', 'lime juice', 'fresh lime juice', 'fresh lime', 'lime disc', 'lime slice'],
  'lime slice': ['lime', 'lime juice', 'fresh lime juice', 'fresh lime', 'lime disc', 'lime wedge'],
  'lemon juice': ['lemon', 'fresh lemon juice', 'fresh lemon'],
  'lemon': ['lemon juice', 'fresh lemon juice', 'fresh lemon'],
  'fresh lemon juice': ['lemon juice', 'lemon', 'fresh lemon'],
  'fresh lemon': ['lemon juice', 'lemon', 'fresh lemon juice'],
  'orange juice': ['oranges', 'fresh orange juice', 'fresh orange', 'oj'],
  'oranges': ['orange juice', 'fresh orange juice', 'fresh orange', 'oj'],
  'fresh orange juice': ['orange juice', 'oranges', 'fresh orange', 'oj'],
  'fresh orange': ['orange juice', 'oranges', 'fresh orange juice', 'oj'],
  'oj': ['orange juice', 'fresh orange juice', 'oranges', 'fresh orange'],
  'grapefruit juice': ['grapefruit', 'fresh grapefruit juice', 'fresh grapefruit'],
  'grapefruit': ['grapefruit juice', 'fresh grapefruit juice', 'fresh grapefruit'],
  'fresh grapefruit juice': ['grapefruit juice', 'grapefruit', 'fresh grapefruit'],
  'fresh grapefruit': ['grapefruit juice', 'grapefruit', 'fresh grapefruit juice'],

  // Passion fruit variants (one word vs two words)
  'passion fruit syrup': ['passionfruit syrup', 'passion fruit'],
  'passionfruit syrup': ['passion fruit syrup', 'passionfruit'],
  'passion fruit': ['passionfruit', 'passion fruit syrup', 'passionfruit syrup'],
  'passionfruit': ['passion fruit', 'passion fruit syrup', 'passionfruit syrup'],
  'passion fruit juice': ['passionfruit juice', 'passion fruit puree', 'passionfruit puree'],
  'passionfruit juice': ['passion fruit juice', 'passion fruit puree', 'passionfruit puree'],
  'passion fruit puree': ['passionfruit puree', 'passion fruit juice', 'passionfruit juice'],
  'passionfruit puree': ['passion fruit puree', 'passion fruit juice', 'passionfruit juice'],
  'passion fruit liqueur': ['passionfruit liqueur'],
  'passionfruit liqueur': ['passion fruit liqueur']
};

/**
 * Common Pantry Items - always assumed available
 *
 * These items are assumed available in most home bars:
 * - Basic pantry: water, ice, sugar, salt
 * - Common mixers: coffee, milk, cream
 * - Eggs (for sours, flips)
 * - Common herbs/spices
 * - Simple syrup (sugar + water)
 * - Standard bitters (most bartenders have these basics)
 */
const ALWAYS_AVAILABLE_INGREDIENTS = new Set([
  'water', 'ice', 'sugar', 'salt',
  'crushed ice',
  'sugar cube', 'heavy cream', 'whipped cream',
  'coffee', 'espresso', 'milk', 'cream', 'half and half',
  'egg white', 'egg whites', 'egg', 'eggs',
  'mint', 'mint leaves', 'fresh mint', 'mint sprig', 'mint sprigs', 'mint bouquet',
  'cinnamon', 'cinnamon stick', 'cinnamon sticks',
  'nutmeg', 'ground nutmeg', 'freshly ground nutmeg', 'fresh nutmeg',
  // Simple syrup is just sugar + water
  'simple syrup', 'simple', 'sugar syrup', 'syrup',
  // Standard bitters every home bartender should have
  'angostura bitters', 'angostura', 'aromatic bitters',
  'orange bitters',
  // Common bar basics
  'soda water', 'soda', 'club soda', 'sparkling water', 'tonic water', 'tonic'
]);

/**
 * Generic Tokens - too common for substring matching
 */
const GENERIC_TOKENS = new Set([
  'fruit', 'juice', 'liquor', 'liqueur', 'soda', 'syrup', 'bitters', 'cream', 'water', 'sugar', 'milk', 'wine', 'beer',
  'fresh' // Modifier that shouldn't trigger matches on its own (e.g., "fresh lime juice" shouldn't match "fresh sugar cane juice rum")
]);

/**
 * Modifiers to remove from ingredient names
 */
const MODIFIERS_TO_REMOVE = [
  'blended', 'pot still', 'column still', 'unaged', 'lightly aged', 'aged', 'vieux', 'aoc', 'cane', 'overproof',
  'unsweetened', 'sweetened', 'natural', 'organic', 'pure', 'raw', 'filtered', 'unfiltered', 'cold pressed', 'cold-pressed'
];

/**
 * Non-ingredient phrases to filter
 */
const NON_INGREDIENT_PHRASES = [
  'garnish', 'secret ingredients', 'secret ingredient', 'see resources', 'note following'
];

/**
 * Units to remove from ingredient strings
 */
const UNITS_TO_REMOVE = [
  'ounce', 'ounces', 'oz',
  'milliliter', 'milliliters', 'ml',
  'centiliter', 'centiliters', 'cl',
  'liter', 'liters', 'l',
  'teaspoon', 'teaspoons', 'tsp',
  'tablespoon', 'tablespoons', 'tbsp',
  'barspoon', 'barspoons',
  'cup', 'cups',
  'pint', 'pints',
  'quart', 'quarts',
  'gallon', 'gallons',
  'handful', 'handfuls',
  'dash', 'dashes',
  'drop', 'drops',
  'splash', 'splashes',
  'pinch', 'level',
  'gram', 'grams',
  'part', 'parts',
  'fresh', 'freshly', 'squeezed', 'crushed', 'blended',
  'proof', '-proof'
];

const UNIT_WORDS = new Set(UNITS_TO_REMOVE);

/**
 * Prefixes to remove (brands, qualifiers)
 */
const PREFIXES_TO_REMOVE = [
  'sc', 'house', 'homemade',
  'pierre ferrand', 'ferrand', 'cointreau', 'grand marnier',
  'john d taylor', "john d. taylor['']s?", 'taylors',
  'trader joe', 'trader joes',
  // NOTE: 'angostura', 'peychaud' intentionally NOT included here
  // These are distinct bitters types, not interchangeable brands
  'luxardo', 'st germain', 'st-germain', 'st. germain',
  'lemon hart', 'hamilton', 'cruzan', 'appleton', 'plantation',
  'wray & nephew', 'wray and nephew', 'myers', "myers['']s",
  'bacardi', 'havana club', 'captain morgan'
];

const NO_BOTTLES: BottleData[] = [];

/** One choice an ingredient line gives: the name to match, its style, and the rum it asks for, if any */
interface IngredientOption {
  name: string;
  style: string | null;
  rum: ReturnType<typeof readRumCall>;
}

const MAX_CACHED_OPTIONS = 10_000;

class ShoppingListService {
  /**
   * Answers already worked out for one loaded set of bottles. Recipes repeat the
   * same few ingredients, and each request loads a fresh array, so entries never go stale.
   */
  private readonly matchCache = new WeakMap<BottleData[], Map<string, boolean>>();
  /** Reading a line takes many regex passes, and what it says never changes */
  private readonly optionCache = new Map<string, IngredientOption[]>();
  private readonly wordCache = new WeakMap<BottleData[], Set<string>>();

  /**
   * Parse ingredient name from full string
   *
   * Extracts the ingredient name from strings like:
   * - "2 oz Bourbon" -> "bourbon"
   * - "2 dashes Angostura Bitters" -> "angostura bitters"
   * - "Bourbon or Rye" -> ["bourbon", "rye"]
   */
  parseIngredientName(ingredientStr: string): string | string[] {
    if (!ingredientStr || typeof ingredientStr !== 'string') {
      return '';
    }

    let normalized = cleanIngredient(ingredientStr);
    normalized = correctSpelling(normalized, UNIT_WORDS) ?? normalized;

    // Drop how it's used or prepared: "club soda to top", "salt for rim", "lime, quartered"
    if (/\bfor garnish\b/.test(normalized)) return '';
    normalized = normalized
      .replace(/,.*$/, '')
      .replace(/\s+(to top|to taste|for (the )?rim|on the side|rinse|float)$/, '')
      .replace(/\bhot (?=(coffee|water|tea|milk)\b)/, '')
      .replace(/\blightly (?=whipped\b)/, '')
      .replace(/^(about|scant|generous|heaping|small|a few|few|chilled|ice-cold|pot of)\s+/, '')
      .replace(/^pinch of\s+/, '');

    // Ranges with units: "1 1/2 to 2 ounces"
    normalized = normalized.replace(/^[\d\s/.]+ to [\d\s/.]+(?=ounces?\b|oz\b)/, '1 ');

    // Whole bottles: "1 1/2 fifths of dark rum"
    normalized = normalized.replace(/^[\d\s/.]*(full |fifth-sized )?(fifths?|bottles?)\s+(of\s+)?/, '');

    // Ranges: "2-3 dashes", "8-10 leaves"
    normalized = normalized.replace(/^(\d+)\s*-\s*\d+\s+/, '$1 ');

    // Remove measurements and numbers
    // Note: unit group requires \s+ separator + \b to prevent "l" from matching the leading "l" in "lime", "lemon", etc.
    // e.g. "½ lime" → NFKD → "1/2 lime" — without \b, the optional "l" unit grabs "l" from "lime" → "ime"
    normalized = normalized.replace(/^\d+\s+\d+\s*\/\s*\d+(\s+(ounces?|oz|ml|cl|l|tsp|tbsp|cups?)\b)?/i, '').trim();
    normalized = normalized.replace(/^\d+\s*\/\s*\d+(\s+(ounces?|oz|ml|cl|l|tsp|tbsp|cups?)\b)?/i, '').trim();
    normalized = normalized.replace(/^\d+\s*(ounces?|oz|ml|cl|l\b|tsp|tbsp|cups?)\s*\([^)]+\)\s*/i, '').trim();
    normalized = normalized.replace(/^\d+\s+(to|or|-)\s+\d+\s*/i, '').trim();
    normalized = normalized.replace(/^\d+\.?\d*\s*(ounces?|oz|ml|cl|liters?|l|tsp|tbsp|cups?|dashes|dash)\b/i, '').trim();
    normalized = normalized.replace(/^[.\s]+/, '');
    // A leading number is an amount, unless it's the strength: "151-proof rum"
    normalized = normalized.replace(/^(?!151\b)\d+(\s+(?!151\b)\d+)*\s+/, '').trim();

    normalized = normalized.replace(/^(chilled|ice-cold)\s+/, '');

    // Remove units (multiple passes)
    for (let i = 0; i < 3; i++) {
      for (const unit of UNITS_TO_REMOVE) {
        const regex = new RegExp(`\\b${unit}\\b`, 'gi');
        normalized = normalized.replace(regex, '').trim();
      }
    }

    // Remove modifiers
    for (let i = 0; i < 3; i++) {
      for (const modifier of MODIFIERS_TO_REMOVE) {
        const regex = new RegExp(`\\b${modifier}\\b`, 'gi');
        normalized = normalized.replace(regex, '').trim();
      }
    }

    // Remove prefixes/brands, unless the brand is all there is ("1 oz Cointreau")
    for (const prefix of PREFIXES_TO_REMOVE) {
      const regex = new RegExp(`^${prefix}\\b\\s*`, 'i');
      normalized = normalized.replace(regex, '').trim() || normalized;
    }

    // Normalize syrups
    if (normalized.includes('syrup')) {
      const recipeQualifiers = ['mai tai', 'mojito', 'daiquiri', 'margarita', 'zombie'];
      for (const qualifier of recipeQualifiers) {
        const regex = new RegExp(`\\b${qualifier}\\b\\s*`, 'gi');
        normalized = normalized.replace(regex, '').trim();
      }
      const syrupModifiers = ['rich', 'light', '1:1', '2:1', 'heavy', 'thin', 'sugar'];
      for (const modifier of syrupModifiers) {
        const regex = new RegExp(`\\b${modifier}\\b\\s*`, 'gi');
        normalized = normalized.replace(regex, '').trim();
      }
      normalized = normalized.replace(/\s+/g, ' ').trim();
    }

    // Clean up whitespace and punctuation
    normalized = normalized.replace(/\s+/g, ' ').trim();
    normalized = normalized.replace(/(\d+)-\s+/g, '$1 ').trim();

    // Remove leading articles
    let prevNormalized;
    do {
      prevNormalized = normalized;
      normalized = normalized.replace(/^(a|an|the|of)\s+/gi, '').trim();
    } while (normalized !== prevNormalized && normalized.length > 0);

    // Handle aged rum indicators
    if (/^(añejo|anejo|reserva|\d+)(\s+rum)?$/.test(normalized)) {
      normalized = 'dark rum';
    }

    // Handle boolean operators (e.g., "bourbon or rye")
    if (normalized.includes(' or ')) {
      const alternatives = normalized
        .split(/\s+or\s+/)
        .map(alt => alt.trim())
        .filter(alt => alt.length > 0);
      if (alternatives.length > 1) {
        return alternatives;
      }
    }

    // Filter non-ingredient phrases
    if (NON_INGREDIENT_PHRASES.some(phrase => normalized.includes(phrase))) {
      return '';
    }

    return normalized;
  }

  /**
   * Normalize string for matching
   */
  private normalizeForMatching(str: string): string {
    if (!str) return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  /**
   * Check if inventory contains ingredient
   */
  hasIngredient(bottles: BottleData[], ingredientName: string): boolean {
    let answers = this.matchCache.get(bottles);
    if (!answers) {
      answers = new Map();
      this.matchCache.set(bottles, answers);
    }
    let answer = answers.get(ingredientName);
    if (answer === undefined) {
      answer = this.matchIngredient(bottles, ingredientName);
      if (!answer) {
        const corrected = correctSpelling(this.normalizeForMatching(ingredientName), this.knownWords(bottles));
        answer = corrected !== null && this.matchIngredient(bottles, corrected);
      }
      answers.set(ingredientName, answer);
    }
    return answer;
  }

  /** Words in the user's bottles and the pantry list, to check spelling against */
  private knownWords(bottles: BottleData[]): Set<string> {
    let words = this.wordCache.get(bottles);
    if (!words) {
      const text = [
        ...ALWAYS_AVAILABLE_INGREDIENTS,
        ...bottles.flatMap(bottle => [bottle.name, bottle.liquorType ?? '', bottle.detailedClassification ?? '']),
      ].join(' ');
      words = new Set(this.normalizeForMatching(text).match(/[a-z]+/g) ?? []);
      this.wordCache.set(bottles, words);
    }
    return words;
  }

  private matchIngredient(bottles: BottleData[], ingredientName: string): boolean {
    if (!ingredientName || ingredientName.length === 0) {
      return false;
    }

    const normalizedIngredient = this.normalizeForMatching(ingredientName);

    // Check pantry items
    if (ALWAYS_AVAILABLE_INGREDIENTS.has(normalizedIngredient) || isPantryForm(normalizedIngredient)) {
      return true;
    }

    const fieldsByBottle = bottles.map(bottle =>
      [bottle.name, bottle.liquorType, bottle.detailedClassification]
        .map(field => singularizeProduce(this.normalizeForMatching(field || '')))
    );

    // Citrus has its own rules: fruit and juice are interchangeable, orange bitters are not oranges
    const singularIngredient = singularizeProduce(normalizedIngredient);
    const citrusFruit = getCitrusFruit(singularIngredient);
    if (citrusFruit) {
      return fieldsByBottle.some(fields => bottleProvidesCitrus(fields, citrusFruit));
    }

    // Build candidates with synonyms
    const candidates = Array.from(new Set([
      normalizedIngredient,
      singularIngredient,
      stripHerbForm(singularIngredient),
      ...(SYNONYMS[normalizedIngredient] ?? []),
    ])).filter(Boolean);

    const result = candidates.some(candidate => {
      const ingredientTokens = candidate
        .split(/[\s\/\-,]+/)
        .filter(t => t.length > 2);

      return bottles.some((bottle, index) => {
        const fields = resolveBottleFields(fieldsByBottle[index], candidate);

        // Tier 1: Exact match
        for (const field of fields) {
          if (field === candidate) {
            return true;
          }
        }

        // Tier 2: Substring match for multi-word phrases
        if (candidate.includes(' ')) {
          for (const field of fields) {
            // Whole words only, or "apple juice" would match "pineapple juice"
            if (` ${field} `.includes(` ${candidate} `)) {
              return true;
            }
          }
        }

        // Tier 3: Token-based matching
        if (ingredientTokens.length === 0) {
          return false;
        }

        const allBottleTokens = fields
          .join(' ')
          .split(/[\s\/\-,]+/)
          .filter(t => t.length > 2);

        const matchingTokens = ingredientTokens.filter(ingToken =>
          allBottleTokens.some(bottleToken => {
            const isGeneric = GENERIC_TOKENS.has(ingToken) || GENERIC_TOKENS.has(bottleToken);
            if (isGeneric) {
              return bottleToken === ingToken;
            }
            // Use word boundary matching to prevent false positives like "blackberry" matching "brandy"
            // Only match if one token starts/ends with the other (prefix/suffix match)
            // or if they're equal
            if (bottleToken === ingToken) return true;
            // For short tokens (<=4 chars), require exact match to avoid false positives
            if (ingToken.length <= 4 || bottleToken.length <= 4) {
              return bottleToken === ingToken;
            }
            // For longer tokens, allow prefix matching (e.g., "bourbon" matches "bourbonwhiskey")
            return bottleToken.startsWith(ingToken) || ingToken.startsWith(bottleToken);
          })
        );

        // Single-token ingredients - use word boundary to prevent "brandy" matching "blackberry"
        if (ingredientTokens.length === 1) {
          const singleToken = ingredientTokens[0];
          // Escape regex special characters and use word boundary
          const escaped = singleToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(`\\b${escaped}\\b`, 'i');
          const match = fields.some(field => field && regex.test(field));
          return match;
        }

        // Two-token ingredients
        if (ingredientTokens.length === 2) {
          const match = matchingTokens.length === ingredientTokens.length;
          return match;
        }

        // Complex ingredients (3+ tokens)
        // Require 75% match to prevent false positives like "fresh lime juice" matching "fresh sugar cane juice rum"
        // (where only generic tokens like "fresh" and "juice" match, missing the key ingredient "lime")
        const matchPercentage = matchingTokens.length / ingredientTokens.length;
        if (matchPercentage >= 0.75 && matchingTokens.length >= 2) {
          return true;
        }

        return false;
      });
    });

    return result;
  }

  /**
   * Check if recipe is craftable (all ingredients available)
   */
  isCraftable(ingredients: string[], bottles: BottleData[]): boolean {
    if (!ingredients || ingredients.length === 0) {
      return false;
    }

    return this.findMissingIngredients(ingredients, bottles).length === 0;
  }

  /**
   * Find missing ingredients for a recipe
   *
   * A brand counts as covered by any bottle of the same style. What is missing is
   * named by style, so shopping suggestions add up across books.
   */
  findMissingIngredients(ingredients: string[], bottles: BottleData[]): string[] {
    const missing = (ingredients ?? [])
      .filter(ingredient => typeof ingredient === 'string')
      .flatMap(splitIngredient)
      .map(ingredient => this.findMissing(ingredient, bottles))
      .filter((name): name is string => name !== null);
    return [...new Set(missing)];
  }

  /** The choices one ingredient line gives, such as "bourbon or rye" */
  private readOptions(ingredient: string): IngredientOption[] {
    let options = this.optionCache.get(ingredient);
    if (!options) {
      options = this.parseOptions(ingredient);
      if (this.optionCache.size >= MAX_CACHED_OPTIONS) this.optionCache.clear();
      this.optionCache.set(ingredient, options);
    }
    return options;
  }

  private parseOptions(ingredient: string): IngredientOption[] {
    const parsed = this.parseIngredientName(ingredient);
    const names = (Array.isArray(parsed) ? parsed : [parsed]).filter(option => option.trim() !== '');
    // "passion fruit puree or juice" means passion fruit juice, not any juice
    for (let i = 1; i < names.length; i++) {
      if (GENERIC_TOKENS.has(names[i])) names[i] = names[0].replace(/\S+$/, names[i]);
    }

    // The parser drops brands, which can be the only sign of the style ("Appleton Estate rum")
    const fullText = cleanIngredient(ingredient).replace(/,.*$/, '').trim();
    if (names.length === 0 || isGarnish(fullText)) return [];

    // It drops color and age words too, and rum is told apart by those
    const written = names.length === 1 ? [ingredient] : fullText.split(/\s+or\s+/);
    return names.map((name, index) => {
      // "gold or dark Jamaican rum": the first choice is a rum as well
      const isColorOnly = /^(white|light|gold|amber|aged|dark|black)$/.test(name) && /\brum$/.test(fullText);
      const text = written.length === names.length ? written[index] : name;
      return {
        name: isColorOnly ? `${name} rum` : name,
        style: getStyle(names.length === 1 ? fullText : name),
        rum: readRumCall(isColorOnly ? `${name} rum` : text),
      };
    });
  }

  /** What is missing for one ingredient, or null if the user has it or doesn't need it */
  private findMissing(ingredient: string, bottles: BottleData[]): string | null {
    const options = this.readOptions(ingredient);
    if (options.length === 0) return null;

    const hasIt = options.some(({ name, style, rum }) =>
      rum
        ? bottles.some(bottle => rateRum(rum, bottle) >= MIN_RUM_FIT)
        : this.hasIngredient(bottles, name) || (style !== null && this.hasIngredient(bottles, style))
    );
    return hasIt ? null : [...new Set(options.map(({ name, style }) => style ?? name))].join(' or ');
  }

  /**
   * Which of the user's bottles to use for each line of a recipe, best first
   *
   * @example
   * matchBottles(['2 ounces blended aged rum'], bottles)
   * // [{ ingredient: '...', status: 'have', bottles: [{ name: 'El Dorado 8', isCloseMatch: true }] }]
   */
  matchBottles(ingredients: string[], bottles: BottleData[]): IngredientMatch[] {
    // Each bottle on its own, so that the match cache keeps their answers apart
    const single = bottles.map(bottle => ({ bottle, alone: [bottle] }));

    return ingredients
      .filter(ingredient => typeof ingredient === 'string')
      .map(ingredient => {
        const ratings = new Map<string, number>();
        for (const part of splitIngredient(ingredient)) {
          for (const { name, style, rum } of this.readOptions(part)) {
            const names = [name, style].filter((value): value is string => value !== null);
            // A basic like sugar matches with no bottles at all
            if (!rum && names.some(value => this.hasIngredient(NO_BOTTLES, value))) continue;
            for (const { bottle, alone } of single) {
              const rating = rum
                ? rateRum(rum, bottle)
                : names.some(value => this.hasIngredient(alone, value)) ? GOOD_RUM_FIT : 0;
              if (rating >= MIN_RUM_FIT) ratings.set(bottle.name, Math.max(rating, ratings.get(bottle.name) ?? 0));
            }
          }
        }

        const noteFor = (name: string) => shortTastingNote(bottles.find(bottle => bottle.name === name && bottle.notes)?.notes);
        // "Gin (Beefeater preferred)": between equals, the brand the recipe names comes first
        const line = ingredient.toLowerCase();
        const isNamed = (name: string): boolean => {
          const [first, second = ''] = name.toLowerCase().split(' ');
          // "El" alone says nothing, "El Dorado" does
          return ` ${line}`.includes(first.length > 3 ? first : ` ${first} ${second}`);
        };
        const matches = [...ratings]
          .sort(([nameA, a], [nameB, b]) => b - a || Number(isNamed(nameB)) - Number(isNamed(nameA)))
          .map(([name, rating]) => {
            const note = noteFor(name);
            return { name, isCloseMatch: rating >= GOOD_RUM_FIT, ...(note && { note }) };
          });
        const isMissing = this.findMissingIngredients([ingredient], bottles).length > 0;
        const status = isMissing ? 'missing' : matches.length > 0 ? 'have' : 'basic';
        return { ingredient, status, bottles: isMissing ? [] : matches };
      });
  }

  /** The same for one of the user's recipes, or null if it isn't theirs */
  async matchRecipe(userId: number, recipeId: number): Promise<IngredientMatch[] | null> {
    const recipe = await queryOne<{ ingredients: string }>(
      'SELECT ingredients FROM recipes WHERE id = $1 AND user_id = $2',
      [recipeId, userId]
    );
    if (!recipe) return null;
    let ingredients: unknown;
    try {
      ingredients = JSON.parse(recipe.ingredients);
    } catch {
      ingredients = [];
    }
    return this.matchBottles(Array.isArray(ingredients) ? ingredients : [], await this.getUserBottles(userId));
  }

  /**
   * Get user's inventory as BottleData array
   */
  async getUserBottles(userId: number): Promise<BottleData[]> {
    const bottlesRaw = await queryAll<{
      name: string;
      liquorType: string | null;
      detailedClassification: string | null;
      abv: string | null;
      location: string | null;
      notes: string | null;
      stockNumber: number | null;
    }>(`
      SELECT
        name,
        type as "liquorType",
        spirit_classification as "detailedClassification",
        abv,
        distillery_location as "location",
        COALESCE(NULLIF(tasting_notes, ''), NULLIF(palate, '')) as "notes",
        stock_number as "stockNumber"
      FROM inventory_items
      WHERE user_id = $1
        AND (stock_number IS NOT NULL AND stock_number > 0)
    `, [userId]);

    return bottlesRaw.map(b => ({
      name: b.name,
      liquorType: b.liquorType,
      detailedClassification: b.detailedClassification,
      abv: b.abv ?? null,
      location: b.location ?? null,
      notes: b.notes ?? null
    }));
  }

  /**
   * Get user's recipes with parsed ingredients
   */
  async getUserRecipes(userId: number): Promise<ParsedRecipe[]> {
    const recipes = await queryAll<Recipe>(
      'SELECT id, name, ingredients FROM recipes WHERE user_id = $1',
      [userId]
    );

    return recipes
      .filter((recipe): recipe is Recipe & { id: number } => recipe.id !== undefined)
      .map(recipe => {
        let ingredients: string[] = [];

        try {
          const parsed = typeof recipe.ingredients === 'string'
            ? JSON.parse(recipe.ingredients)
            : recipe.ingredients;

          if (Array.isArray(parsed)) {
            ingredients = parsed.filter(i => typeof i === 'string');
          }
        } catch (error) {
          logger.warn('Failed to parse ingredients for recipe', { recipeId: recipe.id, error: error instanceof Error ? error.message : 'Unknown error' });
        }

        return {
          id: recipe.id,
          name: recipe.name,
          ingredients
        };
      });
  }

  /**
   * Get smart shopping recommendations
   */
  async getSmartRecommendations(userId: number): Promise<SmartShoppingResult> {

    const bottles = await this.getUserBottles(userId);
    const parsedRecipes = await this.getUserRecipes(userId);

    // A syrup or an infusion isn't something to drink tonight
    const houseRecipes = findHouseRecipes(parsedRecipes);
    const drinks = parsedRecipes.filter(({ name, ingredients }) => getRecipeStyle(name, ingredients) !== 'not-a-drink');

    // Find craftable recipes
    const checked = drinks.map(recipe => ({
      ...recipe,
      missingIngredients: this.findMissingIngredients(recipe.ingredients, bottles)
    }));
    const isReady = (recipe: RecipeWithMissing) => recipe.ingredients.length > 0 && recipe.missingIngredients.length === 0;
    const craftableRecipes = checked.filter(isReady);

    // Find non-craftable recipes with missing ingredients
    const allNonCraftable = checked.filter(recipe => !isReady(recipe));

    // Near-miss recipes (missing exactly 1 ingredient)
    const nearMissRecipes = allNonCraftable.filter(recipe => recipe.missingIngredients.length === 1);

    // Count how many recipes each ingredient would unlock
    const ingredientUnlockCount = new Map<string, number>();
    for (const recipe of nearMissRecipes) {
      const missingIngredient = recipe.missingIngredients[0];
      const count = ingredientUnlockCount.get(missingIngredient) || 0;
      ingredientUnlockCount.set(missingIngredient, count + 1);
    }

    // Sort recommendations by unlock count
    const recommendations = Array.from(ingredientUnlockCount.entries())
      .map(([ingredient, unlocks]) => {
        const { kind, recipeId } = describeMissing(ingredient, houseRecipes);
        return { ingredient, unlocks, kind, ...(recipeId !== undefined && { recipeId }) };
      })
      .sort((a, b) => b.unlocks - a.unlocks);

    // Calculate breakdown by missing ingredient count
    const missingBreakdown = new Map<number, number>();
    allNonCraftable.forEach(recipe => {
      const count = recipe.missingIngredients.length;
      missingBreakdown.set(count, (missingBreakdown.get(count) || 0) + 1);
    });

    const stats: ShoppingStats = {
      totalRecipes: parsedRecipes.length,
      craftable: craftableRecipes.length,
      nearMisses: nearMissRecipes.length,
      inventoryItems: bottles.length,
      missing2to3: (missingBreakdown.get(2) || 0) + (missingBreakdown.get(3) || 0),
      missing4plus: Array.from(missingBreakdown.entries())
        .filter(([count]) => count >= 4)
        .reduce((sum, [, recipeCount]) => sum + recipeCount, 0)
    };

    const readiness: DrinkReadiness[] = [
      ...craftableRecipes.map(({ id }) => ({ id, missing: [] })),
      ...allNonCraftable.map(({ id, missingIngredients }) => ({
        id,
        missing: missingIngredients.map(name => describeMissing(name, houseRecipes)),
      })),
    ].map(({ id, missing }) => ({ id, readiness: getReadiness(missing), missing }));

    // Categorize recipes
    const needFewRecipes = allNonCraftable.filter(r =>
      r.missingIngredients.length >= 2 && r.missingIngredients.length <= 3
    );
    const majorGapsRecipes = allNonCraftable.filter(r =>
      r.missingIngredients.length >= 4
    );

    return {
      recommendations,
      stats,
      readiness,
      craftableRecipes: craftableRecipes.map(r => ({
        id: r.id,
        name: r.name,
        ingredients: r.ingredients
      })),
      nearMissRecipes: nearMissRecipes.map(r => ({
        id: r.id,
        name: r.name,
        ingredients: r.ingredients,
        missingIngredient: r.missingIngredients[0]
      })),
      needFewRecipes: needFewRecipes.map(r => ({
        id: r.id,
        name: r.name,
        ingredients: r.ingredients,
        missingCount: r.missingIngredients.length,
        missingIngredients: r.missingIngredients
      })),
      majorGapsRecipes: majorGapsRecipes.map(r => ({
        id: r.id,
        name: r.name,
        ingredients: r.ingredients,
        missingCount: r.missingIngredients.length,
        missingIngredients: r.missingIngredients
      }))
    };
  }

  // =========================================================================
  // Shopping List Items CRUD
  // =========================================================================

  /**
   * Get all shopping list items for a user
   */
  async getItems(userId: number): Promise<{ id: number; name: string; checked: boolean; createdAt: string }[]> {
    const items = await queryAll<ShoppingListItem>(`
      SELECT id, name, checked, created_at
      FROM shopping_list_items
      WHERE user_id = $1
      ORDER BY created_at DESC
    `, [userId]);

    return items.map(item => ({
      id: item.id,
      name: item.name,
      checked: item.checked,
      createdAt: item.created_at
    }));
  }

  /**
   * Get paginated shopping list items for a user
   */
  async getItemsPaginated(userId: number, page: number = 1, limit: number = 50): Promise<{
    items: { id: number; name: string; checked: boolean; createdAt: string }[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    // Validate and clamp parameters
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
    const offset = (safePage - 1) * safeLimit;

    // Get total count
    const countResult = await queryOne<{ total: string }>(`
      SELECT COUNT(*) as total FROM shopping_list_items WHERE user_id = $1
    `, [userId]);

    const total = parseInt(countResult?.total ?? '0', 10);
    const totalPages = Math.ceil(total / safeLimit);

    // Get paginated results
    const items = await queryAll<ShoppingListItem>(`
      SELECT id, name, checked, created_at
      FROM shopping_list_items
      WHERE user_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT $2 OFFSET $3
    `, [userId, safeLimit, offset]);

    return {
      items: items.map(item => ({
        id: item.id,
        name: item.name,
        checked: item.checked,
        createdAt: item.created_at
      })),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages,
        hasNextPage: safePage < totalPages,
        hasPreviousPage: safePage > 1
      }
    };
  }

  /**
   * Add item to shopping list
   */
  async addItem(userId: number, name: string): Promise<{ id: number; name: string; checked: boolean; createdAt: string } | null> {
    const trimmedName = name.trim();

    // Check for duplicate (case-insensitive)
    const existing = await queryOne<ShoppingListItem>(`
      SELECT id FROM shopping_list_items
      WHERE user_id = $1 AND LOWER(name) = LOWER($2)
    `, [userId, trimmedName]);

    if (existing) {
      return null; // Duplicate
    }

    const result = await execute(`
      INSERT INTO shopping_list_items (user_id, name, checked)
      VALUES ($1, $2, false)
      RETURNING id, name, checked, created_at
    `, [userId, trimmedName]);

    const newItem = result.rows[0] as ShoppingListItem;

    return {
      id: newItem.id,
      name: newItem.name,
      checked: newItem.checked,
      createdAt: newItem.created_at
    };
  }

  /**
   * Update item in shopping list
   */
  async updateItem(userId: number, itemId: number, updates: { checked?: boolean; name?: string }): Promise<{ id: number; name: string; checked: boolean; createdAt: string } | null> {
    // Verify ownership
    const existing = await queryOne<{ id: number }>(`
      SELECT id FROM shopping_list_items
      WHERE id = $1 AND user_id = $2
    `, [itemId, userId]);

    if (!existing) {
      return null;
    }

    // Build update query
    const updateParts: string[] = [];
    const params: (string | number | boolean)[] = [];
    let paramIndex = 1;

    if (typeof updates.checked === 'boolean') {
      updateParts.push(`checked = $${paramIndex++}`);
      params.push(updates.checked);
    }

    if (typeof updates.name === 'string' && updates.name.trim().length > 0) {
      updateParts.push(`name = $${paramIndex++}`);
      params.push(updates.name.trim());
    }

    if (updateParts.length === 0) {
      return null;
    }

    params.push(itemId, userId);

    const result = await execute(`
      UPDATE shopping_list_items
      SET ${updateParts.join(', ')}
      WHERE id = $${paramIndex++} AND user_id = $${paramIndex}
      RETURNING id, name, checked, created_at
    `, params);

    const updated = result.rows[0] as ShoppingListItem;

    return {
      id: updated.id,
      name: updated.name,
      checked: updated.checked,
      createdAt: updated.created_at
    };
  }

  /**
   * Delete item from shopping list
   */
  async deleteItem(userId: number, itemId: number): Promise<boolean> {
    const result = await execute(`
      DELETE FROM shopping_list_items
      WHERE id = $1 AND user_id = $2
    `, [itemId, userId]);

    return (result.rowCount ?? 0) > 0;
  }

  /**
   * Delete all checked items
   */
  async deleteCheckedItems(userId: number): Promise<number> {
    const result = await execute(`
      DELETE FROM shopping_list_items
      WHERE user_id = $1 AND checked = true
    `, [userId]);

    return result.rowCount ?? 0;
  }
}

export const shoppingListService = new ShoppingListService();
