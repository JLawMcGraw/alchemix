/**
 * Ingredient Lines
 *
 * Turns pasted or imported text into one line per ingredient. Text from a book is often
 * wrapped in the middle of a note, and a break inside parentheses never starts a new ingredient:
 *
 *   1 ounce apricot liqueur (such as Rothman & Winter or Giffard
 *   Abricot du Roussillon)
 */

/** Tried in this order. The first one found outside parentheses separates the ingredients. */
const SEPARATORS = [';', '|', '\n', ','];

const tidy = (line: string): string => line.replace(/\s+/g, ' ').trim();

/** Splits on a separator, except inside parentheses. A "(" that never closes doesn't count. */
function splitOutsideNotes(text: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') {
      const end = text.indexOf(')', i);
      if (end > 0) i = end;
    } else if (text[i] === separator) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  return [...parts, text.slice(start)];
}

/**
 * Split one block of text into ingredients.
 *
 * @example
 * splitIngredients('2 oz rum; 1 oz lime juice') // ['2 oz rum', '1 oz lime juice']
 */
export function splitIngredients(text: string): string[] {
  for (const separator of SEPARATORS) {
    const parts = splitOutsideNotes(text, separator);
    if (parts.length > 1) return parts.map(tidy).filter(Boolean);
  }
  return [tidy(text)].filter(Boolean);
}

/**
 * Put back together ingredients whose note was broken over two lines.
 * Only joins when the next line closes the note, so a stray "(" can't swallow an ingredient.
 */
export function joinWrappedIngredients(lines: string[]): string[] {
  const joined: string[] = [];
  for (const line of lines) {
    const previous = joined[joined.length - 1];
    const isOpen = previous !== undefined && previous.lastIndexOf('(') > previous.lastIndexOf(')');
    const closes = line.includes(')') && !line.slice(0, line.indexOf(')')).includes('(');
    if (isOpen && closes) joined[joined.length - 1] = `${previous.trimEnd()} ${line.trimStart()}`;
    else joined.push(line);
  }
  return joined;
}
