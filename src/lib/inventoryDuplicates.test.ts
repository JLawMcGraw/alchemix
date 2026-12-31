import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '@/types';
import { findDuplicateGroups, findSameName, normalizeName } from './inventoryDuplicates';

const item = (id: number, name: string, extra: Partial<InventoryItem> = {}): InventoryItem =>
  ({ id, name, category: 'spirit', stock_number: 1, ...extra }) as InventoryItem;

describe('inventoryDuplicates', () => {
  it('ignores case, accents, punctuation and spacing in names', () => {
    expect(normalizeName('  Hendrick’s  GIN ')).toBe(normalizeName("hendricks gin"));
    expect(normalizeName('Crème de Cassis')).toBe('creme de cassis');
    expect(findSameName('HENDRICKS', [item(1, "Hendrick's")])?.id).toBe(1);
    expect(findSameName('', [item(1, '!')])).toBeUndefined();
  });

  it('groups repeated names, keeping the most detailed entry first', () => {
    const groups = findDuplicateGroups([item(1, 'Campari'), item(2, 'campari', { abv: '24' }), item(3, 'Aperol')]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ kind: 'same-name', items: [{ id: 2 }, { id: 1 }] });
  });

  it('spots a generic entry next to a real bottle', () => {
    const groups = findDuplicateGroups([item(1, "Hendrick's", { type: 'Gin' }), item(2, 'Gin')]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ kind: 'generic', generic: { id: 2 }, bottles: [{ id: 1 }] });
  });

  it('leaves different bottles and ingredients alone', () => {
    expect(
      findDuplicateGroups([
        item(1, "Hendrick's", { type: 'Gin' }),
        item(2, 'Tanqueray', { type: 'Gin' }),
        item(3, 'Lime', { category: 'pantry' }),
        item(4, 'Lime Juice', { category: 'pantry' }),
      ])
    ).toEqual([]);
  });
});
