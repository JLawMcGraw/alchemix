// AlcheMix API Client
// Connects to Express backend at localhost:3000
//
// SECURITY: Uses httpOnly cookies for JWT storage (XSS protection)
// - Auth token stored in httpOnly cookie (not accessible via JavaScript)
// - CSRF token stored in regular cookie (read by JS for header inclusion)
// - All state-changing requests include X-CSRF-Token header

import axios, { AxiosInstance, AxiosError } from 'axios';
import type {
  User,
  AuthResponse,
  LoginCredentials,
  SignupCredentials,
  InventoryItem,
  InventoryItemInput,
  InventoryCategory,
  Recipe,
  Collection,
  Favorite,
  ApiResponse,
  BartenderAction,
  ChatMessage,
  ChatSummary,
  DesignedDrink,
  DrinkToDesign,
  IdentifiedBottle,
  DrinkLogEntry,
  DrinkRating,
  Experiment,
  ExperimentInput,
  IngredientMatch,
  ShoppingListResponse,
  ShoppingListStats,
  ShoppingListItem,
} from '@/types';

// In production the browser calls the website, which passes requests on to the API
// (see rewrites in next.config.js). That keeps login cookies on one domain.
const API_BASE_URL =
  process.env.NODE_ENV === 'production' ? '' : process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

/**
 * Get CSRF token from cookie
 * The csrf_token cookie is set by the server on login/signup
 * and must be included in X-CSRF-Token header for state-changing requests
 */
function getCSRFToken(): string | null {
  if (typeof document === 'undefined') return null;

  const cookies = document.cookie.split(';');
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === 'csrf_token') {
      return decodeURIComponent(value);
    }
  }
  return null;
}

// Create Axios instance
const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // CRITICAL: Send cookies with requests (httpOnly auth cookie)
});

// Request interceptor to add CSRF token
apiClient.interceptors.request.use(
  (config) => {
    // Add CSRF token to state-changing requests
    // The auth token is now in an httpOnly cookie (sent automatically)
    const method = config.method?.toUpperCase();
    if (method && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      const csrfToken = getCSRFToken();
      if (csrfToken && config.headers) {
        config.headers['X-CSRF-Token'] = csrfToken;
      }
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // Handle 401 Unauthorized (token expired or invalid)
    if (error.response?.status === 401) {
      // Clear Zustand persisted storage to reset isAuthenticated
      if (typeof window !== 'undefined') {
        localStorage.removeItem('alchemix-storage');
        // Prevent redirect loop by only redirecting if not already on login page
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }
    }

    // Handle 403 Forbidden (CSRF validation failed)
    if (error.response?.status === 403) {
      console.error('CSRF validation failed. Try logging in again.');
    }

    return Promise.reject(error);
  }
);

/**
 * Generic API Request Wrapper
 * Eliminates boilerplate by handling response unwrapping and error normalization
 */
async function request<T>(
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  url: string,
  data?: unknown,
  config?: Record<string, unknown>
): Promise<T> {
  try {
    let response;
    if (method === 'get') {
      response = await apiClient.get(url, config);
    } else if (method === 'delete') {
      // Axios delete requires body in config.data
      response = await apiClient.delete(url, { ...config, data });
    } else {
      response = await apiClient[method](url, data, config);
    }

    // Unwrap nested data structure (response.data.data)
    return response.data.data !== undefined ? response.data.data : response.data;
  } catch (error) {
    // Re-throw for handling by calling code
    throw error;
  }
}

// Auth API
/** A chat with the bartender, as it is in an export file */
interface ExportedChat {
  created_at: string;
  updated_at: string;
  messages: (Omit<ChatMessage, 'timestamp'> & { created_at: string })[];
}

interface ExportedShoppingItem {
  name: string;
  checked: boolean;
  created_at: string;
}

export const authApi = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return request<AuthResponse>('post', '/auth/login', credentials);
  },

  async signup(credentials: SignupCredentials): Promise<AuthResponse> {
    return request<AuthResponse>('post', '/auth/signup', credentials);
  },

  async me(): Promise<User> {
    return request<User>('get', '/auth/me');
  },

  async logout(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async verifyEmail(token: string): Promise<{ message: string }> {
    return request<{ message: string }>('post', '/auth/verify-email', { token });
  },

  async resendVerification(): Promise<{ message: string }> {
    return request<{ message: string }>('post', '/auth/resend-verification');
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    return request<{ message: string }>('post', '/auth/forgot-password', { email });
  },

  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    return request<{ message: string }>('post', '/auth/reset-password', { token, password });
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return request<{ message: string }>('post', '/auth/change-password', { currentPassword, newPassword });
  },

  async deleteAccount(password: string): Promise<{ message: string }> {
    return request<{ message: string }>('delete', '/auth/account', { password });
  },

  async exportData(): Promise<{
    user: User;
    inventory: InventoryItem[];
    recipes: Recipe[];
    favorites: Favorite[];
    collections: Collection[];
    drinkLog: DrinkLogEntry[];
    experiments: Experiment[];
    chats: ExportedChat[];
    shoppingList: ExportedShoppingItem[];
    customGlasses: { name: string; created_at: string }[];
    tasteNotes: string;
    exportedAt: string;
  }> {
    return request('get', '/auth/export');
  },

  async importData(
    data: {
      inventory?: InventoryItem[];
      recipes?: Recipe[];
      favorites?: Favorite[];
      collections?: Collection[];
      drinkLog?: DrinkLogEntry[];
      experiments?: Experiment[];
      chats?: ExportedChat[];
      shoppingList?: ExportedShoppingItem[];
      customGlasses?: { name: string; created_at: string }[];
      tasteNotes?: string;
    },
    options?: { overwrite?: boolean }
  ): Promise<{
    imported: {
      inventory: number;
      recipes: number;
      favorites: number;
      collections: number;
      /** Drinks made and tasting results */
      notebook: number;
      chats: number;
      shoppingList: number;
    };
  }> {
    return request('post', '/auth/import', { data, options });
  },
};

export interface InventoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

type InventoryQueryParams = {
  category?: InventoryCategory;
  page?: number;
  limit?: number;
  /** Only items with a stock number above 0 */
  inStock?: boolean;
};

// Inventory API (uses new /api/inventory-items endpoint)
export const inventoryApi = {
  async getAll(params?: InventoryQueryParams): Promise<{
    items: InventoryItem[];
    pagination?: InventoryPagination;
  }> {
    const searchParams = new URLSearchParams();
    if (params?.category) {
      searchParams.set('category', params.category);
    }
    if (params?.page) {
      searchParams.set('page', params.page.toString());
    }
    if (params?.limit) {
      searchParams.set('limit', params.limit.toString());
    }
    if (params?.inStock) {
      searchParams.set('inStock', 'true');
    }

    const queryString = searchParams.toString();
    const url = `/api/inventory-items${queryString ? `?${queryString}` : ''}`;
    const { data } = await apiClient.get<{
      success: boolean;
      data: InventoryItem[];
      pagination?: InventoryPagination;
    }>(url);

    return {
      items: data.data ?? [],
      pagination: data.pagination,
    };
  },

  async getCategoryCounts(options?: { inStock?: boolean }): Promise<Record<string, number>> {
    const { data } = await apiClient.get<{
      success: boolean;
      data: Record<string, number>;
    }>(`/api/inventory-items/category-counts${options?.inStock ? '?inStock=true' : ''}`);
    return data.data;
  },

  async add(item: InventoryItemInput): Promise<InventoryItem> {
    return request<InventoryItem>('post', '/api/inventory-items', item);
  },

  async update(id: number, item: Partial<InventoryItemInput>): Promise<InventoryItem> {
    return request<InventoryItem>('put', `/api/inventory-items/${id}`, item);
  },

  async delete(id: number): Promise<void> {
    return request<void>('delete', `/api/inventory-items/${id}`);
  },

  /** Add to (or, with a negative delta, take from) an item's stock */
  async adjustStock(id: number, delta: number): Promise<InventoryItem> {
    return request<InventoryItem>('patch', `/api/inventory-items/${id}/stock`, { delta });
  },

  /** Merge duplicates into one item: stock is added up and the others are deleted */
  async merge(keepId: number, removeIds: number[]): Promise<InventoryItem> {
    return request<InventoryItem>('post', '/api/inventory-items/merge', { keepId, removeIds });
  },

  /** Delete items while the page is closing, when a normal request would be cancelled */
  deleteOnPageExit(ids: number[]): void {
    const csrfToken = getCSRFToken();
    void fetch(`${API_BASE_URL}/api/inventory-items/bulk`, {
      method: 'DELETE',
      body: JSON.stringify({ ids }),
      credentials: 'include',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
    }).catch(() => undefined);
  },

  async deleteBulk(ids: number[]): Promise<{ deleted: number }> {
    const { data } = await apiClient.delete<{ success: boolean; deleted: number; message: string }>(
      '/api/inventory-items/bulk',
      { data: { ids } }
    );
    return { deleted: data.deleted };
  },

  async importCSV(file: File): Promise<{ success: boolean; imported: number; failed: number; errors?: Array<{ row: number; error: string }> }> {
    const formData = new FormData();
    formData.append('file', file);

    const { data } = await apiClient.post<{ success: boolean; imported: number; failed: number; errors?: Array<{ row: number; error: string }> }>(
      '/api/inventory-items/import',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return data;
  },

  async uploadItemImage(itemId: number, file: File): Promise<string> {
    const formData = new FormData();
    formData.append('image', file);
    const csrfToken = getCSRFToken();

    const response = await fetch(`${API_BASE_URL}/api/inventory-items/${itemId}/image`, {
      method: 'POST',
      body: formData,
      credentials: 'include',
      headers: {
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
    });

    if (!response.ok) {
      throw new Error('Failed to upload image');
    }

    const data = await response.json();
    return data.data.image_path;
  },

  async deleteItemImage(itemId: number): Promise<void> {
    const csrfToken = getCSRFToken();

    const response = await fetch(`${API_BASE_URL}/api/inventory-items/${itemId}/image`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
    });

    if (!response.ok) {
      throw new Error('Failed to delete image');
    }
  },
};

// Recipe API
/** What the user can say about a drink they made */
export interface MadeDetails {
  rating?: DrinkRating;
  note?: string;
  bottles?: string[];
}

export const recipeApi = {
  async getAll(
    page: number = 1,
    limit: number = 50,
    options?: { search?: string; masteryIds?: number[] }
  ): Promise<{
    recipes: Recipe[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    }
  }> {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(limit));

    if (options?.search) {
      params.set('search', options.search);
    }
    if (options?.masteryIds && options.masteryIds.length > 0) {
      params.set('masteryIds', options.masteryIds.join(','));
    }

    const { data } = await apiClient.get<{
      success: boolean;
      data: Recipe[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    }>(`/api/recipes?${params.toString()}`);
    return { recipes: data.data, pagination: data.pagination };
  },

  async add(recipe: Recipe): Promise<Recipe> {
    const { data } = await apiClient.post<{ success: boolean; data: Recipe }>('/api/recipes', recipe);
    return data.data;
  },

  async update(id: number, recipe: Partial<Recipe>): Promise<Recipe> {
    const { data } = await apiClient.put<{ success: boolean; data: Recipe }>(`/api/recipes/${id}`, recipe);
    return data.data;
  },

  async delete(id: number): Promise<void> {
    await apiClient.delete(`/api/recipes/${id}`);
  },

  /** Records one more time made, with what the user thought of it if they said */
  async markMade(id: number, details?: MadeDetails): Promise<{ times_made: number; last_made_at: string | null }> {
    const { data } = await apiClient.post<{ success: boolean; data: { times_made: number; last_made_at: string | null } }>(
      `/api/recipes/${id}/made`,
      details
    );
    return data.data;
  },

  /** Which of the user's bottles to use for each ingredient line, best first */
  async getBottles(id: number): Promise<IngredientMatch[]> {
    const { data } = await apiClient.get<{ success: boolean; data: IngredientMatch[] }>(`/api/recipes/${id}/bottles`);
    return data.data ?? [];
  },

  async unmarkMade(id: number): Promise<{ times_made: number; last_made_at: string | null }> {
    const { data } = await apiClient.delete<{ success: boolean; data: { times_made: number; last_made_at: string | null } }>(`/api/recipes/${id}/made`);
    return data.data;
  },

  /**
   * Email this recipe to the logged-in user's own account address.
   * @param image - Optional PNG data URL ("data:image/png;base64,...") to attach
   */
  async emailRecipe(id: number, image?: string): Promise<void> {
    await apiClient.post(`/api/recipes/${id}/email`, { image });
  },

  async deleteBulk(ids: number[]): Promise<{ deleted: number }> {
    const { data } = await apiClient.delete<{ success: boolean; deleted: number }>('/api/recipes/bulk', {
      data: { ids },
    });
    return { deleted: data.deleted };
  },

  async deleteAll(): Promise<{ deleted: number; message: string }> {
    const { data } = await apiClient.delete<{ success: boolean; deleted: number; message: string }>('/api/recipes/all');
    return { deleted: data.deleted, message: data.message };
  },

  async bulkMove(recipeIds: number[], collectionId: number | null): Promise<{ moved: number; message: string }> {
    const { data } = await apiClient.post<{ success: boolean; moved: number; message: string }>(
      '/api/recipes/bulk-move',
      { recipeIds, collectionId }
    );
    return { moved: data.moved, message: data.message };
  },

  async importCSV(file: File, collectionId?: number): Promise<{ imported: number; failed: number; errors?: Array<{ row: number; error: string }> }> {
    const formData = new FormData();
    formData.append('file', file);
    if (collectionId) {
      formData.append('collection_id', collectionId.toString());
    }

    const { data } = await apiClient.post<{ success: boolean; imported: number; failed: number; errors?: Array<{ row: number; error: string }> }>(
      '/api/recipes/import',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return { imported: data.imported, failed: data.failed, errors: data.errors };
  },

  /**
   * Seed classic cocktail recipes for first-time users
   * Called once on first login to add 100+ classic recipes
   */
  async seedClassics(): Promise<{ seeded: boolean; count: number; message: string }> {
    const { data } = await apiClient.post<{ 
      success: boolean; 
      seeded: boolean; 
      count: number; 
      message: string 
    }>('/api/recipes/seed-classics');
    return { seeded: data.seeded, count: data.count, message: data.message };
  },

  /**
   * Get classic cocktail data for onboarding preview (PUBLIC - no auth required)
   * Returns recipes with pre-computed 'requires' array for ingredient matching
   */
  async getClassics(): Promise<ClassicRecipe[]> {
    const { data } = await apiClient.get<{ 
      success: boolean; 
      data: ClassicRecipe[] 
    }>('/api/recipes/classics');
    return data.data;
  },
};

/**
 * Classic recipe type for onboarding
 * Includes 'requires' array for matching against user's element selection
 */
export interface ClassicRecipe {
  name: string;
  ingredients: string[];
  instructions: string;
  glass: string;
  spirit_type: string;
  requires: string[]; // Element symbols (e.g., ['Gn', 'Sv', 'Cp'] for Negroni)
}

// Custom Glasses API
export interface CustomGlass {
  id: number;
  user_id: number;
  name: string;
  created_at: string;
}

export const glassesApi = {
  async getAll(): Promise<CustomGlass[]> {
    const { data } = await apiClient.get<{ success: boolean; data: CustomGlass[] }>('/api/glasses');
    return data.data;
  },

  async add(name: string): Promise<CustomGlass> {
    const { data } = await apiClient.post<{ success: boolean; data: CustomGlass }>('/api/glasses', { name });
    return data.data;
  },

  async delete(id: number): Promise<void> {
    await apiClient.delete(`/api/glasses/${id}`);
  },
};

// Collections API
export const collectionsApi = {
  async getAll(): Promise<Collection[]> {
    const { data } = await apiClient.get<{ success: boolean; data: Collection[] }>('/api/collections');
    return data.data;
  },

  async add(collection: Collection): Promise<Collection> {
    const { data } = await apiClient.post<{ success: boolean; data: Collection }>('/api/collections', collection);
    return data.data;
  },

  async update(id: number, collection: Partial<Collection>): Promise<Collection> {
    const { data } = await apiClient.put<{ success: boolean; data: Collection }>(`/api/collections/${id}`, collection);
    return data.data;
  },

  async delete(id: number, options?: { deleteRecipes?: boolean }): Promise<{ recipesDeleted?: number }> {
    const params = options?.deleteRecipes ? '?deleteRecipes=true' : '';
    const { data } = await apiClient.delete<{ success: boolean; message: string; recipesDeleted?: number }>(
      `/api/collections/${id}${params}`
    );
    return { recipesDeleted: data.recipesDeleted };
  },
};

// Notebook API
export const notebookApi = {
  async get(): Promise<{ log: DrinkLogEntry[]; experiments: Experiment[] }> {
    const { data } = await apiClient.get<{ success: boolean; data: { log: DrinkLogEntry[]; experiments: Experiment[] } }>('/api/notebook');
    return data.data;
  },

  async addExperiment(experiment: ExperimentInput): Promise<Experiment> {
    const { data } = await apiClient.post<{ success: boolean; data: Experiment }>('/api/notebook/experiments', experiment);
    return data.data;
  },

  async deleteExperiment(id: number): Promise<void> {
    await apiClient.delete(`/api/notebook/experiments/${id}`);
  },
};

// Shopping List API
export const shoppingListApi = {
  async getSmart(): Promise<ShoppingListResponse> {
    const { data } = await apiClient.get<{
      success: boolean;
      data: ShoppingListResponse['data'];
      stats: ShoppingListResponse['stats'];
      craftableRecipes?: ShoppingListResponse['craftableRecipes'];
      nearMissRecipes?: ShoppingListResponse['nearMissRecipes'];
      needFewRecipes?: ShoppingListResponse['needFewRecipes'];
      majorGapsRecipes?: ShoppingListResponse['majorGapsRecipes'];
      readiness?: ShoppingListResponse['readiness'];
    }>('/api/shopping-list/smart?_t=' + Date.now()); // Cache-busting timestamp

    const defaultStats: ShoppingListStats = {
      totalRecipes: 0,
      craftable: 0,
      nearMisses: 0,
      inventoryItems: 0,
    };

    return {
      data: data.data ?? [],
      stats: data.stats ?? defaultStats,
      craftableRecipes: data.craftableRecipes ?? [],
      nearMissRecipes: data.nearMissRecipes ?? [],
      needFewRecipes: data.needFewRecipes ?? [],
      majorGapsRecipes: data.majorGapsRecipes ?? [],
      readiness: data.readiness ?? [],
    };
  },

  // Shopping List Items CRUD
  async getItems(): Promise<ShoppingListItem[]> {
    const { data } = await apiClient.get<{ success: boolean; data: ShoppingListItem[] }>('/api/shopping-list/items');
    return data.data;
  },

  async addItem(name: string): Promise<ShoppingListItem> {
    const { data } = await apiClient.post<{ success: boolean; data: ShoppingListItem }>('/api/shopping-list/items', { name });
    return data.data;
  },

  async updateItem(id: number, updates: { checked?: boolean; name?: string }): Promise<ShoppingListItem> {
    const { data } = await apiClient.put<{ success: boolean; data: ShoppingListItem }>(`/api/shopping-list/items/${id}`, updates);
    return data.data;
  },

  async removeItem(id: number): Promise<void> {
    await apiClient.delete(`/api/shopping-list/items/${id}`);
  },

  async clearChecked(): Promise<number> {
    const { data } = await apiClient.delete<{ success: boolean; deleted: number }>('/api/shopping-list/items/checked');
    return data.deleted;
  },
};

// Favorites API
export const favoritesApi = {
  async getAll(): Promise<Favorite[]> {
    const { data } = await apiClient.get<{ success: boolean; data: Favorite[] }>('/api/favorites');
    return data.data;
  },

  async add(recipeName: string, recipeId?: number): Promise<Favorite> {
    const { data } = await apiClient.post<{ success: boolean; data: Favorite }>('/api/favorites', {
      recipe_name: recipeName,
      recipe_id: recipeId
    });
    return data.data;
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/api/favorites/${id}`);
  },
};

// AI API
export const aiApi = {
  /**
   * Send a message and stream the reply (Server-Sent Events).
   * Resolves with the chat it was saved in; rejects with a user-friendly message.
   *
   * @param chatId - The open chat, or null to start a new one
   */
  async sendMessageStream(
    message: string,
    chatId: number | null,
    handlers: { onText: (text: string) => void; onAction: (action: BartenderAction) => void }
  ): Promise<number> {
    const csrfToken = getCSRFToken();

    const response = await fetch(`${API_BASE_URL}/api/messages/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ message, chatId }),
    });

    if (!response.ok || !response.body) {
      const errorData = await response.json().catch(() => null);
      throw new Error(errorData?.error || "Couldn't reach the bartender. Please try again.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      // Events end with a blank line and can be split across network chunks
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';

      for (const event of events) {
        const data = JSON.parse(event.replace(/^data: /, ''));
        if (data.error) throw new Error(data.error);
        if (data.done) return data.chatId;
        if (data.text) handlers.onText(data.text);
        if (data.action) handlers.onAction(data.action);
      }
    }

    throw new Error('The connection dropped before the bartender finished. Please try again.');
  },

  /** A saved chat and the taste notes. Without a chat id, the chat used last. */
  async getChat(chatId?: number): Promise<{ chatId: number | null; messages: ChatMessage[]; tasteNotes: string }> {
    const { data } = await apiClient.get<{
      data: { chatId: number | null; messages: ChatMessage[]; tasteNotes: string };
    }>('/api/messages/history', { params: { chatId } });
    return data.data;
  },

  /** Every saved chat, the one used last first */
  async listChats(): Promise<ChatSummary[]> {
    const { data } = await apiClient.get<{ data: ChatSummary[] }>('/api/messages/chats');
    return data.data;
  },

  async deleteChat(chatId: number): Promise<void> {
    await apiClient.delete(`/api/messages/chats/${chatId}`);
  },

  async saveTasteNotes(notes: string): Promise<string> {
    const { data } = await apiClient.put<{ data: { tasteNotes: string } }>('/api/messages/taste-notes', { notes });
    return data.data.tasteNotes;
  },

  async getDashboardInsight(): Promise<string> {
    const { data } = await apiClient.get<{ data: { insight: string } }>('/api/messages/dashboard-insight');
    return data.data.insight;
  },

  /** Make a drink, or change or judge the one in the builder. Rejects with a user-friendly message. */
  async designDrink(request: string, drink: DrinkToDesign, onlyOwnBottles: boolean): Promise<DesignedDrink> {
    try {
      const { data } = await apiClient.post<{ data: DesignedDrink }>('/api/messages/design-drink', { request, drink, onlyOwnBottles }, { timeout: 120000 });
      return data.data;
    } catch (error) {
      const reason = axios.isAxiosError<{ error?: unknown }>(error) ? error.response?.data?.error : null;
      throw new Error(typeof reason === 'string' ? reason : "Couldn't reach the bartender. Please try again.");
    }
  },

  /** Read a bottle's details from a photo of its label. */
  async identifyBottle(photo: Blob): Promise<IdentifiedBottle> {
    const formData = new FormData();
    formData.append('image', photo, 'label.jpg');
    const csrfToken = getCSRFToken();

    const response = await fetch(`${API_BASE_URL}/api/messages/identify-bottle`, {
      method: 'POST',
      body: formData,
      credentials: 'include',
      headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data) {
      throw new Error(result?.error || "Couldn't read that photo. Please try again.");
    }
    return result.data;
  },
};

export default apiClient;
