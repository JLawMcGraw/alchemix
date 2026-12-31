const FRACTIONS: Record<string, number> = {
  '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8,
};

const NUMBER = String.raw`(?:\d+[ -]\d+\s*[/⁄]\s*\d+|\d+\s*[/⁄]\s*\d+|\d*\s?[½¼¾⅓⅔⅛⅜⅝⅞]|\d*\.\d+|\d+)`;
const UNIT = '(?:ml|cl|oz|ounces?|tsp|teaspoons?|tbsp|tablespoons?|cups?|drops?|dash(?:es)?)';
/** An amount or a range at the start: "1 1/2", "2 to 3". Not "151-proof" or "7-Up". */
const AMOUNT = new RegExp(String.raw`^(${NUMBER})(?:(\s*(?:-|–|to|or)\s*)(${NUMBER}))?(?!-?[a-z]*-?proof)(?=\s|$|${UNIT}\b)`, 'i');
/** The same amount in another unit: "30 ml (1 ounce)", "8 ounces (1 cup)". Not the size of a bottle. */
const CONVERSION = new RegExp(String.raw`^(\s*${UNIT}\s*\()(${NUMBER})(\s*${UNIT})(?=\))`, 'i');
/** The rest of an amount in two parts: "1 ounce plus 1 teaspoon" */
const SECOND_PART = new RegExp(String.raw`^(\s*${UNIT}\s*(?:plus|and|\+|&)\s*)(${NUMBER})(\s*${UNIT})(?![a-z])`, 'i');

function readNumber(text: string): number {
  const mixed = /^(\d+)[ -](\d+)\s*[/⁄]\s*(\d+)$/.exec(text);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = /^(\d+)\s*[/⁄]\s*(\d+)$/.exec(text);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const symbol = /^(\d*)\s?([½¼¾⅓⅔⅛⅜⅝⅞])$/.exec(text);
  if (symbol) return Number(symbol[1] || 0) + FRACTIONS[symbol[2]];
  return Number(text);
}

/** 1.5 becomes "1½". Amounts no measuring cup has are rounded to a decimal. */
export function formatAmount(value: number): string {
  const whole = Math.floor(value + 0.01);
  const rest = value - whole;
  if (Math.abs(rest) < 0.02) return String(whole);
  const match = Object.entries(FRACTIONS).find(([, amount]) => Math.abs(amount - rest) < 0.02);
  if (match) return `${whole || ''}${match[0]}`;
  return String(Number(value.toFixed(value < 1 ? 2 : 1)));
}

function pluralizeUnit(text: string, amount: number): string {
  if (amount <= 1) return text;
  return text
    .replace(/^(\s*)(ounce|teaspoon|tablespoon|barspoon|cup|drop|part|slice|sprig|wedge|piece)(?=\s|$)/i, '$1$2s')
    .replace(/^(\s*)(dash|pinch|splash)(?=\s|$)/i, '$1$2es');
}

export interface ScaledIngredient {
  /** Empty when the line has no amount */
  amount: string;
  rest: string;
}

/**
 * An ingredient line for a larger or smaller batch, split so that the amount can stand out.
 *
 * @example
 * scaleIngredient('1½ ounces gin', 2) // { amount: '3', rest: 'ounces gin' }
 */
export function scaleIngredient(ingredient: string, factor: number): ScaledIngredient {
  const text = ingredient.trim().replace(/^\*+\s*/, '');
  const match = AMOUNT.exec(text);
  if (!match) {
    // "Dash Angostura bitters" is one dash
    const single = /^(dash|pinch|splash|drop) /i.exec(text);
    if (!single || factor === 1) return { amount: '', rest: text };
    return { amount: formatAmount(factor), rest: pluralizeUnit(text.charAt(0).toLowerCase() + text.slice(1), factor) };
  }

  const low = readNumber(match[1]) * factor;
  const high = match[3] ? readNumber(match[3]) * factor : null;
  const scalePart = (_all: string, before: string, amount: string, unit: string): string => {
    const scaled = readNumber(amount) * factor;
    return before + formatAmount(scaled) + pluralizeUnit(unit, scaled);
  };
  const rest = text.slice(match[0].length).replace(CONVERSION, scalePart).replace(SECOND_PART, scalePart);
  return {
    amount: high === null ? formatAmount(low) : `${formatAmount(low)}${match[2]}${formatAmount(high)}`,
    rest: pluralizeUnit(rest, high ?? low).trim(),
  };
}

/** Long enough to have been broken by the width of a page */
const WRAPPED_LINE = 45;

/** Puts sentences back together that a book broke over several lines */
function joinWrappedLines(text: string): string {
  return text.split(/\r?\n/).reduce((joined, line) => {
    const last = joined.slice(joined.lastIndexOf('\n') + 1).trimEnd();
    const next = line.trim();
    const isOpen = last !== '' && !/[.!?:]["')\u201d]?$/.test(last);
    const continues = /^\p{Ll}/u.test(next) || (last.length >= WRAPPED_LINE && /^\p{Lu}\p{Ll}/u.test(next));
    return isOpen && continues ? `${joined.trimEnd()} ${next}` : `${joined}\n${line}`;
  }, '');
}

/** The steps of a method, one sentence or line each. Decimals and "oz." don't end a step. */
export function splitSteps(instructions: string | null | undefined): string[] {
  const text = joinWrappedLines(instructions ?? '');
  return text
    .split(/\n+|(?<=[a-z)]{3}[.!])\s+(?=[A-Z])/)
    .map((step) => step.replace(/^\s*(?:step\s*)?\d+[.):]\s*/i, '').trim())
    .filter(Boolean);
}
