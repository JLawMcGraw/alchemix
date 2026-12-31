/** Long enough for a few flavors, short enough to compare bottles at a glance */
const MAX_LENGTH = 110;

/** The palate part of notes such as "Nose: …\nPalate: …\nFinish: …", with the text on the same line or below */
const PALATE = /(?:^|\n)\s*(?:palate|taste|body)\s*(?::|\n)\s*([^\n]+)/i;

/**
 * What a bottle tastes like, in one short line, or null when there are no notes
 *
 * @example
 * shortTastingNote('Nose: Oak\nPalate: Dark fruit, smoky tobacco\nFinish: Long') // 'Dark fruit, smoky tobacco'
 */
export function shortTastingNote(notes: string | null | undefined): string | null {
  const text = notes?.trim();
  if (!text) return null;
  const line = (PALATE.exec(text)?.[1] ?? text).replace(/\s+/g, ' ').trim().replace(/[.;,]$/, '');
  if (line.length <= MAX_LENGTH) return line;
  // Between two flavors if possible, or else between two words
  const start = line.slice(0, MAX_LENGTH);
  const lastBreak = Math.max(start.lastIndexOf(','), start.lastIndexOf(';'), start.lastIndexOf('. '));
  const end = lastBreak > MAX_LENGTH / 2 ? lastBreak : start.lastIndexOf(' ');
  return `${start.slice(0, end > 0 ? end : MAX_LENGTH)}…`;
}
