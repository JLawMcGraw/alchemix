/**
 * Finds items in the user's bar that look like the same thing entered twice.
 */

import { ALL_ELEMENTS, itemMatchesElement } from '@/lib/periodicTable';
import type { InventoryItem } from '@/types';

/**
 * Reduce a name to what matters when comparing: no case, accents or punctuation.
 *
 * @example
 * normalizeName("Hendrick's  Gin") === normalizeName('HENDRICKS GIN') // true
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Find the item that already has this name, ignoring case, accents and punctuation */
export function findSameName(name: string, items: InventoryItem[]): InventoryItem | undefined {
  const wanted = normalizeName(name);
  return wanted ? items.find((item) => normalizeName(item.name) === wanted) : undefined;
}

export type DuplicateGroup =
  /** The same name entered more than once. The first item is the best one to keep. */
  | { kind: 'same-name'; key: string; items: InventoryItem[] }
  /** A generic entry ("Gin") next to real bottles it may stand for ("Hendrick's") */
  | { kind: 'generic'; key: string; generic: InventoryItem; bottles: InventoryItem[] };

/** Generic entries only stand in for bottles; "Lime" and "Lime Juice" are different things */
const BOTTLE_CATEGORIES = new Set(['spirit', 'liqueur', 'wine', 'bitters']);

const detailCount = (item: InventoryItem): number =>
  [item.type, item.abv, item.distillery_location, item.tasting_notes, item.image_path].filter(Boolean).length;

const groupKey = (items: InventoryItem[]): string =>
  items.map((item) => item.id).sort((a, b) => a - b).join('-');

/**
 * List possible duplicates for the user to review. Nothing here is certain enough
 * to merge without asking.
 */
export function findDuplicateGroups(items: InventoryItem[]): DuplicateGroup[] {
  const byName = new Map<string, InventoryItem[]>();
  for (const item of items) {
    const name = normalizeName(item.name);
    if (!name) continue;
    byName.set(name, [...(byName.get(name) ?? []), item]);
  }

  const groups: DuplicateGroup[] = [];
  for (const sameName of byName.values()) {
    if (sameName.length < 2) continue;
    const bestFirst = [...sameName].sort((a, b) => detailCount(b) - detailCount(a) || a.id - b.id);
    groups.push({ kind: 'same-name', key: groupKey(sameName), items: bestFirst });
  }

  for (const element of ALL_ELEMENTS) {
    const generics = byName.get(normalizeName(element.name)) ?? [];
    // Entered twice: that has to be merged first, and is listed above
    if (generics.length !== 1) continue;
    const [generic] = generics;
    if (!BOTTLE_CATEGORIES.has(generic.category)) continue;

    const bottles = items.filter(
      (item) => item.id !== generic.id && item.category === generic.category && itemMatchesElement(item, element)
    );
    if (bottles.length > 0) {
      groups.push({ kind: 'generic', key: groupKey([generic, ...bottles]), generic, bottles });
    }
  }

  return groups;
}
