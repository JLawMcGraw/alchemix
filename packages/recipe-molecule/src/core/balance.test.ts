import { describe, it, expect } from 'vitest';
import { getBalance, getDrinkProfile } from './balance';

describe('getDrinkProfile', () => {
  it('works out a daiquiri', () => {
    const { volume, abv, sugar, acid, bitterness } = getDrinkProfile(['2 oz rum', '1 oz lime juice', '3/4 oz simple syrup']);
    expect(volume).toBeCloseTo(3.75);
    expect(abv).toBeCloseTo(21.3, 1);
    expect(sugar).toBeCloseTo(13.8, 1);
    expect(acid).toBeCloseTo(1.6, 1);
    expect(bitterness).toBe(0);
  });

  it('counts the sugar and alcohol in Campari, not only the bitterness', () => {
    const { sugar, bitterness, balance } = getDrinkProfile(['1 oz gin', '1 oz Campari', '1 oz sweet vermouth']);
    expect(balance.spirit).toBeCloseTo(2.01);
    expect(sugar).toBeGreaterThan(11);
    expect(bitterness).toBe(3);
  });

  it('calls a drink with a few dashes of bitters a hint bitter', () => {
    expect(getDrinkProfile(['2 oz rye', '1 oz sweet vermouth', '2 dashes Angostura bitters']).bitterness).toBe(1);
  });

  it('uses the strength of the bottle, or the one in the name', () => {
    expect(getDrinkProfile(['2 oz rum'], [75.5]).abv).toBeCloseTo(75.5);
    expect(getDrinkProfile(['2 oz Lemon Hart 151-proof Demerara rum']).abv).toBeCloseTo(75.5);
    expect(getDrinkProfile(['2 oz Rittenhouse 100 rye']).abv).toBeCloseTo(50);
    expect(getDrinkProfile(['2 oz Santa Teresa 1796 rum']).abv).toBeCloseTo(40);
  });

  it('leaves the ice out, and counts the soda', () => {
    expect(getDrinkProfile(['2 oz gin', '8 oz crushed ice']).volume).toBeCloseTo(2);
    expect(getDrinkProfile(['2 oz gin', 'Club soda to top']).volume).toBeCloseTo(4);
  });

  it('counts every spirit in "each: gin, brandy and rum"', () => {
    expect(getDrinkProfile(['1/2 oz each: gin, brandy, and rum']).balance.spirit).toBeCloseTo(1.5);
  });

  it('weighs sugar cubes, and ignores a sugar rim', () => {
    expect(getDrinkProfile(['1 sugar cube']).sugar).toBe(4);
    expect(getDrinkProfile(['Sugar for rim (optional)']).sugar).toBe(0);
  });

  it('names what it can only estimate', () => {
    expect(getDrinkProfile(['2 oz gin', '1 oz dragon liqueur']).estimated).toEqual(['dragon liqueur']);
  });
});

describe('getBalance', () => {
  it('counts vermouth as part spirit, part sweet', () => {
    const { spirit, sweet } = getBalance(['2 oz rye', '1 oz sweet vermouth']);
    expect(spirit).toBeCloseTo(2.41);
    expect(sweet).toBeCloseTo(0.23);
  });

  it('tells dry vermouth from sweet', () => {
    expect(getBalance(['1 oz Dolin Dry vermouth']).sweet).toBeCloseTo(0.05);
    expect(getBalance(['1 oz sweet vermouth']).sweet).toBeGreaterThan(0.2);
  });

  it('counts milder juices as less sour than lime', () => {
    expect(getBalance(['1 oz lime juice']).acid).toBeCloseTo(1);
    expect(getBalance(['1 oz pineapple juice']).acid).toBeCloseTo(0.2);
  });

  it('counts rich syrup as sweeter than simple syrup', () => {
    expect(getBalance(['1 oz simple syrup']).sweet).toBeCloseTo(1);
    expect(getBalance(['1 oz 2:1 simple syrup']).sweet).toBeCloseTo(1.43);
  });

  it('counts a rinse, or bitters without an amount, as a trace', () => {
    expect(getBalance(['absinthe rinse']).spirit).toBeLessThan(0.1);
    expect(getBalance(['Angostura bitters for garnish']).bitter).toBeLessThan(0.2);
    expect(getBalance(['2-3 dashes Angostura bitters']).bitter).toBeCloseTo(0.23);
  });

  it('leaves out what has no part in the balance', () => {
    expect(getBalance(['mint sprig', '1 oz soda water', '1 oz mystery mix'])).toEqual({ spirit: 0, bitter: 0, sweet: 0, acid: 0 });
  });
});
