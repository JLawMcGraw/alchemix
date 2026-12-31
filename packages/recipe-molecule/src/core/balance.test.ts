import { describe, it, expect } from 'vitest';
import { getBalance } from './balance';

describe('getBalance', () => {
  it('counts vermouth as part spirit, part sweet, and never bitter', () => {
    const { spirit, sweet, bitter } = getBalance(['2 oz rye', '1 oz sweet vermouth', '2 dashes Angostura bitters']);
    expect(spirit).toBeCloseTo(2.4);
    expect(sweet).toBeCloseTo(0.25);
    expect(bitter).toBeCloseTo(0.0625);
  });

  it('tells dry vermouth from sweet', () => {
    expect(getBalance(['1 oz dry vermouth']).sweet).toBeLessThan(getBalance(['1 oz sweet vermouth']).sweet);
    expect(getBalance(['1 oz Dolin Dry vermouth']).sweet).toBeCloseTo(0.05);
  });

  it('counts Cointreau as both spirit and sweet', () => {
    const { spirit, sweet, acid } = getBalance(['2 oz tequila', '1 oz lime juice', '1 oz Cointreau']);
    expect(spirit).toBeCloseTo(2.95);
    expect(sweet).toBeCloseTo(0.4);
    expect(acid).toBe(1);
  });

  it('gives sauvignon blanc and Champagne no sugar', () => {
    expect(getBalance(['1 oz sauvignon blanc', '1 oz extra dry Champagne']).sweet).toBe(0);
  });

  it('counts a rinse as a trace, not half an ounce', () => {
    expect(getBalance(['absinthe rinse']).spirit).toBeLessThan(0.1);
  });

  it('leaves out what has no part in the balance', () => {
    expect(getBalance(['mint sprig', '1 oz soda water', '1 oz mystery mix'])).toEqual({ spirit: 0, bitter: 0, sweet: 0, acid: 0 });
  });
});
