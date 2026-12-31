import { useMemo } from 'react';
import { useStore } from '@/lib/store';
import type { DrinkReadiness } from '@/types';

/** How close each drink is, by recipe id. Syrups and the like aren't in it. */
export function useReadiness(): Map<number, DrinkReadiness> {
  const readiness = useStore((state) => state.readiness);
  return useMemo(() => new Map((readiness ?? []).map((drink) => [drink.id, drink])), [readiness]);
}
