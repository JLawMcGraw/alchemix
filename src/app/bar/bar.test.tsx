import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui';
import { inventoryApi } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { InventoryItem, InventoryItemInput } from '@/types';
import BarPage from './page';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/hooks/useAuthGuard', () => ({
  useAuthGuard: () => ({ isValidating: false, isAuthenticated: true }),
}));
vi.mock('@/lib/api', () => ({
  aiApi: {},
  authApi: {},
  recipeApi: {},
  inventoryApi: {
    getAll: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    adjustStock: vi.fn(),
    merge: vi.fn(),
    deleteOnPageExit: vi.fn(),
  },
}));

const api = vi.mocked(inventoryApi);
let bar: InventoryItem[];

const item = (id: number, name: string, stock: number, extra: Partial<InventoryItem> = {}): InventoryItem =>
  ({ id, name, category: 'spirit', stock_number: stock, ...extra }) as InventoryItem;

const openBar = async (items: InventoryItem[]) => {
  bar = items;
  render(<ToastProvider><BarPage /></ToastProvider>);
  await waitFor(() => expect(useStore.getState().inventoryComplete).toBe(true));
};

describe('My Bar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useStore.setState({ inventoryItems: [], inventoryComplete: false });
    api.getAll.mockImplementation(async () => ({ items: bar, pagination: undefined }));
    api.add.mockImplementation(async (input: InventoryItemInput) => ({ ...input, id: 99 }) as InventoryItem);
    api.delete.mockResolvedValue(undefined);
    api.adjustStock.mockImplementation(async (id, delta) => {
      const found = bar.find((i) => i.id === id)!;
      return { ...found, stock_number: (found.stock_number ?? 0) + delta };
    });
  });
  afterEach(() => vi.useRealTimers());

  it('+ on an ingredient already in the bar restocks it instead of adding a second entry', async () => {
    await openBar([item(1, "Hendrick's", 0, { type: 'Gin' })]);

    fireEvent.click(await screen.findByRole('button', { name: 'Add Gin to your bar' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: "Add one Hendrick's to stock" }));

    await waitFor(() => expect(api.adjustStock).toHaveBeenCalledWith(1, 1));
    expect(api.add).not.toHaveBeenCalled();
  });

  it('+ on a new ingredient adds it in one tap, even when double-tapped, with Undo', async () => {
    await openBar([]);

    const add = await screen.findByRole('button', { name: 'Add Gin to your bar' });
    fireEvent.click(add);
    fireEvent.click(add);

    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith(99));
    expect(api.add).toHaveBeenCalledTimes(1);
    expect(api.add).toHaveBeenCalledWith(expect.objectContaining({ name: 'Gin', category: 'spirit', stock_number: 1 }));
  });

  it('filters the table from the element pill in an item\'s details', async () => {
    window.scrollTo = vi.fn();
    await openBar([item(1, "Hendrick's", 1, { type: 'Gin' }), item(2, 'Campari', 1)]);

    fireEvent.click(await screen.findByRole('button', { name: /^Hendrick's, Gin/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gn Gin' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Filtering: Gin')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "Hendrick's" })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Campari' })).not.toBeInTheDocument();
  });

  it('keeps an item in place when its last bottle is used', async () => {
    await openBar([item(1, 'Campari', 1)]);

    fireEvent.click(await screen.findByRole('button', { name: 'Take one Campari from stock' }));

    expect(await screen.findByText('Out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add one Campari to stock' })).toBeInTheDocument();
  });

  it('finds out-of-stock items by search, so they are not added twice', async () => {
    await openBar([item(1, "Hendrick's", 0)]);
    const search = screen.getByRole('searchbox');

    fireEvent.change(search, { target: { value: 'hen' } });
    expect(screen.getByRole('heading', { name: "Hendrick's" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add “hen” to your bar/ })).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'hendricks' } });
    expect(screen.getByRole('heading', { name: "Hendrick's" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add “/ })).not.toBeInTheDocument();
  });

  it('typing a name that exists in the add form adds to its stock', async () => {
    await openBar([item(1, "Hendrick's", 1)]);

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'hendricks' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 to stock' }));

    await waitFor(() => expect(api.adjustStock).toHaveBeenCalledWith(1, 1));
    expect(api.add).not.toHaveBeenCalled();
  });

  it('asks for a category only when the name is not recognized', async () => {
    await openBar([]);
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    // Role queries are slow on the whole page, which lists every ingredient when the bar is empty
    const form = within(screen.getByRole('dialog'));
    const name = form.getByRole('textbox', { name: 'Name' });

    fireEvent.change(name, { target: { value: 'Tanqueray Gin' } });
    expect(form.queryByRole('textbox', { name: 'Type' })).not.toBeInTheDocument();

    fireEvent.change(name, { target: { value: "Hendrick's" } });
    fireEvent.click(form.getByRole('button', { name: 'Add to Bar' }));
    expect(await form.findByText('Pick a category')).toBeInTheDocument();
    expect(api.add).not.toHaveBeenCalled();

    fireEvent.click(form.getByRole('button', { name: 'Spirit' }));
    fireEvent.click(form.getByRole('button', { name: 'Add to Bar' }));
    await waitFor(() =>
      expect(api.add).toHaveBeenCalledWith(expect.objectContaining({ name: "Hendrick's", category: 'spirit' }))
    );
  });

  it('removes with Undo, and only deletes when Undo has gone', async () => {
    await openBar([item(1, 'Campari', 1), item(2, 'Aperol', 1)]);
    await screen.findByRole('heading', { name: 'Campari' });
    vi.useFakeTimers();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Campari from your bar' }));
    expect(screen.queryByRole('heading', { name: 'Campari' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('heading', { name: 'Campari' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Aperol from your bar' }));
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(api.delete.mock.calls).toEqual([[2]]);
  });

  it('merges a generic entry into the bottle the user picks', async () => {
    await openBar([item(1, "Hendrick's", 0, { type: 'Gin' }), item(2, 'Gin', 1)]);
    api.merge.mockResolvedValue(item(1, "Hendrick's", 1, { type: 'Gin' }));

    fireEvent.click(await screen.findByRole('button', { name: /1 possible duplicate/ }));
    expect(screen.getByRole('button', { name: 'Merge' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Hendrick's/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Merge (1 in stock)' }));

    await waitFor(() => expect(api.merge).toHaveBeenCalledWith(1, [2]));
    expect(await screen.findByText('No duplicates left to review.')).toBeInTheDocument();
  });
});
