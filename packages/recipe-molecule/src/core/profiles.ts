/**
 * Ingredient Profiles
 *
 * How strong, sweet, sour and bitter each ingredient is. `balance.ts` adds them up.
 *
 * Published values come from these sources. The rest are typical values for that kind of
 * bottle, because few producers state them.
 * - Syrups: Difford's Guide, "Degree of sweetness (brix)". 1:1 is 48-50 brix, 2:1 is 65 (855 g/L)
 * - Aperol, Cointreau, Ferrand Dry Curaçao: "residual sugar" on their Difford's Guide pages
 * - Juice sugar: 19 CFR 151.91 (average brix), less the acid
 * - Juice acid: the ranges in Hanna Instruments' HI84532 titrator guide. Lime and lemon: 5-6%
 * - Vermouth: 100-150 g/L for sweet, 80-100 for blanc, about 30 for dry
 */

import { essence } from './classifier';
import type { ClassifiedIngredient, IngredientType } from './types';

export interface IngredientProfile {
  /** Alcohol by volume (%) */
  abv: number;
  /** Grams in 100 ml */
  sugar: number;
  /** Grams in 100 ml */
  acid: number;
  /** Strength of the bitterness, where Campari is 1. A judgment, as it has no common measure. */
  bitter: number;
  /** Nothing matched the name, so these are the values for its type */
  isEstimate: boolean;
}

/** Name, ABV, sugar, acid, bitterness. The first match decides, so specific names go first. */
type Row = [name: RegExp, abv: number, sugar: number, acid?: number, bitter?: number];

const ACIDS: Row[] = [
  [/\bbeer\b|radler/, 2.5, 5, 0.3],
  [/soda|\bting\b|pompelmo|lemon lime/, 0, 10, 0.3],
  [/lea(f|ves)\b|\b(disc|coin|chip|crescent|chunk|rinds?)\b/, 0, 0],
  [/cordial|rose's/, 0, 45, 2.5],
  [/donn?'s mix/, 0, 26, 1.1], // 2 parts grapefruit juice, 1 part cinnamon syrup
  [/passion ?fruit/, 0, 11, 3],
  [/grapefruit/, 0, 9, 1.6],
  [/pineapple/, 0, 13.5, 1.1],
  [/cranberry/, 0, 11, 0.8], // The sweetened kind, which recipes mean
  [/pomegranate/, 0, 13, 1.2],
  [/granny smith/, 0, 10, 0.9],
  [/apple/, 0, 11, 0.5],
  [/\bgrape\b/, 0, 15, 0.6],
  [/watermelon|cantaloupe|melon/, 0, 7, 0.1],
  [/lychee/, 0, 14, 0.3],
  [/ginger/, 0, 2, 0.2],
  [/tamarind/, 0, 12, 1.5],
  [/orange(?! lime)|tangerine|clementine/, 0, 11, 1],
  [/\blimes?\b/, 0, 1.7, 5.5],
  [/lemon curd/, 0, 40, 2],
  [/\blemons?\b/, 0, 2.5, 5.5],
  [/yuzu|[ck]alamansi/, 0, 2, 5],
  [/verjus/, 0, 1, 2],
  [/shrub/, 0, 30, 2],
  [/balsamic/, 0, 15, 6],
  [/vinegar/, 0, 0, 5],
  [/sour mix/, 0, 25, 2.5],
  [/phosphate/, 0, 0, 5],
];

const SWEETS: Row[] = [
  [/\brim\b|slices?\b|foam/, 0, 0],
  [/cream of coconut|coco (lopez|real)/, 0, 65],
  [/donn?'s spices/, 11, 45], // Vanilla syrup and allspice liqueur
  [/falernum/, 5, 50, 0.3],
  [/passion fruit honey/, 0, 50, 1.2],
  [/honey cream/, 0, 50],
  [/acacia honey syrup/, 0, 78], // 2:1 in Death & Co.
  [/honey (syrup|mix)|honey ginger/, 0, 58],
  [/honey/, 0, 117],
  [/gastrique/, 0, 50, 3],
  [/agave syrup/, 0, 75],
  [/agave/, 0, 104],
  [/maple/, 0, 88],
  [/pomegranate molasses/, 0, 70, 6],
  [/molasses/, 0, 95],
  [/grenadine|pomegranate syrup/, 0, 65, 0.8],
  [/orgeat|horchata/, 0, 60],
  [/passion ?fruit syrup/, 0, 50, 1.5],
  [/passion ?fruit/, 0, 11, 2.8],
  [/nectar/, 0, 13, 0.3],
  [/pumpkin|pepper puree/, 0, 4],
  [/[ck]alamansi/, 0, 2, 5],
  [/puree/, 0, 12, 0.8],
  [/\b(jam|jelly|marmalade|preserves)\b/, 0, 65, 1],
  [/2:1|\brich\b|cane (sugar )?syrup|sugarcane syrup|demerara|gomme|gum syrup|sc (cinnamon|vanilla)/, 0, 85.5],
  [/caramel|chocolate syrup/, 0, 75],
  [/cordial/, 0, 50, 1],
  [/(raspberry|strawberry|blueberry|cherry|hibiscus|scarlet).*syrup/, 0, 60, 0.5],
  [/syrup/, 0, 60],
  [/sugar/, 0, 85],
];

const LIQUEURS: Row[] = [
  [/green chartreuse/, 55, 25],
  [/chartreuse/, 43, 31],
  [/genepy/, 45, 10],
  [/cointreau/, 40, 22.8],
  [/(ferrand|dry).*curacao/, 40, 18],
  [/grand marnier|mandarine? napoleon|solerno|combier(?!.*pamplemousse)/, 40, 25],
  [/shrubb/, 40, 20],
  [/curacao|triple sec|orange liqueur|parfait amour/, 30, 30],
  [/drambuie|benedictine|b&b/, 40, 30],
  [/maraschino/, 32, 35],
  [/falernum/, 11, 40, 0.3],
  [/allspice|pimento/, 22.5, 25],
  [/cherry heering|heering/, 24, 30],
  [/st\.? germain|elderflower/, 20, 25],
  [/cassis|black ?currant/, 18, 45, 1],
  [/menthe|mint/, 24, 40],
  [/cacao|chocolate/, 24, 35],
  [/violette|yvette/, 20, 30],
  [/pamplemousse/, 18, 28, 0.3],
  [/mure|framboise|fraise|peche|berry|chambord/, 18, 35, 0.4],
  [/banana|banane/, 25, 35],
  [/licor 43|vanilla/, 31, 33],
  [/ristretto|coffee|espresso|kahlua|tia maria|mr black/, 23, 35, 0, 0.3],
  [/galliano|strega|sambuca|anisette/, 40, 28],
  [/amaretto|disaronno|frangelico|nocino|macadamia/, 26, 30],
  [/pacharan|sloe/, 26, 20, 0.3],
  [/barenjager/, 35, 40],
  [/coconut|malibu/, 25, 25],
  [/canton|ginger/, 28, 25],
  [/punsch/, 26, 30],
  [/zirbenz|pine/, 35, 15],
  [/kummel/, 38, 25],
  [/limoncello/, 28, 28],
  [/cream/, 17, 20],
  [/southern comfort/, 35, 10],
  [/midori|melon/, 20, 30],
  [/schnapps|apricot|peach|pear|cherry|passion fruit|brandy/, 24, 25],
  [/hibiscus|rose hip|sage/, 25, 25],
];

const WINES: Row[] = [
  [/champagne|prosecco|\bcava\b|cremant|\bsekt\b|sparkling/, 12, 1, 0.6],
  [/sauternes/, 13, 12, 0.6],
  [/pedro xim|\bpx\b|moscatel/, 17, 38, 0.4],
  [/east india|cream sherry/, 18, 12, 0.4],
  [/sherry|\bfino\b|manzanilla|amontillado|oloroso|palo cortado/, 18, 0.5, 0.4],
  [/malmsey|bual/, 19, 10, 0.6],
  [/madeira|sercial|verdelho|rainwater|marsala/, 18, 6, 0.6],
  [/\bport\b/, 20, 10, 0.4],
  [/pineau/, 17, 12, 0.5],
  [/punt e mes/, 16, 14, 0.5, 0.4],
  [/bonal|byrrh|dubonnet|quinquina/, 16, 15, 0.5, 0.2],
  [/cocchi americano|americano bianco/, 16.5, 10, 0.5, 0.2],
  [/lillet/, 17, 9, 0.5, 0.1],
  [/\bdry\b.*vermouth|vermouth.*\bdry\b|noilly|french vermouth/, 17.5, 3, 0.5],
  [/blanc\b.*vermouth|vermouth.*blanc\b|bianc[oa]/, 16, 9, 0.5],
  [/vermouth|carpano|antica|cocchi|cinzano|rosso/, 16.5, 14, 0.5, 0.1],
  [/ginger wine/, 13, 20, 0.5],
  [/wine|chardonnay|sauvignon|riesling|pinot|rioja|\brose\b/, 13, 0.3, 0.6],
];

const BITTERS: Row[] = [
  [/campari/, 24, 25, 0, 1],
  [/aperol|aperitivo/, 11, 23.4, 0, 0.4],
  [/cynar/, 16.5, 20, 0, 0.8],
  [/fernet/, 39, 8, 0, 1.5],
  [/gran classico|cappelletti|contratto|luxardo bitter/, 25, 22, 0, 0.9],
  [/suze|salers|gentiane/, 18, 18, 0, 1],
  [/nonino|montenegro|meletti/, 30, 18, 0, 0.4],
  [/cardamaro/, 17, 14, 0.3, 0.3],
  [/becherovka/, 38, 10, 0, 0.4],
  [/jagermeister|underberg|unicum|zwack/, 38, 12, 0, 0.8],
  [/amaro|averna|ramazz?otti|lucano|nardini|braulio|sfumato|zucca|\bamer\b/, 29, 20, 0, 0.6],
  [/herbstura/, 45, 2, 0, 1.5],
  [/orange bitters|(grapefruit|cherry|lavender|apple|celery).*bitters/, 45, 2, 0, 1.5],
  [/bitters?\b|angostura|peychaud/, 45, 4, 0, 3],
  [/espresso/, 0, 0, 0, 0.6],
  [/coffee|cold brew/, 0, 0, 0, 0.3],
];

const MIXERS: Row[] = [
  [/root beer|ginger (beer|ale)/, 0, 9],
  [/spruce beer/, 0, 0],
  [/cider/, 5, 3, 0.5],
  [/stout|porter|\bipa\b/, 6, 1, 0, 0.2],
  [/beer|lager|\bale\b|pilsner|hefeweizen/, 5, 1, 0, 0.1],
  [/tonic/, 0, 9, 0.3, 0.1],
  [/lemonade|sprite|7up|seven up/, 0, 10, 0.4],
  [/cola|\bcoke\b|pepsi|dr pepper|cream soda|(guava|pineapple|tamarind|hibiscus) soda|jarritos|bundaberg/, 0, 10.6],
  [/chai/, 0, 8],
  [/coconut water/, 0, 4],
  [/juice|clamato|v8/, 0, 3, 0.3],
  [/water|soda|seltzer|sparkling|\btea\b|mate|ice/, 0, 0],
];

const DAIRY: Row[] = [
  [/(lopez|sc) coconut cream/, 0, 60], // Both are sweetened
  [/condensed/, 0, 70],
  [/ice cream/, 0, 15],
  [/(apple|pumpkin) butter/, 0, 40, 0.4],
  [/butter/, 0, 0],
  [/honey.*cream/, 0, 10],
  [/cream|milk|half|yogurt|kefir/, 0, 4],
];

const SPIRITS: Row[] = [
  [/absinthe/, 65, 0],
  [/everclear/, 75.5, 0],
  [/stroh/, 80, 0],
  [/navy strength|smith & cross/, 57, 0],
  [/overproof/, 63, 0],
  [/arrack/, 50, 0],
  [/bonded|bottled in bond/, 50, 0],
  [/coconut rum/, 21, 20],
  [/\bsake\b/, 15, 3],
  [/soju|shochu/, 20, 0],
  [/pastis|ricard|herbsaint/, 45, 2],
  // Spirits are at least 40% in the US, and most bottles are close to it
  [/./, 40, 0],
];

const ROWS: Partial<Record<IngredientType, Row[]>> = {
  spirit: SPIRITS,
  accent: SPIRITS,
  acid: ACIDS,
  sweet: SWEETS,
  liqueur: LIQUEURS,
  wine: WINES,
  bitter: BITTERS,
  dilution: MIXERS,
  dairy: DAIRY,
};

/** For names that no row knows */
const TYPICAL: Partial<Record<IngredientType, Omit<IngredientProfile, 'isEstimate'>>> = {
  acid: { abv: 0, sugar: 8, acid: 1, bitter: 0 },
  sweet: { abv: 0, sugar: 60, acid: 0, bitter: 0 },
  liqueur: { abv: 25, sugar: 28, acid: 0, bitter: 0 },
  wine: { abv: 15, sugar: 5, acid: 0.5, bitter: 0 },
  bitter: { abv: 30, sugar: 15, acid: 0, bitter: 0.7 },
};

const NOTHING: IngredientProfile = { abv: 0, sugar: 0, acid: 0, bitter: 0, isEstimate: false };

/** The strength in a name such as "Lemon Hart 151" or "100-proof rye" */
function namedAbv(name: string): number | null {
  const proof = name.match(/\b(\d{2,3}(?:\.\d+)?) proof\b/) ?? name.match(/\b(1[0-5]\d)\b(?! years?\b)/);
  return proof ? Number(proof[1]) / 2 : null;
}

/**
 * Look up how strong, sweet, sour and bitter an ingredient is.
 *
 * @example
 * getIngredientProfile(classifyIngredient(parseIngredient('1 oz Campari')))
 * // { abv: 24, sugar: 25, acid: 0, bitter: 1, isEstimate: false }
 */
export function getIngredientProfile(ingredient: ClassifiedIngredient): IngredientProfile {
  const { type, raw, name } = ingredient;
  const rows = ROWS[type];
  if (!rows) return NOTHING;

  // From the whole line, as the parser takes "dry" out of the name of a vermouth
  const line = essence(raw);
  const row = rows.find(([pattern]) => pattern.test(line));
  if (!row) return TYPICAL[type] ? { ...TYPICAL[type], isEstimate: true } : NOTHING;

  const [, abv, sugar, acid = 0, bitter = 0] = row;
  const isSpirit = type === 'spirit' || type === 'accent';
  return { abv: (isSpirit ? namedAbv(essence(name)) : null) ?? abv, sugar, acid, bitter, isEstimate: false };
}
