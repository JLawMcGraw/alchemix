/**
 * Recipe Utility Functions and Constants
 *
 * Helper functions and configuration for the recipes page.
 * Extracted from page.tsx for better organization.
 */

import type { SpiritCategory } from '@/lib/spirits';
import { SPIRIT_FAMILIES, SPIRIT_FAMILY_KEYWORDS, SPIRIT_FAMILY_LABELS } from '@alchemix/spirits';

/** Liqueurs are a frontend-only filter bucket, not a base-spirit family. */
const LIQUEUR_KEYWORDS = [
  'liqueur', 'amaretto', 'cointreau', 'triple sec', 'curacao', 'chartreuse',
  'benedictine', 'campari', 'aperol', 'kahlua', 'baileys', 'frangelico',
  'maraschino', 'absinthe', 'st germain', 'grand marnier', 'drambuie',
  'midori', 'galliano', 'sambuca', 'limoncello',
];

/**
 * Spirit keywords for ingredient detection. Base families come from the shared
 * @alchemix/spirits authority (keyed by display label); Liqueur is frontend-only.
 */
export const SPIRIT_KEYWORDS: Record<string, string[]> = {
  ...Object.fromEntries(
    SPIRIT_FAMILIES.map((family) => [SPIRIT_FAMILY_LABELS[family], SPIRIT_FAMILY_KEYWORDS[family]])
  ),
  Liqueur: LIQUEUR_KEYWORDS,
};

/**
 * Check if keyword matches at word boundary (prevents "gin" matching "ginger")
 */
export const isWordMatch = (text: string, keyword: string): boolean => {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}\\b`, 'i');
  return regex.test(text);
};

/**
 * Get spirit types from ingredients (used for filter dropdown)
 */
export const getIngredientSpirits = (ingredients: string[]): string[] => {
  const foundSpirits = new Set<string>();
  for (const ingredient of ingredients) {
    for (const [spirit, keywords] of Object.entries(SPIRIT_KEYWORDS)) {
      if (keywords.some(keyword => isWordMatch(ingredient, keyword))) {
        foundSpirits.add(spirit);
        break;
      }
    }
  }
  return Array.from(foundSpirits);
};

/**
 * Parse ingredients from various formats
 */
export const parseIngredients = (ingredients: string | string[] | undefined): string[] => {
  if (!ingredients) return [];
  if (Array.isArray(ingredients)) return ingredients;
  try {
    const parsed = JSON.parse(ingredients);
    return Array.isArray(parsed) ? parsed : [ingredients];
  } catch {
    return ingredients.split(',').map(i => i.trim());
  }
};

/**
 * Get available spirit types from recipes
 */
export const getAvailableSpiritTypes = (recipes: Array<{ ingredients?: string | string[] }>): Array<SpiritCategory | 'all'> => {
  const allSpirits = new Set<SpiritCategory>();
  recipes.forEach((recipe) => {
    const ingredients = parseIngredients(recipe.ingredients);
    const spirits = getIngredientSpirits(ingredients);
    spirits.forEach(s => allSpirits.add(s as SpiritCategory));
  });
  return ['all', ...Array.from(allSpirits)];
};

/**
 * Pagination page size for collection view
 */
export const COLLECTION_PAGE_SIZE = 24;

/**
 * Pagination page size for uncategorized recipes
 */
export const UNCATEGORIZED_PAGE_SIZE = 24;
