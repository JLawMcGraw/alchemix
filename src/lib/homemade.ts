import type { HomemadeIngredient } from '@/types';

/**
 * Homemade ingredients
 *
 * A recipe's instructions can start with what to make ahead. It's kept as plain text, so the
 * editor, exports, emails and the bartender need to know nothing about it:
 *
 *   Make ahead:
 *   Honey syrup: Stir equal parts honey and hot water.
 *
 *   Method:
 *   Shake with ice and strain.
 */

const SECTIONS = /^\s*Make ahead:[ \t]*\r?\n([\s\S]*?)\r?\n\s*Method:[ \t]*(?:\r?\n|$)([\s\S]*)$/i;
/** As much as a recipe can hold */
export const MAX_INSTRUCTIONS = 2000;

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

export function joinInstructions(homemade: HomemadeIngredient[], method: string): string {
  const lines = homemade
    .map(({ name, instructions }) => [oneLine(name).replace(/:/g, ''), oneLine(instructions)])
    .filter(([name, instructions]) => name && instructions)
    .map(([name, instructions]) => `${name}: ${instructions}`);
  return lines.length > 0 ? `Make ahead:\n${lines.join('\n')}\n\nMethod:\n${method.trim()}`.trim() : method.trim();
}

export function splitInstructions(text: string | null | undefined): { homemade: HomemadeIngredient[]; method: string } {
  const sections = SECTIONS.exec(text ?? '');
  if (!sections) return { homemade: [], method: text ?? '' };
  const homemade = sections[1]
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const [, name, instructions] = /^([^:]+):\s*(.*)$/.exec(line.trim()) ?? [];
      return name ? { name, instructions } : { name: '', instructions: line.trim() };
    });
  return { homemade, method: sections[2].trim() };
}
