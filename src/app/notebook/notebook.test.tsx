import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui';
import { useStore } from '@/lib/store';
import type { DrinkReadiness, Recipe } from '@/types';
import NotebookPage from './page';

vi.mock('@/hooks/useAuthGuard', () => ({ useAuthGuard: () => ({ isValidating: false, isAuthenticated: true }) }));
vi.mock('@/lib/api', () => ({ notebookApi: { get: vi.fn().mockResolvedValue({ log: [], experiments: [] }) } }));

const recipes: Recipe[] = [
  { id: 1, name: 'Negroni', ingredients: ['1 oz Gin'] },
  { id: 2, name: 'Negroni Syrup', ingredients: ['1 cup Sugar'] },
];

const search = (readiness: DrinkReadiness[] | null) => {
  const load = vi.fn().mockResolvedValue(undefined);
  useStore.setState({
    recipes, readiness, collections: [], favorites: [],
    fetchRecipes: load, fetchCollections: load, fetchFavorites: load, fetchShoppingList: load,
  } as never);
  render(<ToastProvider><NotebookPage /></ToastProvider>);
  fireEvent.change(screen.getByLabelText('Find a drink'), { target: { value: 'negroni' } });
};

describe('Notebook search', () => {
  it('finds drinks before the shopping list has loaded, or when it fails to', async () => {
    search(null);
    expect(await screen.findByRole('button', { name: /^Negroni\s*two bottles/ })).toBeInTheDocument();
  });

  it('leaves out syrups once it knows which those are', async () => {
    search([{ id: 1, name: 'Negroni', readiness: 'ready', missing: [] } as unknown as DrinkReadiness]);
    expect(await screen.findByRole('button', { name: /^Negroni\s*two bottles/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Syrup/ })).not.toBeInTheDocument();
  });
});
