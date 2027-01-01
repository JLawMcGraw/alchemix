/**
 * Shared color constants for the application
 * Consolidates duplicate color definitions from various components
 */

import { SPIRIT_FAMILY_KEYWORDS } from '@alchemix/spirits';

/**
 * Category colors for inventory items
 */
export const CATEGORY_COLORS: Record<string, string> = {
  spirit: '#D97706',
  liqueur: '#8B5CF6',
  mixer: '#0EA5E9',
  syrup: '#6366F1',
  garnish: '#10B981',
  wine: '#BE185D',
  beer: '#CA8A04',
  other: '#94A3B8',
};

/**
 * Spirit colors for recipes (based on base spirit)
 */
export const SPIRIT_COLORS: Record<string, string> = {
  rum: '#65A30D',
  tequila: '#0D9488',
  mezcal: '#0D9488',
  whiskey: '#D97706',
  bourbon: '#D97706',
  rye: '#D97706',
  scotch: '#D97706',
  gin: '#0EA5E9',
  vodka: '#94A3B8',
  brandy: '#8B5CF6',
  cognac: '#8B5CF6',
  liqueur: '#EC4899',
  vermouth: '#10B981',
  amaro: '#10B981',
  default: '#64748B',
};

/**
 * Spirit detection keywords for recipe classification.
 * Sourced from the shared @alchemix/spirits authority so it never drifts from the
 * rest of the app. Keyed by canonical family id.
 */
export const SPIRIT_KEYWORDS: Record<string, string[]> = SPIRIT_FAMILY_KEYWORDS;

/**
 * Get spirit color from a recipe based on ingredients
 */
export function getSpiritColorFromIngredients(ingredients: string[]): string {
  for (const ing of ingredients) {
    const ingLower = (typeof ing === 'string' ? ing : '').toLowerCase();
    for (const [spirit, color] of Object.entries(SPIRIT_COLORS)) {
      if (spirit !== 'default' && ingLower.includes(spirit)) {
        return color;
      }
    }
  }
  return SPIRIT_COLORS.default;
}

/**
 * Detect spirit types from ingredients using word boundary matching
 */
export function detectSpiritTypes(ingredients: string[]): string[] {
  const foundSpirits = new Set<string>();

  for (const ingredient of ingredients) {
    const lower = ingredient.toLowerCase();
    for (const [spirit, keywords] of Object.entries(SPIRIT_KEYWORDS)) {
      if (keywords.some(k => {
        const regex = new RegExp(`\\b${k}\\b`, 'i');
        return regex.test(lower);
      })) {
        foundSpirits.add(spirit);
      }
    }
  }

  return Array.from(foundSpirits);
}
