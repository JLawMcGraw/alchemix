/**
 * Which rum suits a recipe line
 *
 * Rum has no single style: a light Puerto Rican rum, a black Jamaican one and an
 * agricole make three different drinks. Recipes say which they want through color,
 * origin and strength, so each line and each bottle is read for those three and
 * then compared.
 *
 * @example
 * const call = readRumCall('2 ounces blended aged rum');
 * if (call) rateRum(call, bottle); // 0 when it doesn't work, higher is better
 */

export interface RumBottle {
  name: string;
  liquorType: string | null;
  detailedClassification: string | null;
  abv?: string | null;
  location?: string | null;
}

type RumColor = 'white' | 'lightly aged' | 'aged' | 'dark' | 'black strap';

interface RumProfile {
  color: RumColor | null;
  /** Aged, then filtered clear or sold as light: "Light Rum Aged 5 Years" */
  isAgedWhite: boolean;
  /** Labeled dark, but an aged rum that also suits recipes asking for one */
  isAgedDark: boolean;
  origin: string | null;
  isAgricole: boolean;
  /** 151 is a style of its own, well above other overproof rums */
  strength: 'normal' | 'overproof' | '151';
  /** A strong rum called by name. Recipes rarely mention that it's strong. */
  strongBrand: string | null;
}

/** At or above this, a bottle can't be poured where a recipe expects normal strength */
const OVERPROOF_ABV = 57;
const ABV_151 = 70;
/** No rum is this strong, so the number is a US proof: "80", "151" */
const MIN_PROOF = 78;
/** Below this it's a flavored liqueur-strength rum, whatever the label says */
const MIN_RUM_ABV = 35;

/** The lowest score that still makes the drink */
export const MIN_RUM_FIT = 1;
/** Scores from here up are what the recipe asks for, not a stand-in */
export const GOOD_RUM_FIT = 2;
/** The very bottle the recipe names */
const NAMED_RUM_FIT = 4;

const STRONG_BRANDS: [RegExp, string][] = [
  [/\bsmith (&|and) cross\b/, 'smith & cross'],
  [/\bwray (&|and) nephew\b/, 'wray & nephew'],
  [/\b(oftd|o\.f\.t\.d)\b/, 'oftd'],
  [/\brum fire\b/, 'rum fire'],
  [/\brum-?bar\b/, 'rum-bar'],
  [/\bhampden\b/, 'hampden'],
];

/** Bottles whose name doesn't show their style. The first match wins. */
const KNOWN_RUMS: [RegExp, Partial<RumProfile>][] = [
  [/\bplant(ation|eray)\b.*\b(3|three) stars?\b/, { color: 'white' }],
  [/\bwray (&|and) nephew\b/, { color: 'white', origin: 'jamaica', strength: 'overproof' }],
  [/\bsmith (&|and) cross\b/, { color: 'aged', origin: 'jamaica' }],
  [/\b(oftd|o\.f\.t\.d)\b/, { color: 'dark', strength: 'overproof' }],
  [/\b(coruba|myers'?s?)\b/, { color: 'dark', origin: 'jamaica' }],
  [/\bappleton\b/, { color: 'aged', origin: 'jamaica' }],
  [/\b(hampden|worthy park|rum-?bar|doctor bird)\b/, { color: 'aged', origin: 'jamaica' }],
  [/\bgosling'?s?\b/, { color: 'dark' }],
  [/\blemon hart\b/, { color: 'dark', origin: 'guyana' }],
  [/\bhamilton 86\b/, { color: 'dark', origin: 'guyana' }],
  [/\bel dorado\b/, { color: 'aged', origin: 'guyana' }],
  [/\bbarbancourt\b/, { color: 'aged', origin: 'haiti' }],
  [/\b(banks 5|cana brava|probitas|veritas)\b/, { color: 'white' }],
  [
    /\b(barrilito|scarlet ibis|santa teresa|zacapa|mount gay|pampero|pyrat|diplomatico|doorly'?s|black tot|flor de cana|bacardi 8|foursquare)\b/,
    { color: 'aged' },
  ],
  [/\bpusser'?s\b/, { color: 'dark' }],
  [/\bcartel\b/, { color: 'dark', isAgedDark: true }],
  [/\bbacardi\b/, { color: 'white' }],
  [/\b(neisson|clement|damoiseau|la favorite|rhum j\.?m|saint james|depaz|trois rivieres|duquesne)\b/, { isAgricole: true }],
];

/** Brands that only make rum, for lines that leave the word out ("1 oz Smith & Cross") */
const RUM_BRANDS =
  /\b(smith (&|and) cross|wray (&|and) nephew|el dorado|appleton estate|lemon hart|coruba|barbancourt|ron zacapa|santa teresa 1796|plant(ation|eray) (3|three) stars?)\b/;

const ORIGINS: [RegExp, string][] = [
  [/\bjamaican?\b/, 'jamaica'],
  [/\b(demerara|guyana|guyanese)\b/, 'guyana'],
  [/\b(barbados|bajan)\b/, 'barbados'],
  [/\bpuerto ric(o|an)\b/, 'puerto rico'],
  [/\b(virgin islands|usvi|st\.? croix)\b/, 'virgin islands'],
  [/\b(cuban?|havana)\b/, 'cuba'],
  [/\bmartinique\b/, 'martinique'],
  [/\bguadeloupe\b/, 'guadeloupe'],
  [/\bhaitian?\b/, 'haiti'],
  [/\btrinidad\b/, 'trinidad'],
];

/** Their flavor carries the drink, so another island's rum isn't the same thing */
const DISTINCT_ORIGINS = new Set(['jamaica', 'guyana']);

const NOT_RUM =
  /\b(liqueur|cream|shrubb?|sugar(?! ?cane)|syrup|bitters|infus(ed|ion)|batter|raisins?|butter|cake|punch|spiced|falernum|flavou?red)\b/;
const FLAVORS =
  /\b(vanilla|chocolate|coconut|mango|\w*berry|cherry|pineapple|banana|apple|pear|peach|apricot|citrus|lemon(?! hart)|lime|orange|coffee|ginger|honey|tropical|passion ?fruit|guava)\b/;

/** Brands named after a flavor their bottles don't have, with what to read instead */
const FLAVOR_NAMED_BRANDS: [RegExp, string][] = [[/\bcoconut cartel\b/g, 'cartel']];

/** Lowercase text without flavor words that are only part of a brand's name */
export function hideFlavorBrands(text: string): string {
  return FLAVOR_NAMED_BRANDS.reduce((result, [pattern, name]) => result.replace(pattern, name), text);
}

function normalize(text: string): string {
  const plain = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return hideFlavorBrands(plain);
}

/** White rums that carry an age or "añejo" in the name */
const AGED_WHITE = /\b(havana club( anejo)? 3|el dorado 3)\b/;

function readColor(text: string): RumColor | null {
  if (AGED_WHITE.test(text)) return 'white';
  if (/\bblack ?strap\b/.test(text)) return 'black strap';
  if (/\b(dark|black|navy)\b/.test(text)) return 'dark';
  if (/\blightly aged\b/.test(text)) return 'lightly aged';
  if (/\b(white|light|silver|blanc|blanco|platinum|unaged|extra[- ]dry)\b/.test(text)) return 'white';
  if (/\b(aged|gold|golden|amber|ambre|anejo|anos|vieux|vsop|xo|reserva?|reserve|single[- ]barrel|sous bois|\d+[- ]?(years?|yrs?))\b/.test(text)) {
    return 'aged';
  }
  return null;
}

/** The one place a rum comes from. A blend from several counts as none. */
function readOrigin(text: string): string | null {
  const found = ORIGINS.filter(([pattern]) => pattern.test(text)).map(([, origin]) => origin);
  return found.length === 1 ? found[0] : null;
}

function readProfile(text: string): RumProfile {
  const known = KNOWN_RUMS.find(([pattern]) => pattern.test(text))?.[1] ?? {};
  const color = readColor(text);
  const origin = readOrigin(text) ?? known.origin ?? null;
  return {
    color: color ?? known.color ?? null,
    isAgedWhite: color === 'white' && (AGED_WHITE.test(text) || /\baged|\d+[- ]?(years?|yrs?)\b/.test(text)),
    isAgedDark: known.isAgedDark === true,
    origin,
    isAgricole: /\bagricole\b/.test(text) || known.isAgricole === true || origin === 'martinique' || origin === 'guadeloupe',
    strength: /\b151\b/.test(text) ? '151' : /\b(overproof|high-strength|navy[- ]strength)\b/.test(text) ? 'overproof' : known.strength ?? 'normal',
    strongBrand: STRONG_BRANDS.find(([pattern]) => pattern.test(text))?.[1] ?? null,
  };
}

/**
 * What a recipe line wants, or null when it isn't plain rum. Flavored, spiced and
 * infused rums are products of their own, so they are matched by name instead.
 */
export function readRumCall(ingredient: string): RumProfile | null {
  const full = normalize(ingredient);
  const main = full.replace(/\([^)]*(\)|$)/g, ' ').replace(/,.*$/, '').replace(/\s+/g, ' ').trim();
  if (!/\b(rum|rhum|ron)\b/.test(main) && !RUM_BRANDS.test(main)) return null;
  if (NOT_RUM.test(main) || FLAVORS.test(main)) return null;

  // Notes can narrow the style, "(Jamaica)" or "(overproof)", or name another option, "(or dark rum)"
  const notes = [...full.matchAll(/\(([^)]*)\)?/g)].map((match) => match[1]);
  const narrowing = notes.filter((note) => !/^(or|sub|such|see|adds)\b/.test(note) && !/\bor\b/.test(note));
  return readProfile([main, ...narrowing].join(' '));
}

function parseAbv(abv: string | null | undefined): number | null {
  const value = parseFloat(abv ?? '');
  if (!Number.isFinite(value) || value <= 0) return null;
  return value >= MIN_PROOF || /proof/i.test(abv ?? '') ? value / 2 : value;
}

/** A bottle's profile, or null when it isn't a plain rum */
export function readRumBottle(bottle: RumBottle): RumProfile | null {
  const text = normalize([bottle.name, bottle.liquorType, bottle.detailedClassification].filter(Boolean).join(' '));
  if (!/\b(rum|rhum|ron)\b/.test(text) && !RUM_BRANDS.test(text)) return null;
  if (NOT_RUM.test(text) || FLAVORS.test(text)) return null;

  const profile = readProfile(text);
  const abv = parseAbv(bottle.abv);
  if (abv !== null) {
    if (abv < MIN_RUM_ABV) return null;
    profile.strength = abv >= ABV_151 ? '151' : abv >= OVERPROOF_ABV ? 'overproof' : 'normal';
  }
  const place = normalize(bottle.location ?? '');
  if (!profile.origin) profile.origin = readOrigin(place);
  if (/\b(martinique|guadeloupe)\b/.test(place)) profile.isAgricole = true;
  return profile;
}

/** How well a color stands in for the one asked for. 0 means it doesn't. */
function rateColor(call: RumProfile, bottle: RumProfile): number {
  // The label doesn't say. Most rums are light or gold, so it may do, but it's never the first choice.
  if (bottle.color === null && call.color !== null) return call.color === 'dark' || call.color === 'black strap' ? 0 : MIN_RUM_FIT;
  const isSameDistinctOrigin = call.origin !== null && call.origin === bottle.origin && DISTINCT_ORIGINS.has(call.origin);
  switch (call.color) {
    case null:
      return bottle.color === 'black strap' ? 0 : bottle.color === null || bottle.color === 'white' ? 2 : 3;
    case 'black strap':
      return bottle.color === 'black strap' ? 3 : 0;
    case 'white':
      return bottle.color === 'white' ? 3 : 0;
    case 'lightly aged':
      if (bottle.color === 'white') return bottle.isAgedWhite ? 3 : 2;
      return bottle.color === 'aged' || bottle.color === 'lightly aged' ? 2.5 : 0;
    case 'aged':
      if (bottle.color === 'aged') return 3;
      if (bottle.color === 'lightly aged') return 2;
      if (bottle.color === 'white') return bottle.isAgedWhite ? 1 : 0;
      if (bottle.isAgedDark) return 2.5;
      return bottle.color === 'dark' && isSameDistinctOrigin ? 1.5 : 0;
    case 'dark':
      if (bottle.color === 'dark') return 3;
      return bottle.color === 'aged' && isSameDistinctOrigin ? 1.5 : 0;
  }
}

/**
 * How well a bottle suits what the recipe wants: 0 when it would make a different
 * drink, MIN_RUM_FIT or more when it works, GOOD_RUM_FIT or more when it's a match.
 */
export function rateRum(call: RumProfile, bottle: RumBottle): number {
  const rum = readRumBottle(bottle);
  if (!rum) return 0;
  if (call.strongBrand && call.strongBrand === rum.strongBrand) return NAMED_RUM_FIT;

  if (call.strength === '151' || call.strength === 'overproof') {
    if (rum.strength === 'normal' || (call.strength === '151' && rum.strength !== '151')) return 0;
    if (rum.isAgricole !== call.isAgricole) return 0;
    const isStyleKnown = rum.color !== null || rum.origin !== null;
    // Black overproof is the Demerara style. A 151 from elsewhere works, but isn't as rich.
    const wanted = call.origin ?? (call.color === 'dark' ? 'guyana' : null);
    if (!isStyleKnown) return 1;
    // A 151 is far stronger than the 57% or so that plain "overproof" means
    if (call.strength === 'overproof' && rum.strength === '151' && call.color !== 'dark') return 1;
    if (wanted && DISTINCT_ORIGINS.has(wanted)) return rum.origin === wanted ? 3 : 1.5;
    if (wanted && rum.origin === wanted) return 3;
    // Demerara and Jamaican rum work where no island is named, but others are closer to plain rum
    return rum.origin && DISTINCT_ORIGINS.has(rum.origin) ? 2.25 : 2.5;
  }
  if (rum.strength !== 'normal') return 0;

  // Barbancourt is cane juice rum too, but close enough to pour as an aged rum
  if (rum.isAgricole && rum.origin !== 'haiti') {
    const isPlainRum = call.color === null && call.origin === null;
    if (!call.isAgricole) return isPlainRum ? 1 : 0;
  } else if (call.isAgricole) {
    return rum.origin === 'haiti' && call.color !== 'white' ? 1 : 0;
  }
  if (call.isAgricole) {
    if (call.color === null || rum.color === null) return 2;
    const isCallWhite = call.color === 'white';
    return isCallWhite === (rum.color === 'white') ? 3 : 0;
  }

  // White Demerara is light and neutral, so there any white rum will do
  const isOriginNeeded = call.origin !== null && DISTINCT_ORIGINS.has(call.origin) && !(call.origin === 'guyana' && call.color === 'white');
  if (isOriginNeeded && rum.origin !== call.origin) return 0;

  let score = rateColor(call, rum);
  if (score === 0) return 0;
  if (call.origin && rum.origin === call.origin) score += 0.5;
  // A funky or heavy rum still works where a recipe expects a neutral one, but comes later
  if (!(call.origin && rum.origin === call.origin)) {
    if (rum.origin === 'jamaica') score -= 1;
    if (rum.origin === 'haiti') score -= 0.25;
    if (rum.origin === 'guyana' && call.origin !== null) score -= 0.5;
  }
  if ((parseAbv(bottle.abv) ?? 0) >= 50) score -= 0.5;
  return Math.max(score, MIN_RUM_FIT);
}
