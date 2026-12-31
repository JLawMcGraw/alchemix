/**
 * Recipe Balance
 *
 * How much of a drink is spirit, bitter, sweet and acid. Wine and liqueurs are partly
 * spirit and partly sweet, so they count toward both.
 */

import { classifyIngredient } from './classifier';
import { parseIngredient, toOunces } from './parser';

export interface Balance {
  spirit: number;
  bitter: number;
  sweet: number;
  acid: number;
}

/**
 * What an ounce adds, as ounces of 80-proof spirit and of simple syrup.
 * Typical values for each kind, from its usual strength and sugar. The first match decides.
 */
const WINE_SHARES: [RegExp, number, number][] = [
  [/champagne|prosecco|\bcava\b|sparkling|sauvignon|chardonnay|(red|white) wine/, 0.3, 0],
  [/cream sherry|pedro xim|\bpx\b|moscatel/, 0.45, 0.5],
  [/sherry|\bfino\b|manzanilla|amontillado|oloroso|palo cortado/, 0.45, 0],
  [/madeira|sercial|verdelho|bual|malmsey|marsala/, 0.5, 0.1],
  [/\bport\b|pineau/, 0.5, 0.2],
  [/\bdry\b.*vermouth|vermouth.*\bdry\b|noilly|french vermouth/, 0.45, 0.05],
  [/blanc|bianco|lillet|americano/, 0.4, 0.2],
  [/vermouth|carpano|antica|punt e mes|dubonnet|cocchi|cinzano|byrrh|bonal|quinquina|ginger wine/, 0.4, 0.25],
  [/./, 0.3, 0], // Other table wine
];

const LIQUEUR_SHARES: [RegExp, number, number][] = [
  [/chartreuse|genepy|génépy/, 1, 0.25],
  [/cointreau|triple sec|cura[cç]ao|combier|grand marnier|shrubb|drambuie|b[eé]n[eé]dictine|b&b/, 0.95, 0.4],
  [/maraschino|luxardo/, 0.8, 0.6],
  [/falernum/, 0.3, 0.7],
  [/cr[eè]me|cassis|chambord|baileys/, 0.5, 0.7],
  [/sloe gin/, 0.7, 0.4],
  [/./, 0.6, 0.5],
];

/** What clings to the glass after a rinse (oz) */
const RINSE_OZ = 0.06;

/**
 * Add up a recipe's spirit, bitter, sweet and acid in ounces.
 *
 * @example
 * getBalance(['2 oz rye', '1 oz sweet vermouth']) // { spirit: 2.4, sweet: 0.25, bitter: 0, acid: 0 }
 */
export function getBalance(ingredients: string[]): Balance {
  const balance: Balance = { spirit: 0, bitter: 0, sweet: 0, acid: 0 };

  for (const ingredient of ingredients) {
    const { type, amount, unit, raw } = classifyIngredient(parseIngredient(ingredient));
    const volume = toOunces(amount, unit);

    if (type === 'accent') {
      balance.spirit += amount === null ? RINSE_OZ : volume;
    } else if (type === 'wine' || type === 'liqueur') {
      const shares = type === 'wine' ? WINE_SHARES : LIQUEUR_SHARES;
      const [, spirit, sweet] = shares.find(([name]) => name.test(raw.toLowerCase()))!;
      balance.spirit += volume * spirit;
      balance.sweet += volume * sweet;
    } else if (type === 'spirit' || type === 'bitter' || type === 'sweet' || type === 'acid') {
      balance[type] += volume;
    }
  }

  return balance;
}
