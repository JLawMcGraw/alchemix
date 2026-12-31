/**
 * Inventory Slice
 * Manages inventory items state and CRUD operations
 */

import { StateCreator } from 'zustand';
import type { InventoryItem, InventoryItemInput, InventoryCategory, PaginationMetadata } from '@/types';
import { inventoryApi } from '../api';
import { AxiosError } from 'axios';

/** Extract error message from Axios or standard Error */
function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    return error.response?.data?.error || fallback;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}

const ALL_ITEMS_PAGE_SIZE = 500; // the most the API returns at once

/** Only the newest fetch may fill the store, so a slow older one can't replace it */
let latestFetch = 0;

/** Stock changes waiting per item; sent one at a time so they apply in tap order */
const stockQueues = new Map<number, { waiting: number; last: Promise<unknown> }>();

export interface InventorySlice {
  // State
  inventoryItems: InventoryItem[];
  inventoryPagination: PaginationMetadata | null;
  /** True when inventoryItems holds the whole bar, not one page or category of it */
  inventoryComplete: boolean;
  isLoading: boolean;
  error: string | null;
  lastFetchParams: {
    page: number;
    limit: number;
    category?: InventoryCategory | 'all';
    inStockOnly?: boolean;
  };
  inventoryVersion: number; // increments on add/update/delete to signal downstream refreshes

  // Actions
  fetchItems: (page?: number, limit?: number, category?: InventoryCategory | 'all', inStockOnly?: boolean) => Promise<void>;
  /** Load the whole bar. Later fetchItems() calls without arguments reload all of it. */
  fetchAllItems: () => Promise<void>;
  addItem: (item: InventoryItemInput) => Promise<InventoryItem>;
  updateItem: (id: number, item: Partial<InventoryItemInput>) => Promise<InventoryItem>;
  deleteItem: (id: number) => Promise<void>;
  /** Change stock by delta. Shows at once and is undone if saving fails. */
  adjustStock: (id: number, delta: number) => Promise<void>;
  /** Merge duplicates into keepId; the others are deleted */
  mergeItems: (keepId: number, removeIds: number[]) => Promise<InventoryItem>;
  setLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;
}

export const createInventorySlice: StateCreator<
  InventorySlice,
  [],
  [],
  InventorySlice
> = (set, get) => ({
  // Initial State
  inventoryItems: [],
  inventoryPagination: null,
  inventoryComplete: false,
  isLoading: false,
  error: null,
  lastFetchParams: {
    page: 1,
    limit: 50,
    category: 'all',
  },
  inventoryVersion: 0,

  // Actions
  fetchItems: async (page?: number, limit?: number, category?: InventoryCategory | 'all', inStockOnly?: boolean) => {
    if (page === undefined && get().inventoryComplete) {
      return get().fetchAllItems();
    }

    const fetchId = ++latestFetch;
    try {
      set({ isLoading: true, error: null });

      const previous = get().lastFetchParams;
      const nextPage = page ?? previous.page ?? 1;
      const nextLimit = limit ?? previous.limit ?? 50;
      const nextCategory = category ?? previous.category ?? 'all';
      // A bare refresh keeps the current view; an explicit fetch shows everything unless asked
      const nextInStockOnly = inStockOnly ?? (page === undefined ? previous.inStockOnly ?? false : false);

      // Fetch single page of items with optional category filter
      const { items, pagination } = await inventoryApi.getAll({
        page: nextPage,
        limit: nextLimit,
        category: nextCategory && nextCategory !== 'all' ? nextCategory : undefined,
        inStock: nextInStockOnly,
      });

      if (fetchId !== latestFetch) return;

      set({
        inventoryItems: items,
        inventoryPagination: pagination,
        inventoryComplete: false,
        isLoading: false,
        lastFetchParams: {
          page: nextPage,
          limit: nextLimit,
          category: nextCategory,
          inStockOnly: nextInStockOnly,
        },
      });
    } catch (error) {
      const errorMessage = getErrorMessage(error, 'Failed to fetch inventory items');
      if (fetchId === latestFetch) set({ error: errorMessage, isLoading: false });
      throw new Error(errorMessage);
    }
  },

  fetchAllItems: async () => {
    const fetchId = ++latestFetch;
    try {
      set({ isLoading: true, error: null });

      const byId = new Map<number, InventoryItem>();
      for (let page = 1, more = true; more; page++) {
        const { items, pagination } = await inventoryApi.getAll({ page, limit: ALL_ITEMS_PAGE_SIZE });
        items.forEach((item) => byId.set(item.id, item));
        more = pagination?.hasNextPage ?? false;
      }
      if (fetchId !== latestFetch) return;

      set({
        inventoryItems: Array.from(byId.values()),
        inventoryPagination: null,
        inventoryComplete: true,
        isLoading: false,
      });
    } catch (error) {
      const errorMessage = getErrorMessage(error, 'Failed to fetch inventory items');
      if (fetchId === latestFetch) set({ error: errorMessage, isLoading: false });
      throw new Error(errorMessage);
    }
  },

  addItem: async (item) => {
    try {
      set({ isLoading: true, error: null });
      const newItem = await inventoryApi.add(item);
      set((state) => ({
        inventoryItems: [newItem, ...state.inventoryItems],
        isLoading: false,
        inventoryVersion: state.inventoryVersion + 1,
      }));
      return newItem;
    } catch (error) {
      const errorMessage = getErrorMessage(error, 'Failed to add inventory item');
      set({ error: errorMessage, isLoading: false });
      throw new Error(errorMessage);
    }
  },

  updateItem: async (id, item) => {
    try {
      set({ isLoading: true, error: null });
      const updatedItem = await inventoryApi.update(id, item);
      set((state) => ({
        inventoryItems: state.inventoryItems.map((i) => (i.id === id ? updatedItem : i)),
        isLoading: false,
        inventoryVersion: state.inventoryVersion + 1,
      }));
      return updatedItem;
    } catch (error) {
      const errorMessage = getErrorMessage(error, 'Failed to update inventory item');
      set({ error: errorMessage, isLoading: false });
      throw new Error(errorMessage);
    }
  },

  deleteItem: async (id) => {
    try {
      set({ isLoading: true, error: null });
      await inventoryApi.delete(id);
      set((state) => ({
        inventoryItems: state.inventoryItems.filter((i) => i.id !== id),
        isLoading: false,
        inventoryVersion: state.inventoryVersion + 1,
      }));
    } catch (error) {
      const errorMessage = getErrorMessage(error, 'Failed to delete inventory item');
      set({ error: errorMessage, isLoading: false });
      throw new Error(errorMessage);
    }
  },

  adjustStock: async (id, delta) => {
    const changeLocally = (change: (item: InventoryItem) => InventoryItem) =>
      set((state) => ({
        inventoryItems: state.inventoryItems.map((i) => (i.id === id ? change(i) : i)),
      }));
    const addLocally = (amount: number) =>
      changeLocally((i) => ({ ...i, stock_number: Math.max((i.stock_number ?? 0) + amount, 0) }));

    addLocally(delta);

    const queue = stockQueues.get(id) ?? { waiting: 0, last: Promise.resolve() };
    stockQueues.set(id, queue);
    queue.waiting++;
    const save = queue.last.then(() => inventoryApi.adjustStock(id, delta));
    queue.last = save.catch(() => undefined);

    try {
      const saved = await save;
      // With more taps waiting, the server's number is already out of date
      if (queue.waiting === 1) changeLocally(() => saved);
      set((state) => ({ inventoryVersion: state.inventoryVersion + 1 }));
    } catch (error) {
      addLocally(-delta);
      throw new Error(getErrorMessage(error, 'Failed to update stock'));
    } finally {
      queue.waiting--;
      if (queue.waiting === 0) stockQueues.delete(id);
    }
  },

  mergeItems: async (keepId, removeIds) => {
    try {
      const merged = await inventoryApi.merge(keepId, removeIds);
      set((state) => ({
        inventoryItems: state.inventoryItems
          .filter((i) => !removeIds.includes(i.id))
          .map((i) => (i.id === keepId ? merged : i)),
        inventoryVersion: state.inventoryVersion + 1,
      }));
      return merged;
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to merge items'));
    }
  },

  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
});
