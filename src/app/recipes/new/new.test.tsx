import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui';
import { aiApi, collectionsApi, notebookApi, recipeApi } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { InventoryItem, Recipe } from '@/types';
import NewDrinkPage from './page';

const navigation = vi.hoisted(() => ({ query: '', push: vi.fn(), replace: vi.fn() }));
const router = vi.hoisted(() => ({ push: navigation.push, replace: navigation.replace }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => router,
}));
vi.mock('@/hooks/useAuthGuard', () => ({ useAuthGuard: () => ({ isValidating: false, isAuthenticated: true }) }));
vi.mock('@/lib/api', () => ({
  aiApi: { designDrink: vi.fn() },
  notebookApi: { get: vi.fn() },
  authApi: {},
  recipeApi: { getAll: vi.fn(), add: vi.fn() },
  collectionsApi: { getAll: vi.fn(), add: vi.fn() },
  inventoryApi: { getAll: vi.fn() },
  glassesApi: { getAll: vi.fn().mockResolvedValue([]) },
  shoppingListApi: { getSmart: vi.fn().mockRejectedValue(new Error('unused')) },
}));

const DAIQUIRIS: Recipe[] = Array.from({ length: 10 }, (_, i) => ({
  id: i + 1,
  name: `Daiquiri ${i}`,
  ingredients: ['2 oz Rum', '1 oz Lime juice', `${0.6 + i * 0.05} oz Simple syrup`],
  instructions: 'Shake.',
}));

const open = async (query = '') => {
  navigation.query = query;
  render(<ToastProvider><NewDrinkPage /></ToastProvider>);
  await screen.findByRole('heading', { name: 'Create a Drink' });
};
const drink = () => within(screen.getByRole('form', { name: 'Your drink' }));
const add = async (name: string) => {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name }));
};

describe('Create a Drink', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    const { inventoryApi } = await import('@/lib/api');
    vi.mocked(inventoryApi.getAll).mockResolvedValue({
      items: [{ id: 1, name: 'Hamilton 151', type: 'Rum', abv: '75.5%', stock_number: 1 } as InventoryItem],
      pagination: undefined,
    } as never);
    vi.mocked(recipeApi.getAll).mockResolvedValue({ recipes: DAIQUIRIS, pagination: {} } as never);
    vi.mocked(recipeApi.add).mockImplementation(async (recipe) => ({ ...recipe, id: 99 }));
    vi.mocked(collectionsApi.getAll).mockResolvedValue([]);
    vi.mocked(collectionsApi.add).mockImplementation(async (collection) => ({ ...collection, id: 7 }));
    useStore.setState({ recipes: [], collections: [], inventoryItems: [], inventoryComplete: false });
  });

  it('compares the drink with similar recipes as it changes', async () => {
    await open();
    await waitFor(() => expect(useStore.getState().recipes).toHaveLength(10));
    await add('Rum');
    await add('Lime');
    await add('Simple Syrup');
    expect(await drink().findByText(/Compared with 10 similar drinks/)).toBeInTheDocument();

    for (let i = 0; i < 4; i++) fireEvent.click(drink().getByRole('button', { name: 'More Lime juice' }));
    expect(drink().getByText('More sour than 10 of 10')).toBeInTheDocument();
  });

  it('does not say there is nothing to compare with before it has looked', async () => {
    localStorage.setItem('alchemix-drink-draft', JSON.stringify({ lines: ['Rum', 'Lime juice'].map((name, id) => ({ id, name, amount: 1, unit: 'oz' })) }));
    let isEarly = false;
    const observer = new MutationObserver(() => { isEarly ||= document.body.textContent?.includes('Too few similar') ?? false; });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    await open();
    expect(await drink().findByText(/Compared with 10 similar drinks/)).toBeInTheDocument();
    observer.disconnect();
    expect(isEarly).toBe(false);
  });

  it('uses the strength of the only bottle', async () => {
    await open();
    await waitFor(() => expect(useStore.getState().inventoryItems).toHaveLength(1));
    await add('Rum');
    expect(drink().getByText(/76% alcohol/)).toBeInTheDocument();
    fireEvent.change(drink().getByLabelText('Bottle for Rum'), { target: { value: '' } });
    expect(drink().getByText(/40% alcohol/)).toBeInTheDocument();
  });

  it('saves to My Creations, making the collection the first time', async () => {
    await open();
    await add('Gin');
    await add('Lemon');
    fireEvent.change(drink().getByLabelText('Name'), { target: { value: 'Test Sour' } });
    fireEvent.click(drink().getByRole('button', { name: 'Save to My Creations' }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/recipes?collection=7'));
    expect(collectionsApi.add).toHaveBeenCalledWith(expect.objectContaining({ name: 'My Creations' }));
    expect(recipeApi.add).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Test Sour', ingredients: ['2 oz Gin', '¾ oz Lemon juice'], collection_id: 7 })
    );
  });

  it('keeps the drink when saving fails', async () => {
    vi.mocked(recipeApi.add).mockRejectedValue(new Error('Server down'));
    await open();
    await add('Gin');
    fireEvent.change(drink().getByLabelText('Name'), { target: { value: 'Test' } });
    fireEvent.click(drink().getByRole('button', { name: 'Save to My Creations' }));
    expect(await screen.findByText('Server down')).toBeInTheDocument();
    expect(drink().getByDisplayValue('Gin')).toBeInTheDocument();
  });

  it('starts from a recipe', async () => {
    await open('from=3');
    expect(await screen.findByDisplayValue('Lime juice')).toBeInTheDocument();
    expect(drink().getByLabelText('Instructions')).toHaveValue('Shake.');
    expect(drink().getByLabelText('Name')).toHaveValue('');
  });

  describe('asking the bartender', () => {
    const designed = {
      reply: 'Rum does the talking.',
      name: 'Night Shift',
      glass: 'Coupe',
      homemade: [{ name: 'Lime cordial', instructions: 'Simmer lime peel and sugar.' }],
      instructions: 'Shake and strain.',
      ingredients: [
        { name: 'Overproof rum', amount: 1.5, unit: 'oz' as const, bottle: 'hamilton 151', abv: 75.5, range: { from: 1, to: 1.75 } },
        { name: 'Amaro', amount: 0.5, unit: 'oz' as const, bottle: 'Amaro delle Sirene', abv: 29, range: null },
        { name: 'Lime juice', amount: 0.75, unit: 'oz' as const, bottle: '', abv: null, range: null },
        { name: 'Lime wheel', amount: null, unit: '' as const, bottle: '', abv: null, range: null },
      ],
    };
    const ask = (text: string) => {
      fireEvent.change(screen.getByLabelText('What would you like?'), { target: { value: text } });
      fireEvent.click(screen.getByRole('button', { name: /^(Create|Ask)$/ }));
    };

    it('fills in the drink with your own bottles, and can take it back', async () => {
      vi.mocked(aiApi.designDrink).mockResolvedValue(designed);
      await open();
      await waitFor(() => expect(useStore.getState().inventoryItems).toHaveLength(1));
      await add('Gin');
      ask('something with rum');

      expect(await screen.findByText(/Rum does the talking/)).toBeInTheDocument();
      expect(aiApi.designDrink).toHaveBeenCalledWith('something with rum', expect.objectContaining({ ingredients: ['2 oz Gin'] }), false);
      expect(drink().getByLabelText('Name')).toHaveValue('Night Shift');
      expect(drink().getByLabelText('How to make Lime cordial')).toHaveValue('Simmer lime peel and sugar.');
      expect(drink().getByLabelText('Bottle for Overproof rum')).toHaveValue('Hamilton 151');
      expect(drink().getByText('Works from 1 to 1¾ oz')).toBeInTheDocument();
      expect(drink().getByLabelText('Bottle for Amaro')).toHaveValue('Amaro delle Sirene');
      expect(drink().getAllByText('Not in your bar')).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(drink().getByDisplayValue('Gin')).toBeInTheDocument();
      expect(drink().queryByDisplayValue('Lime juice')).not.toBeInTheDocument();
    });

    it('only answers when the drink stays the same, and offers no undo', async () => {
      vi.mocked(aiApi.designDrink).mockResolvedValue({
        reply: 'It is fine.', name: '', glass: '', homemade: [], instructions: '', ingredients: [{ name: 'Gin', amount: 2, unit: 'oz', bottle: '', abv: null, range: null }],
      });
      await open();
      await add('Gin');
      ask('is this balanced?');
      expect(await screen.findByText(/It is fine/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    });

    it('keeps the drink and the request when it fails', async () => {
      vi.mocked(aiApi.designDrink).mockRejectedValue(new Error('The bartender is swamped right now.'));
      await open();
      await add('Gin');
      ask('less sweet');
      expect(await screen.findByText('The bartender is swamped right now.')).toBeInTheDocument();
      expect(screen.getByLabelText('What would you like?')).toHaveValue('less sweet');
      expect(drink().getByDisplayValue('Gin')).toBeInTheDocument();
    });
  });

  describe('a new version', () => {
    const own: Recipe = {
      id: 50, name: 'Night Shift', collection_id: 7, ingredients: ['1½ oz Rum (Hamilton 151)', '½ oz Amaro (Amaro delle Sirene)', '½ oz Honey syrup', '1 Egg white (pasteurized)'],
      instructions: 'Make ahead:\nHoney syrup: Stir honey and water.\n\nMethod:\nShake.',
    };
    const entry = { id: 1, recipe_id: 50, recipe_name: 'Night Shift', rating: 2 as const, bottles: [] };
    beforeEach(() => {
      vi.mocked(recipeApi.getAll).mockResolvedValue({ recipes: [...DAIQUIRIS, own], pagination: {} } as never);
      vi.mocked(notebookApi.get).mockResolvedValue({
        log: [
          { ...entry, note: 'Too sweet', made_at: '2026-12-01' },
          { ...entry, id: 2, note: 'Lost the rum', made_at: '2026-12-20' },
          { ...entry, id: 3, recipe_id: 1, note: 'Other drink', made_at: '2026-12-30' },
        ],
        experiments: [],
      });
    });

    it('opens with the next name, the bottles and the newest note, and saves beside the first', async () => {
      await open('version=50');
      expect(await screen.findByDisplayValue('Lost the rum')).toBe(screen.getByLabelText('What would you like?'));
      expect(drink().getByLabelText('Name')).toHaveValue('Night Shift v2');
      expect(drink().getByLabelText('Bottle for Rum')).toHaveValue('Hamilton 151');
      expect(drink().getByLabelText('Bottle for Amaro')).toHaveValue('Amaro delle Sirene');
      expect(drink().getByDisplayValue('Egg white (pasteurized)')).toBeInTheDocument();
      expect(drink().getByLabelText('Instructions')).toHaveValue('Shake.');
      fireEvent.change(drink().getByLabelText('How to make Honey syrup'), { target: { value: 'Use less water.' } });
      fireEvent.click(drink().getByRole('button', { name: 'Save to My Creations' }));
      await waitFor(() => expect(recipeApi.add).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Night Shift v2',
        ingredients: own.ingredients,
        instructions: 'Make ahead:\nHoney syrup: Use less water.\n\nMethod:\nShake.',
      })));
    });

    it('opens without a note when the notebook fails', async () => {
      vi.mocked(notebookApi.get).mockRejectedValue(new Error('offline'));
      await open('version=50');
      expect(await screen.findByDisplayValue('Night Shift v2')).toBeInTheDocument();
      expect(screen.getByLabelText('What would you like?')).toHaveValue('');
    });
  });

  it('does not save instructions that would be cut off', async () => {
    localStorage.setItem('alchemix-drink-draft', JSON.stringify({
      name: 'Long', instructions: 'x'.repeat(1990), homemade: [{ name: 'Syrup', instructions: 'Stir.' }], lines: [{ id: 1, name: 'Gin', amount: 2, unit: 'oz' }],
    }));
    await open();
    fireEvent.click(drink().getByRole('button', { name: 'Save to My Creations' }));
    expect(await screen.findByText(/characters too long/)).toBeInTheDocument();
    expect(recipeApi.add).not.toHaveBeenCalled();
  });

  it('asks before a recipe replaces an unfinished drink', async () => {
    localStorage.setItem('alchemix-drink-draft', JSON.stringify({ lines: [{ id: 1, name: 'Vodka', amount: 2, unit: 'oz' }] }));
    await open('from=3');
    expect(await screen.findByText('Replace your unfinished drink?')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Vodka')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(await screen.findByDisplayValue('Lime juice')).toBeInTheDocument();
  });
});
