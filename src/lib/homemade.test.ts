import { describe, expect, it } from 'vitest';
import { joinInstructions, splitInstructions } from './homemade';

const syrup = { name: 'Honey syrup', instructions: 'Stir honey into hot water: equal parts.' };

describe('homemade ingredients in the instructions', () => {
  it('come back as they were saved', () => {
    const fig = { name: 'Fig-infused rum', instructions: 'Steep for a day.' };
    const text = joinInstructions([syrup, fig], 'Shake.\nStrain.');
    expect(splitInstructions(text)).toEqual({ homemade: [syrup, fig], method: 'Shake.\nStrain.' });
    expect(splitInstructions(text.replace(/\n/g, '\r\n')).homemade).toEqual([syrup, fig]);
  });

  it('survive without a method, and leave out unfinished ones', () => {
    expect(splitInstructions(joinInstructions([syrup], ''))).toEqual({ homemade: [syrup], method: '' });
    expect(joinInstructions([{ name: 'Syrup', instructions: ' ' }], 'Stir.')).toBe('Stir.');
  });

  it('leaves other recipes alone', () => {
    const text = 'Make ahead if you like. Shake.\n\nMethod: dry shake.';
    expect(splitInstructions(text)).toEqual({ homemade: [], method: text });
    expect(splitInstructions(null)).toEqual({ homemade: [], method: '' });
  });
});
