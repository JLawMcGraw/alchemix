import type { Collection, Recipe } from '@/types';

/** Where the drink builder saves, which is how a drink of the user's own is recognized */
export const OWN_COLLECTION = 'My Creations';

export function findOwnCollection(collections: Collection[]): Collection | undefined {
  return collections.find(({ name }) => name.toLowerCase() === OWN_COLLECTION.toLowerCase());
}

export function isOwnDrink(recipe: Recipe, collections: Collection[]): boolean {
  const own = Array.isArray(collections) ? findOwnCollection(collections) : undefined;
  return own?.id !== undefined && recipe.collection_id === own.id;
}

const VERSION = /\s+v(\d+)$/i;

/** "Night Shift" for "Night Shift v2" */
export function baseName(name: string): string {
  return name.trim().replace(VERSION, '');
}

/** "Night Shift v3", when there is a "Night Shift" and a "Night Shift v2" */
export function nextVersionName(name: string, existing: string[]): string {
  const base = baseName(name);
  const numbers = [name, ...existing]
    .filter((other) => baseName(other).toLowerCase() === base.toLowerCase())
    .map((other) => Number(VERSION.exec(other.trim())?.[1] ?? 1));
  return `${base} v${Math.max(...numbers) + 1}`;
}
