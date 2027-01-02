import type { Recipe } from '@/types';

export type GlassKind =
  | 'coupe' | 'martini' | 'nick-and-nora' | 'flute' | 'wine' | 'sour' | 'rocks' | 'highball' | 'pilsner' | 'hurricane'
  | 'snifter' | 'julep' | 'mug' | 'tiki' | 'cup' | 'bowl' | 'pineapple' | 'coconut';

export interface Glass {
  kind: GlassKind;
  label: string;
}

/** What books call each glass. Where two could match the same words, the more specific comes first. */
const GLASSES: [RegExp, GlassKind, string][] = [
  [/champagne saucer|saucer champagne?|coupe/, 'coupe', 'Coupe'],
  [/nick (?:&|and) nora/, 'nick-and-nora', 'Nick & Nora glass'],
  [/martini|cocktail glass/, 'martini', 'Cocktail glass'],
  [/flute/, 'flute', 'Champagne flute'],
  [/double (?:old[- ]?fashioned|rocks)/, 'rocks', 'Double old-fashioned glass'],
  [/old[- ]?fashioned|rocks|tumbler/, 'rocks', 'Old-fashioned glass'],
  [/fancy fizz|sour glass/, 'sour', 'Sour glass'],
  [/collins/, 'highball', 'Collins glass'],
  [/zombie glass|zombie$|chimney/, 'highball', 'Zombie glass'],
  [/highball|tall (?:\w+ )?glass|^fizz|fizz glass/, 'highball', 'Highball glass'],
  [/pilsner/, 'pilsner', 'Pilsner glass'],
  // Made for the drink, and a footed pilsner in Smuggler's Cove
  [/port light glass/, 'pilsner', 'Port Light glass'],
  [/hurricane|tulip glass/, 'hurricane', 'Hurricane glass'],
  [/snifter/, 'snifter', 'Snifter'],
  [/julep(?! strainer)/, 'julep', 'Julep cup'],
  [/copper mug|mule mug/, 'mug', 'Copper mug'],
  [/irish coffee|(?:heated|hot|coffee)\b.*\bmug/, 'mug', 'Heatproof mug'],
  [/coconut (?:mug|shell)|(?:young|drained|hollowed)\b.*\bcoconut|^coconut/, 'coconut', 'Coconut'],
  [/hollowed\S* pineapple|^pineapple/, 'pineapple', 'Hollowed-out pineapple'],
  [/(?:punch|scorpion|tiki|volcano|decorative) ?bowl/, 'bowl', 'Punch bowl'],
  [/punch (?:glass|cup)|^punch$|tea ?cup/, 'cup', 'Punch cup'],
  [/goblet|wine glass|^wine$|^port\b(?! light)/, 'wine', 'Wine glass'],
  [/mug/, 'tiki', 'Tiki mug'],
];

/** The first glass named, since books put their favorite before the "or" */
function findGlass(text: string): Glass | null {
  let first: (Glass & { index: number }) | null = null;
  for (const [pattern, kind, label] of GLASSES) {
    const index = text.search(pattern);
    if (index >= 0 && (first === null || index < first.index)) first = { kind, label, index };
  }
  return first && { kind: first.kind, label: first.label };
}

/**
 * Works out which glass a drink goes in: from the glass field when it is filled in,
 * otherwise from the method ("strain into a chilled coupe").
 *
 * @returns null when the recipe doesn't name a glass, or one we don't know
 */
export function readGlass({ glass, instructions }: Pick<Recipe, 'glass' | 'instructions'>): Glass | null {
  const named = glass?.trim();
  if (named) {
    const found = findGlass(named.toLowerCase());
    return found && { kind: found.kind, label: named };
  }

  // Books hyphenate at the end of a line: "un- strained", "old- fashioned"
  const text = (instructions ?? '').toLowerCase().replace(/-\s+/g, '').replace(/\s+/g, ' ');
  const listed = text.match(/\bglassware:? ([^.]*)/);
  const fromList = listed && findGlass(listed[1]);
  if (fromList) return fromList;

  // Only where something is poured, so that "garnish with pineapple" isn't a glass
  for (const [, place] of text.matchAll(/\b(?:into|in|to|rim of|pack|fill|rinse|chill|prechill) (?:an? |the |your |two |\d+ )?((?:(?!\b(?:into|in)\b)[^.;]){3,80})/g)) {
    const found = findGlass(place);
    if (found) return found;
  }
  return null;
}
