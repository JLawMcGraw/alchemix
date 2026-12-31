import { describe, expect, it } from 'vitest';
import { countReadiness, groupMissing } from './readiness';

describe('readiness', () => {
  it('counts every tier, with zero for the empty ones', () => {
    expect(countReadiness([
      { id: 1, readiness: 'ready', missing: [] },
      { id: 2, readiness: 'store', missing: [{ name: 'orange juice', kind: 'grocery' }] },
      { id: 3, readiness: 'ready', missing: [] },
    ])).toEqual({ ready: 2, store: 1, homemade: 0, 'one-bottle': 0, far: 0 });
  });

  it('puts the hardest thing to get first', () => {
    expect(groupMissing([
      { name: 'orange juice', kind: 'grocery' },
      { name: 'campari', kind: 'bottle' },
      { name: 'basil', kind: 'grocery' },
    ])).toEqual([
      { kind: 'bottle', label: 'Needs', names: ['campari'] },
      { kind: 'grocery', label: 'Buy', names: ['orange juice', 'basil'] },
    ]);
  });
});
