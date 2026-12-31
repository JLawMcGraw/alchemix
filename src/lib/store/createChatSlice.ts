/**
 * Chat Slice
 * Manages AI chat, shopping list, and dashboard insights state
 */

import { StateCreator } from 'zustand';
import type {
  BartenderAction,
  ChatMessage,
  ShoppingListSuggestion,
  ShoppingListStats,
  ShoppingListItem,
  CraftableRecipe,
  DrinkReadiness,
  NearMissRecipe,
  NeedFewRecipe,
  MajorGapsRecipe
} from '@/types';
import { aiApi, shoppingListApi } from '../api';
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

export interface ChatSlice {
  // State
  chatHistory: ChatMessage[];
  /** The open chat. Null is a new one, undefined means none has been loaded yet. */
  chatId: number | null | undefined;
  /** Reply text so far, or null when the bartender isn't replying */
  streamingMessage: string | null;
  streamingActions: BartenderAction[];
  shoppingListSuggestions: ShoppingListSuggestion[];
  shoppingListStats: ShoppingListStats | null;
  shoppingListItems: ShoppingListItem[];
  craftableRecipes: CraftableRecipe[];
  /** How close each drink is, and what it still needs */
  readiness: DrinkReadiness[];
  nearMissRecipes: NearMissRecipe[];
  needFewRecipes: NeedFewRecipe[];
  majorGapsRecipes: MajorGapsRecipe[];
  dashboardInsight: string;
  isLoadingShoppingList: boolean;
  /** The last request failed, so what's shown may be old or missing */
  hasShoppingListError: boolean;
  isDashboardInsightLoading: boolean;

  // Actions
  /** Loads the open chat, or the one used last, and returns the bartender's taste notes */
  loadChat: () => Promise<string>;
  /** Resolves with the actions the bartender took */
  sendMessageStream: (message: string) => Promise<BartenderAction[]>;
  openChat: (chatId: number) => Promise<void>;
  /** Starts an empty chat. The old one stays saved. */
  newChat: () => void;
  deleteChat: (chatId: number) => Promise<void>;
  fetchShoppingList: () => Promise<void>;
  fetchDashboardInsight: () => Promise<void>;
  // Shopping List Items CRUD
  fetchShoppingListItems: () => Promise<void>;
  addShoppingListItem: (name: string) => Promise<void>;
  toggleShoppingListItem: (id: number) => Promise<void>;
  removeShoppingListItem: (id: number) => Promise<void>;
  clearCheckedItems: () => Promise<void>;
}

export const createChatSlice: StateCreator<
  ChatSlice,
  [],
  [],
  ChatSlice
> = (set, get) => ({
  // Initial State
  chatHistory: [],
  chatId: undefined,
  streamingMessage: null,
  streamingActions: [],
  shoppingListSuggestions: [],
  shoppingListStats: null,
  hasShoppingListError: false,
  shoppingListItems: [],
  craftableRecipes: [],
  readiness: [],
  nearMissRecipes: [],
  needFewRecipes: [],
  majorGapsRecipes: [],
  dashboardInsight: '',
  isLoadingShoppingList: false,
  isDashboardInsightLoading: false,

  // Actions
  loadChat: async () => {
    const open = get().chatId;
    const { chatId, messages, tasteNotes } = await aiApi.getChat(open ?? undefined);
    // Leave an empty new chat alone, one opened meanwhile, and one with a reply coming in
    if (open !== null && get().chatId === open && get().streamingMessage === null) {
      set({ chatId, chatHistory: messages });
    }
    return tasteNotes;
  },

  openChat: async (id) => {
    const { chatId, messages } = await aiApi.getChat(id);
    if (chatId !== id) throw new Error('That chat is no longer there');
    if (get().streamingMessage === null) set({ chatId, chatHistory: messages });
  },

  newChat: () => set({ chatId: null, chatHistory: [] }),

  deleteChat: async (id) => {
    await aiApi.deleteChat(id);
    if (get().chatId === id) get().newChat();
  },

  sendMessageStream: async (message) => {
    const previousHistory = get().chatHistory;
    const now = () => new Date().toISOString();
    set({
      chatHistory: [...previousHistory, { role: 'user', content: message, timestamp: now() }],
      streamingMessage: '',
      streamingActions: [],
    });

    try {
      const chatId = await aiApi.sendMessageStream(message, get().chatId ?? null, {
        onText: (text) => set((state) => ({ streamingMessage: (state.streamingMessage ?? '') + text })),
        onAction: (action) => set((state) => ({ streamingActions: [...state.streamingActions, action] })),
      });
      const { streamingMessage, streamingActions: actions } = get();
      set((state) => ({
        chatId,
        chatHistory: [
          ...state.chatHistory,
          { role: 'assistant', content: streamingMessage ?? '', actions, timestamp: now() },
        ],
      }));
      return actions;
    } catch (error) {
      // The server doesn't save a failed exchange, so don't show it as sent
      set({ chatHistory: previousHistory });
      throw error;
    } finally {
      set({ streamingMessage: null, streamingActions: [] });
    }
  },

  fetchShoppingList: async () => {
    try {
      // Keep showing the current results until the new ones arrive
      set({ isLoadingShoppingList: true });
      const response = await shoppingListApi.getSmart();
      set({
        shoppingListSuggestions: response.data,
        shoppingListStats: response.stats,
        craftableRecipes: response.craftableRecipes,
        readiness: response.readiness ?? [],
        nearMissRecipes: response.nearMissRecipes,
        needFewRecipes: response.needFewRecipes || [],
        majorGapsRecipes: response.majorGapsRecipes || [],
        isLoadingShoppingList: false,
        hasShoppingListError: false,
      });
    } catch (error) {
      set({ isLoadingShoppingList: false, hasShoppingListError: true });
      throw new Error(getErrorMessage(error, 'Failed to fetch shopping list'));
    }
  },

  fetchDashboardInsight: async () => {
    try {
      set({ isDashboardInsightLoading: true });
      set({ dashboardInsight: await aiApi.getDashboardInsight(), isDashboardInsightLoading: false });
    } catch (error) {
      console.error('Failed to fetch dashboard insight:', error);
      set({ isDashboardInsightLoading: false });
    }
  },

  // Shopping List Items CRUD
  fetchShoppingListItems: async () => {
    try {
      const items = await shoppingListApi.getItems();
      set({ shoppingListItems: items });
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to fetch shopping list items'));
    }
  },

  addShoppingListItem: async (name: string) => {
    try {
      const newItem = await shoppingListApi.addItem(name);
      set((state) => ({
        shoppingListItems: [newItem, ...state.shoppingListItems],
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to add item'));
    }
  },

  toggleShoppingListItem: async (id: number) => {
    const currentItems = get().shoppingListItems;
    const item = currentItems.find((i) => i.id === id);
    if (!item) return;

    try {
      const updated = await shoppingListApi.updateItem(id, { checked: !item.checked });
      set((state) => ({
        shoppingListItems: state.shoppingListItems.map((i) =>
          i.id === id ? updated : i
        ),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to update item'));
    }
  },

  removeShoppingListItem: async (id: number) => {
    try {
      await shoppingListApi.removeItem(id);
      set((state) => ({
        shoppingListItems: state.shoppingListItems.filter((i) => i.id !== id),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to remove item'));
    }
  },

  clearCheckedItems: async () => {
    try {
      await shoppingListApi.clearChecked();
      set((state) => ({
        shoppingListItems: state.shoppingListItems.filter((i) => !i.checked),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to clear checked items'));
    }
  },
});
