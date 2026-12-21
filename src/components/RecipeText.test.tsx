import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Recipe } from '@/types';
import { RecipeText } from './RecipeText';

const recipes = [
  { id: 1, name: "Bee's Knees", ingredients: [] },
  { id: 2, name: 'Daiquiri', ingredients: [] },
] as unknown as Recipe[];

function show(text: string) {
  const onRecipeClick = vi.fn();
  const { container } = render(<RecipeText text={text} recipes={recipes} onRecipeClick={onRecipeClick} />);
  return { container, onRecipeClick };
}

describe('RecipeText', () => {
  it('links bold recipe names, whatever the apostrophe or case', () => {
    const { onRecipeClick } = show('Try a **bee’s knees** tonight.');
    fireEvent.click(screen.getByRole('button', { name: 'bee’s knees' }));
    expect(onRecipeClick).toHaveBeenCalledWith(recipes[0]);
  });

  it('leaves unknown bold names and plain mentions unlinked', () => {
    show('**Hemingway Daiquiri** is a twist on the Daiquiri.');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Hemingway Daiquiri').tagName).toBe('STRONG');
  });

  it('hides an unfinished marker while a reply is streaming', () => {
    expect(show('How about a **Daiq').container.textContent).toBe('How about a Daiq');
  });

  it('shows HTML as text', () => {
    const { container } = show('<img src=x onerror=alert(1)>');
    expect(container.querySelector('img')).toBeNull();
  });
});
