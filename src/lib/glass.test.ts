import { describe, expect, it } from 'vitest';
import { readGlass } from './glass';

describe('readGlass', () => {
  it.each([
    ['Coupe', 'coupe'], ['Double Rocks', 'rocks'], ['Nick & Nora', 'nick-and-nora'], ['Martini', 'martini'], ['Fizz', 'highball'],
    ['Fancy Fizz', 'sour'], ['Punch', 'cup'], ['Punch Bowl', 'bowl'], ['Julep Tin', 'julep'], ['Coconut Mug', 'coconut'],
    ['Copper Mug', 'mug'], ['Irish Coffee Mug', 'mug'], ['Tiki Mug', 'tiki'], ['Port', 'wine'], ['Brandy Snifter', 'snifter'],
  ])('knows a %s, and keeps its name', (glass, kind) => {
    expect(readGlass({ glass })).toEqual({ kind, label: glass });
  });

  it.each([
    ['Shake and strain into a chilled cocktail glass.', 'martini'],
    ['Stir in a mixing glass and strain into an ice-filled oldfashioned glass.', 'rocks'],
    ['Pour un- strained into a double old- fashioned glass.', 'rocks'],
    ['Put everything in a drink mixer tin. Pour unstrained into a tall glass. Garnish with pineapple.', 'highball'],
    ['Pour into a metal cup with a flared top (pictured) or a pilsner glass.', 'pilsner'],
    ['Pour into a shaker. GARNISH Pineapple fronds GLASSWARE Collins or highball', 'highball'],
    ['Shake. GLASSWARE Kuhiko tiki mug or other 16-ounce mug or glass', 'tiki'],
    ['Pour into a hollowed-out pineapple.', 'pineapple'],
    ['Pour into a pre-heated mug.', 'mug'],
    ['Rub the rim of a chilled cocktail glass with your spent lemon.', 'martini'],
    ['Pack a tall glass with crushed ice.', 'highball'],
    ['Pour un- strained into a Port Light glass (pic- tured opposite).', 'pilsner'],
  ])('reads it from the method: %s', (instructions, kind) => {
    expect(readGlass({ instructions })?.kind).toBe(kind);
  });

  it.each([
    'Put everything in a blender with coconut cream and pineapple.',
    'Dissolve the sugar in a bowl, then strain with a julep strainer.',
    'Pour unstrained into a specialty glass.',
    '',
  ])('shows none rather than guess: %s', (instructions) => {
    expect(readGlass({ instructions })).toBeNull();
  });
});
