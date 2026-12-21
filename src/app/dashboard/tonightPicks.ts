import type { Recipe } from '@/types';

const PICK_COUNT = 3;

/** Stable per-day ordering, so picks change daily but not on every visit. */
function dailyRank(id: number, day: number): number {
  let hash = Math.imul(id ^ Math.imul(day, 0x9e3779b1), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * Choose tonight's drinks from the candidate ids: ones never made come first,
 * then the ones made least recently, shuffled once per day within each tie.
 */
export function pickTonight(recipes: Recipe[], candidateIds: Set<number>, now: Date = new Date()): Recipe[] {
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
  const lastMade = (recipe: Recipe) => (recipe.last_made_at ? new Date(recipe.last_made_at).getTime() : 0);

  return recipes
    .filter((recipe) => recipe.id !== undefined && candidateIds.has(recipe.id))
    .sort((a, b) => lastMade(a) - lastMade(b) || dailyRank(a.id!, day) - dailyRank(b.id!, day))
    .slice(0, PICK_COUNT);
}
