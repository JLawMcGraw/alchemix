import type { DrinkReadiness, MissingItem, MissingKind, Readiness } from '@/types';

/**
 * How close a drink is, in the order it's worth showing. A drink that only needs
 * an orange is nearly ready, while one that needs a bottle is a purchase.
 * `filter` is the value in /recipes?filter=…
 */
export const READINESS_TIERS: { readiness: Readiness; filter: string; label: string; color: string }[] = [
  { readiness: 'ready', filter: 'craftable', label: 'Ready', color: '#0EBB84' },
  { readiness: 'store', filter: 'store', label: 'After a Store Run', color: '#0EA5E9' },
  { readiness: 'homemade', filter: 'homemade', label: 'Make a Syrup First', color: '#6366F1' },
  { readiness: 'one-bottle', filter: 'one-bottle', label: 'One Bottle Away', color: '#EDA600' },
  { readiness: 'far', filter: 'far', label: 'Further Off', color: '#7F99BC' },
];

export function countReadiness(drinks: DrinkReadiness[]): Record<Readiness, number> {
  const counts: Record<Readiness, number> = { ready: 0, store: 0, homemade: 0, 'one-bottle': 0, far: 0 };
  for (const { readiness } of drinks) counts[readiness]++;
  return counts;
}

const NEED_LABELS: [MissingKind, string][] = [
  ['bottle', 'Needs'],
  ['homemade', 'Make'],
  ['grocery', 'Buy'],
];

/**
 * What a drink still needs, by how to get it.
 *
 * @example
 * groupMissing([{ name: 'campari', kind: 'bottle' }]) // [{ kind: 'bottle', label: 'Needs', names: ['campari'] }]
 */
export function groupMissing(missing: MissingItem[]): { kind: MissingKind; label: string; names: string[] }[] {
  return NEED_LABELS.map(([kind, label]) => ({
    kind,
    label,
    names: missing.filter((item) => item.kind === kind).map(({ name }) => name),
  })).filter(({ names }) => names.length > 0);
}
