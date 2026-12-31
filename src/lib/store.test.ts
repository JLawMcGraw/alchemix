import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useStore } from './store';
import type { InventoryItem, Recipe, Favorite } from '@/types';

// Mock the API modules
vi.mock('./api', () => ({
  authApi: {
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    me: vi.fn(),
  },
  inventoryApi: {
    getAll: vi.fn(),
    adjustStock: vi.fn(),
    merge: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  recipeApi: {
    getAll: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteAll: vi.fn(),
    deleteBulk: vi.fn(),
  },
  favoritesApi: {
    getAll: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
  },
  aiApi: {
    sendMessageStream: vi.fn(),
    getChat: vi.fn(),
    listChats: vi.fn(),
    deleteChat: vi.fn(),
  },
  shoppingListApi: {
    getItems: vi.fn(),
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    clearChecked: vi.fn(),
  },
}));

describe('Zustand Store', () => {
  beforeEach(() => {
    // Reset store to initial state
    // Note: token is no longer stored in state (now in httpOnly cookie)
    useStore.setState({
      user: null,
      isAuthenticated: false,
      inventoryItems: [],
      recipes: [],
      favorites: [],
      chatHistory: [],
      isLoading: false,
      error: null,
    });

    // Clear all mocks
    vi.clearAllMocks();

    // Mock localStorage
    const localStorageMock = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    };
    global.localStorage = localStorageMock as any;
  });

  describe('Initial State', () => {
    it('should have correct initial state', () => {
      const state = useStore.getState();

      expect(state.user).toBeNull();
      // Note: token is no longer in state (stored in httpOnly cookie)
      expect(state.isAuthenticated).toBe(false);
      expect(state.inventoryItems).toEqual([]);
      expect(state.recipes).toEqual([]);
      expect(state.favorites).toEqual([]);
      expect(state.chatHistory).toEqual([]);
      expect(state.isLoading).toBe(false);
      expect(state.error).toBeNull();
    });
  });

  describe('Auth Actions', () => {
    describe('login', () => {
      it('should login successfully', async () => {
        const { authApi } = await import('./api');
        // Response no longer includes token (it's set as httpOnly cookie by server)
        const mockResponse = {
          user: { id: 1, email: 'test@example.com' },
          csrfToken: 'csrf-token-123', // CSRF token for state-changing requests
        };

        (authApi.login as any).mockResolvedValue(mockResponse);

        const credentials = { email: 'test@example.com', password: 'password123' };
        await useStore.getState().login(credentials);

        const state = useStore.getState();
        expect(state.user).toEqual(mockResponse.user);
        // Token is now in httpOnly cookie, not in state
        expect(state.isAuthenticated).toBe(true);
        expect(state.isLoading).toBe(false);
        expect(state.error).toBeNull();

        // No longer storing token in localStorage (it's in httpOnly cookie)
        // localStorage is only used for persisting user data across page reloads
      });

      it('should handle login error', async () => {
        const { authApi } = await import('./api');

        (authApi.login as any).mockRejectedValue({
          response: { data: { error: 'Invalid credentials' } },
        });

        const credentials = { email: 'test@example.com', password: 'wrong' };

        // Auth slice wraps errors with fallback message
        await expect(useStore.getState().login(credentials)).rejects.toThrow('Login failed');

        const state = useStore.getState();
        expect(state.user).toBeNull();
        expect(state.isAuthenticated).toBe(false);
      });

      it('should set loading state during login', async () => {
        const { authApi } = await import('./api');

        (authApi.login as any).mockImplementation(() => {
          return Promise.resolve({
            user: { id: 1, email: 'test@example.com' },
            csrfToken: 'csrf-token',
          });
        });

        await useStore.getState().login({ email: 'test@example.com', password: 'pass' });
      });
    });

    describe('signup', () => {
      it('should signup successfully', async () => {
        const { authApi } = await import('./api');
        const mockResponse = {
          user: { id: 2, email: 'newuser@example.com' },
          csrfToken: 'new-csrf-token',
        };

        (authApi.signup as any).mockResolvedValue(mockResponse);

        const credentials = { email: 'newuser@example.com', password: 'SecurePass123!' };
        await useStore.getState().signup(credentials);

        const state = useStore.getState();
        expect(state.user).toEqual(mockResponse.user);
        expect(state.isAuthenticated).toBe(true);
      });

      it('should handle signup error', async () => {
        const { authApi } = await import('./api');

        (authApi.signup as any).mockRejectedValue({
          response: { data: { error: 'Email already exists' } },
        });

        // Auth slice wraps errors with fallback message
        await expect(
          useStore.getState().signup({ email: 'existing@example.com', password: 'pass' })
        ).rejects.toThrow('Signup failed');
      });
    });

    describe('logout', () => {
      it('should logout and clear state', async () => {
        const { authApi } = await import('./api');
        (authApi.logout as any).mockResolvedValue({});

        // Set initial authenticated state
        useStore.setState({
          user: { id: 1, email: 'test@example.com' },
          isAuthenticated: true,
          inventoryItems: [{ id: 1, name: 'Gin', category: 'spirit' }] as any,
          recipes: [{ id: 1, name: 'Recipe 1' }] as any,
          favorites: [{ id: 1, recipe_id: 1 }] as any,
          chatHistory: [{ role: 'user', content: 'Hello' }],
        });

        useStore.getState().logout();

        const state = useStore.getState();
        expect(state.user).toBeNull();
        // Token is cleared by server (httpOnly cookie)
        expect(state.isAuthenticated).toBe(false);
      });
    });

    describe('setUser', () => {
      it('should set user', () => {
        const user = { id: 1, email: 'test@example.com' };

        // setUser now only takes user parameter (token is in httpOnly cookie)
        useStore.getState().setUser(user);

        const state = useStore.getState();
        expect(state.user).toEqual(user);
        expect(state.isAuthenticated).toBe(true);
      });
    });

    describe('validateToken', () => {
      it('should validate session and set user', async () => {
        const { authApi } = await import('./api');
        const mockUser = { id: 1, email: 'test@example.com' };

        (authApi.me as any).mockResolvedValue(mockUser);

        // With httpOnly cookies, we don't check token existence
        // Instead, we try to fetch user data - if cookie is valid, it works
        const result = await useStore.getState().validateToken();

        expect(result).toBe(true);
        const state = useStore.getState();
        expect(state.user).toEqual(mockUser);
        expect(state.isAuthenticated).toBe(true);
      });

      it('should return false when session is invalid', async () => {
        const { authApi } = await import('./api');

        (authApi.me as any).mockRejectedValue(new Error('Unauthorized'));

        const result = await useStore.getState().validateToken();

        expect(result).toBe(false);
        const state = useStore.getState();
        expect(state.isAuthenticated).toBe(false);
        expect(state.user).toBeNull();
      });

      it('should handle expired session', async () => {
        const { authApi } = await import('./api');

        (authApi.me as any).mockRejectedValue(new Error('Token expired'));

        const result = await useStore.getState().validateToken();

        expect(result).toBe(false);
        const state = useStore.getState();
        expect(state.isAuthenticated).toBe(false);
        expect(state.user).toBeNull();
      });
    });
  });

  describe('Inventory Item Actions', () => {

    describe('adjustStock', () => {
      const stockOf = () => useStore.getState().inventoryItems[0].stock_number;

      it('counts every quick tap and sends them one at a time', async () => {
        const { inventoryApi } = await import('./api');
        let saved = 0;
        let running = 0;
        (inventoryApi.adjustStock as any).mockImplementation(async (_id: number, delta: number) => {
          expect(++running).toBe(1);
          await Promise.resolve();
          running--;
          saved += delta;
          return { id: 1, name: 'Gin', stock_number: saved };
        });
        useStore.setState({ inventoryItems: [{ id: 1, name: 'Gin', stock_number: 0 } as InventoryItem] });

        const taps = [1, 1, 1].map((delta) => useStore.getState().adjustStock(1, delta));
        expect(stockOf()).toBe(3);
        await Promise.all(taps);
        expect(stockOf()).toBe(3);
      });

      it('takes a change back when saving fails', async () => {
        const { inventoryApi } = await import('./api');
        (inventoryApi.adjustStock as any).mockRejectedValue(new Error('offline'));
        useStore.setState({ inventoryItems: [{ id: 1, name: 'Gin', stock_number: 2 } as InventoryItem] });

        await expect(useStore.getState().adjustStock(1, 1)).rejects.toThrow('offline');
        expect(stockOf()).toBe(2);
      });
    });

    describe('fetchAllItems', () => {
      it('loads every page', async () => {
        const { inventoryApi } = await import('./api');
        (inventoryApi.getAll as any).mockImplementation(async ({ page }: { page: number }) => ({
          items: [{ id: page, name: `Item ${page}` }],
          pagination: { hasNextPage: page < 3 },
        }));

        await useStore.getState().fetchAllItems();

        expect(useStore.getState().inventoryItems.map((i) => i.id)).toEqual([1, 2, 3]);
        expect(useStore.getState().inventoryComplete).toBe(true);
        useStore.setState({ inventoryComplete: false });
      });
    });

    describe('fetchItems', () => {
      it('should fetch items successfully', async () => {
        const { inventoryApi } = await import('./api');
        const mockItems: InventoryItem[] = [
          { id: 1, name: 'Gin', category: 'spirit' } as InventoryItem,
          { id: 2, name: 'Vodka', category: 'spirit' } as InventoryItem,
        ];

        (inventoryApi.getAll as any).mockResolvedValue({
          items: mockItems,
          pagination: {
            page: 1,
            limit: 100,
            total: mockItems.length,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        });

        await useStore.getState().fetchItems();

        const state = useStore.getState();
        expect(state.inventoryItems).toEqual(mockItems);
        expect(state.isLoading).toBe(false);
        expect(state.error).toBeNull();
      });

      it('should handle fetch error', async () => {
        const { inventoryApi } = await import('./api');

        (inventoryApi.getAll as any).mockRejectedValue({
          response: { data: { error: 'Network error' } },
        });

        // Inventory slice wraps errors with fallback message
        await expect(useStore.getState().fetchItems()).rejects.toThrow('Failed to fetch inventory items');

        const state = useStore.getState();
        expect(state.error).toBe('Failed to fetch inventory items');
      });
    });

    describe('addItem', () => {
      it('should add item to state', async () => {
        const { inventoryApi } = await import('./api');
        const newItem: InventoryItem = {
          id: 3,
          name: 'Rum',
          category: 'spirit',
        } as InventoryItem;

        (inventoryApi.add as any).mockResolvedValue(newItem);

        useStore.setState({
          inventoryItems: [
            { id: 1, name: 'Gin', category: 'spirit' } as InventoryItem,
            { id: 2, name: 'Vodka', category: 'spirit' } as InventoryItem,
          ],
        });

        await useStore.getState().addItem(newItem);

        const state = useStore.getState();
        expect(state.inventoryItems).toHaveLength(3);
        // New items are prepended (newest first)
        expect(state.inventoryItems[0]).toEqual(newItem);
      });
    });

    describe('updateItem', () => {
      it('should update item in state', async () => {
        const { inventoryApi } = await import('./api');
        const updatedItem: InventoryItem = {
          id: 1,
          name: 'Gin',
          category: 'spirit',
          abv: '40',
        } as InventoryItem;

        (inventoryApi.update as any).mockResolvedValue(updatedItem);

        useStore.setState({
          inventoryItems: [
            { id: 1, name: 'Gin', category: 'spirit' } as InventoryItem,
            { id: 2, name: 'Vodka', category: 'spirit' } as InventoryItem,
          ],
        });

        await useStore.getState().updateItem(1, { abv: '40' });

        const state = useStore.getState();
        expect(state.inventoryItems[0].abv).toBe('40');
      });
    });

    describe('deleteItem', () => {
      it('should remove item from state', async () => {
        const { inventoryApi } = await import('./api');

        (inventoryApi.delete as any).mockResolvedValue(undefined);

        useStore.setState({
          inventoryItems: [
            { id: 1, name: 'Gin', category: 'spirit' } as InventoryItem,
            { id: 2, name: 'Vodka', category: 'spirit' } as InventoryItem,
          ],
        });

        await useStore.getState().deleteItem(1);

        const state = useStore.getState();
        expect(state.inventoryItems).toHaveLength(1);
        expect(state.inventoryItems[0].id).toBe(2);
      });
    });
  });

  describe('Recipe Actions', () => {
    describe('fetchRecipes', () => {
      it('should fetch recipes successfully', async () => {
        const { recipeApi } = await import('./api');
        const mockRecipes: Recipe[] = [
          { id: 1, name: 'Martini', ingredients: 'Gin, Vermouth' } as Recipe,
          { id: 2, name: 'Negroni', ingredients: 'Gin, Campari, Vermouth' } as Recipe,
        ];

        (recipeApi.getAll as any).mockResolvedValue({ recipes: mockRecipes });

        await useStore.getState().fetchRecipes();

        const state = useStore.getState();
        expect(state.recipes).toEqual(mockRecipes);
      });
    });

    describe('addRecipe', () => {
      it('should add recipe to state', async () => {
        const { recipeApi } = await import('./api');
        const newRecipe: Recipe = {
          id: 3,
          name: 'Manhattan',
          ingredients: 'Whiskey, Vermouth, Bitters',
        } as Recipe;

        (recipeApi.add as any).mockResolvedValue(newRecipe);

        useStore.setState({
          recipes: [
            { id: 1, name: 'Martini' } as Recipe,
            { id: 2, name: 'Negroni' } as Recipe,
          ],
        });

        await useStore.getState().addRecipe(newRecipe);

        const state = useStore.getState();
        expect(state.recipes).toHaveLength(3);
        // New recipes are prepended (newest first)
        expect(state.recipes[0]).toEqual(newRecipe);
      });
    });

    describe('bulkDeleteRecipes', () => {
      it('should delete multiple recipes and update state', async () => {
        const { recipeApi } = await import('./api');
        (recipeApi.deleteBulk as any).mockResolvedValue({ deleted: 2 });

        useStore.setState({
          recipes: [
            { id: 1, name: 'Martini', ingredients: [] } as Recipe,
            { id: 2, name: 'Negroni', ingredients: [] } as Recipe,
            { id: 3, name: 'Manhattan', ingredients: [] } as Recipe,
          ],
        });

        const deleted = await useStore.getState().bulkDeleteRecipes([1, 2]);

        expect(deleted).toBe(2);
        const state = useStore.getState();
        expect(state.recipes).toHaveLength(1);
        expect(state.recipes[0].id).toBe(3);
      });
    });
  });

  describe('Favorites Actions', () => {
    describe('fetchFavorites', () => {
      it('should fetch favorites successfully', async () => {
        const { favoritesApi } = await import('./api');
        const mockFavorites: Favorite[] = [
          { id: 1, recipe_id: 1, recipe_name: 'Martini' } as Favorite,
          { id: 2, recipe_id: 2, recipe_name: 'Negroni' } as Favorite,
        ];

        (favoritesApi.getAll as any).mockResolvedValue(mockFavorites);

        await useStore.getState().fetchFavorites();

        const state = useStore.getState();
        expect(state.favorites).toEqual(mockFavorites);
      });
    });

    describe('addFavorite', () => {
      it('should add favorite to state', async () => {
        const { favoritesApi } = await import('./api');
        const newFavorite: Favorite = {
          id: 3,
          recipe_id: 3,
          recipe_name: 'Manhattan',
        } as Favorite;

        (favoritesApi.add as any).mockResolvedValue(newFavorite);

        useStore.setState({
          favorites: [
            { id: 1, recipe_name: 'Martini' } as Favorite,
          ],
        });

        await useStore.getState().addFavorite('Manhattan', 3);

        const state = useStore.getState();
        expect(state.favorites).toHaveLength(2);
        expect(state.favorites[1]).toEqual(newFavorite);
      });
    });

    describe('removeFavorite', () => {
      it('should remove favorite from state', async () => {
        const { favoritesApi } = await import('./api');

        (favoritesApi.remove as any).mockResolvedValue(undefined);

        useStore.setState({
          favorites: [
            { id: 1, recipe_name: 'Martini' } as Favorite,
            { id: 2, recipe_name: 'Negroni' } as Favorite,
          ],
        });

        await useStore.getState().removeFavorite(1);

        const state = useStore.getState();
        expect(state.favorites).toHaveLength(1);
        expect(state.favorites[0].id).toBe(2);
      });
    });
  });

  describe('AI Chat Actions', () => {
    const earlier = [{ role: 'user' as const, content: 'Hello' }, { role: 'assistant' as const, content: 'Hi!' }];
    const action = { type: 'shopping_list' as const, label: 'Added Campari' };

    beforeEach(() => useStore.setState({ chatHistory: earlier, chatId: 5, streamingMessage: null, streamingActions: [] }));

    it('streams a reply into the chat and returns the actions taken', async () => {
      const { aiApi } = await import('./api');
      const seen: (string | null)[] = [];
      (aiApi.sendMessageStream as any).mockImplementation(async (_message: string, chatId: number, handlers: any) => {
        expect(chatId).toBe(5);
        handlers.onText('Try a ');
        seen.push(useStore.getState().streamingMessage);
        handlers.onAction(action);
        handlers.onText('Negroni');
        return 5;
      });

      const actions = await useStore.getState().sendMessageStream('What can I make?');

      const state = useStore.getState();
      expect(seen).toEqual(['Try a ']);
      expect(actions).toEqual([action]);
      expect(state.chatHistory.slice(2)).toEqual([
        expect.objectContaining({ role: 'user', content: 'What can I make?' }),
        expect.objectContaining({ role: 'assistant', content: 'Try a Negroni', actions: [action] }),
      ]);
      expect(state.streamingMessage).toBeNull();
    });

    it('removes the message and passes on the error when a reply fails', async () => {
      const { aiApi } = await import('./api');
      (aiApi.sendMessageStream as any).mockRejectedValue(new Error('The bartender is swamped'));

      await expect(useStore.getState().sendMessageStream('Hi')).rejects.toThrow('swamped');

      expect(useStore.getState().chatHistory).toEqual(earlier);
      expect(useStore.getState().streamingMessage).toBeNull();
    });

    it('loads the saved chat', async () => {
      const { aiApi } = await import('./api');
      (aiApi.getChat as any).mockResolvedValue({ chatId: 5, messages: [earlier[0]], tasteNotes: 'No licorice' });
      expect(await useStore.getState().loadChat()).toBe('No licorice');
      expect(useStore.getState().chatHistory).toEqual([earlier[0]]);
    });

    it('keeps a new chat empty when the notes reload, and saves its first message separately', async () => {
      const { aiApi } = await import('./api');
      (aiApi.getChat as any).mockResolvedValue({ chatId: 5, messages: earlier, tasteNotes: '' });
      useStore.getState().newChat();
      await useStore.getState().loadChat();
      expect(useStore.getState().chatHistory).toEqual([]);

      (aiApi.sendMessageStream as any).mockResolvedValue(6);
      await useStore.getState().sendMessageStream('Hi');
      expect((aiApi.sendMessageStream as any).mock.lastCall[1]).toBeNull();
      expect(useStore.getState().chatId).toBe(6);
    });

    it('does not replace a chat opened while another was loading', async () => {
      const { aiApi } = await import('./api');
      let finish: (value: unknown) => void = () => {};
      (aiApi.getChat as any)
        .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
        .mockResolvedValueOnce({ chatId: 3, messages: [earlier[0]], tasteNotes: '' });
      const loading = useStore.getState().loadChat();
      await useStore.getState().openChat(3);
      finish({ chatId: 5, messages: earlier, tasteNotes: '' });
      await loading;
      expect(useStore.getState()).toMatchObject({ chatId: 3, chatHistory: [earlier[0]] });
    });

    it('says so when a chat is gone, and keeps the open one', async () => {
      const { aiApi } = await import('./api');
      (aiApi.getChat as any).mockResolvedValue({ chatId: 5, messages: [], tasteNotes: '' });
      await expect(useStore.getState().openChat(99)).rejects.toThrow('no longer there');
      expect(useStore.getState().chatHistory).toEqual(earlier);
    });

    it('empties the page only when the open chat is deleted', async () => {
      const { aiApi } = await import('./api');
      (aiApi.deleteChat as any).mockResolvedValue(undefined);
      await useStore.getState().deleteChat(4);
      expect(useStore.getState().chatHistory).toEqual(earlier);
      (aiApi.deleteChat as any).mockRejectedValueOnce(new Error('offline'));
      await expect(useStore.getState().deleteChat(5)).rejects.toThrow('offline');
      expect(useStore.getState().chatHistory).toEqual(earlier);
      await useStore.getState().deleteChat(5);
      expect(useStore.getState()).toMatchObject({ chatId: null, chatHistory: [] });
    });
  });

  describe('UI Actions', () => {
    it('should set loading state', () => {
      useStore.getState().setLoading(true);
      expect(useStore.getState().isLoading).toBe(true);

      useStore.getState().setLoading(false);
      expect(useStore.getState().isLoading).toBe(false);
    });

    it('should set error state', () => {
      const errorMessage = 'Something went wrong';
      useStore.getState().setError(errorMessage);
      expect(useStore.getState().error).toBe(errorMessage);

      useStore.getState().setError(null);
      expect(useStore.getState().error).toBeNull();
    });
  });

  describe('Shopping List Items Actions', () => {
    beforeEach(() => {
      useStore.setState({
        shoppingListItems: [],
      });
    });

    describe('fetchShoppingListItems', () => {
      it('should fetch shopping list items successfully', async () => {
        const { shoppingListApi } = await import('./api');
        const mockItems = [
          { id: 1, name: 'Angostura Bitters', checked: false, createdAt: '2025-12-10' },
          { id: 2, name: 'Simple Syrup', checked: true, createdAt: '2025-12-10' },
        ];

        (shoppingListApi.getItems as any).mockResolvedValue(mockItems);

        await useStore.getState().fetchShoppingListItems();

        const state = useStore.getState();
        expect(state.shoppingListItems).toEqual(mockItems);
      });

      it('should handle fetch error', async () => {
        const { shoppingListApi } = await import('./api');

        (shoppingListApi.getItems as any).mockRejectedValue(new Error('Network error'));

        // getErrorMessage extracts error.message from Error instances
        await expect(useStore.getState().fetchShoppingListItems()).rejects.toThrow('Network error');
      });
    });

    describe('addShoppingListItem', () => {
      it('should add item to state', async () => {
        const { shoppingListApi } = await import('./api');
        const newItem = { id: 1, name: 'Angostura Bitters', checked: false, createdAt: '2025-12-10' };

        (shoppingListApi.addItem as any).mockResolvedValue(newItem);

        await useStore.getState().addShoppingListItem('Angostura Bitters');

        const state = useStore.getState();
        expect(state.shoppingListItems).toHaveLength(1);
        expect(state.shoppingListItems[0]).toEqual(newItem);
      });

      it('should prepend new item to list', async () => {
        const { shoppingListApi } = await import('./api');

        useStore.setState({
          shoppingListItems: [
            { id: 1, name: 'Existing Item', checked: false, createdAt: '2025-12-09' },
          ],
        });

        const newItem = { id: 2, name: 'New Item', checked: false, createdAt: '2025-12-10' };
        (shoppingListApi.addItem as any).mockResolvedValue(newItem);

        await useStore.getState().addShoppingListItem('New Item');

        const state = useStore.getState();
        expect(state.shoppingListItems).toHaveLength(2);
        expect(state.shoppingListItems[0]).toEqual(newItem); // New item first
        expect(state.shoppingListItems[1].name).toBe('Existing Item');
      });

      it('should handle add error', async () => {
        const { shoppingListApi } = await import('./api');

        (shoppingListApi.addItem as any).mockRejectedValue(new Error('Duplicate'));

        // getErrorMessage extracts error.message from Error instances
        await expect(useStore.getState().addShoppingListItem('Test')).rejects.toThrow('Duplicate');
      });
    });

    describe('toggleShoppingListItem', () => {
      it('should toggle item checked status', async () => {
        const { shoppingListApi } = await import('./api');

        useStore.setState({
          shoppingListItems: [
            { id: 1, name: 'Test Item', checked: false, createdAt: '2025-12-10' },
          ],
        });

        const updatedItem = { id: 1, name: 'Test Item', checked: true, createdAt: '2025-12-10' };
        (shoppingListApi.updateItem as any).mockResolvedValue(updatedItem);

        await useStore.getState().toggleShoppingListItem(1);

        const state = useStore.getState();
        expect(state.shoppingListItems[0].checked).toBe(true);
      });

      it('should do nothing for non-existent item', async () => {
        const { shoppingListApi } = await import('./api');

        useStore.setState({
          shoppingListItems: [
            { id: 1, name: 'Test Item', checked: false, createdAt: '2025-12-10' },
          ],
        });

        await useStore.getState().toggleShoppingListItem(999);

        // Should not call API for non-existent item
        expect(shoppingListApi.updateItem).not.toHaveBeenCalled();
      });
    });

    describe('removeShoppingListItem', () => {
      it('should remove item from state', async () => {
        const { shoppingListApi } = await import('./api');

        (shoppingListApi.removeItem as any).mockResolvedValue(undefined);

        useStore.setState({
          shoppingListItems: [
            { id: 1, name: 'Item 1', checked: false, createdAt: '2025-12-10' },
            { id: 2, name: 'Item 2', checked: false, createdAt: '2025-12-10' },
          ],
        });

        await useStore.getState().removeShoppingListItem(1);

        const state = useStore.getState();
        expect(state.shoppingListItems).toHaveLength(1);
        expect(state.shoppingListItems[0].id).toBe(2);
      });

      it('should handle remove error', async () => {
        const { shoppingListApi } = await import('./api');

        (shoppingListApi.removeItem as any).mockRejectedValue(new Error('Not found'));

        useStore.setState({
          shoppingListItems: [
            { id: 1, name: 'Item 1', checked: false, createdAt: '2025-12-10' },
          ],
        });

        // getErrorMessage extracts error.message from Error instances
        await expect(useStore.getState().removeShoppingListItem(1)).rejects.toThrow('Not found');
      });
    });

    describe('clearCheckedItems', () => {
      it('should remove all checked items from state', async () => {
        const { shoppingListApi } = await import('./api');

        (shoppingListApi.clearChecked as any).mockResolvedValue(2);

        useStore.setState({
          shoppingListItems: [
            { id: 1, name: 'Checked 1', checked: true, createdAt: '2025-12-10' },
            { id: 2, name: 'Unchecked', checked: false, createdAt: '2025-12-10' },
            { id: 3, name: 'Checked 2', checked: true, createdAt: '2025-12-10' },
          ],
        });

        await useStore.getState().clearCheckedItems();

        const state = useStore.getState();
        expect(state.shoppingListItems).toHaveLength(1);
        expect(state.shoppingListItems[0].name).toBe('Unchecked');
      });

      it('should handle empty list', async () => {
        const { shoppingListApi } = await import('./api');

        (shoppingListApi.clearChecked as any).mockResolvedValue(0);

        useStore.setState({
          shoppingListItems: [],
        });

        await useStore.getState().clearCheckedItems();

        const state = useStore.getState();
        expect(state.shoppingListItems).toEqual([]);
      });
    });
  });
});
