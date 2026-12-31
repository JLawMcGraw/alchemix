/**
 * Recipes Slice
 * Manages recipes, collections, favorites, and custom glasses state and CRUD operations
 */

import { StateCreator } from 'zustand';
import type { Recipe, Collection, Favorite } from '@/types';
import { recipeApi, collectionsApi, favoritesApi, glassesApi, type CustomGlass, type MadeDetails } from '../api';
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

export interface RecipesSlice {
  // State
  recipes: Recipe[];
  collections: Collection[];
  favorites: Favorite[];
  customGlasses: CustomGlass[];
  isLoadingRecipes: boolean;

  // Recipe Actions
  fetchRecipes: (page?: number, limit?: number) => Promise<Recipe[]>;
  addRecipe: (recipe: Recipe) => Promise<void>;
  updateRecipe: (id: number, recipe: Partial<Recipe>) => Promise<void>;
  markRecipeMade: (id: number, made: boolean, details?: MadeDetails) => Promise<number>;
  deleteRecipe: (id: number) => Promise<void>;
  bulkDeleteRecipes: (ids: number[]) => Promise<number>;

  // Collection Actions
  fetchCollections: () => Promise<void>;
  addCollection: (collection: Collection) => Promise<Collection>;
  updateCollection: (id: number, collection: Partial<Collection>) => Promise<void>;
  deleteCollection: (id: number, options?: { deleteRecipes?: boolean }) => Promise<{ recipesDeleted?: number }>;

  // Favorites Actions
  fetchFavorites: () => Promise<void>;
  addFavorite: (recipeName: string, recipeId?: number) => Promise<void>;
  removeFavorite: (id: number) => Promise<void>;

  // Custom Glasses Actions
  fetchCustomGlasses: () => Promise<void>;
  addCustomGlass: (name: string) => Promise<CustomGlass>;
  deleteCustomGlass: (id: number) => Promise<void>;
}

// Request deduplication - prevents multiple concurrent fetches
let fetchRecipesPromise: Promise<Recipe[]> | null = null;

export const createRecipesSlice: StateCreator<
  RecipesSlice,
  [],
  [],
  RecipesSlice
> = (set, get) => ({
  // Initial State
  recipes: [],
  collections: [],
  favorites: [],
  customGlasses: [],
  isLoadingRecipes: false,

  // Recipe Actions
  fetchRecipes: async (page: number = 1, limit: number = 100) => {
    // Deduplicate concurrent requests for full recipe list
    if (page === 1 && fetchRecipesPromise) {
      return fetchRecipesPromise;
    }

    const fetchAll = async (): Promise<Recipe[]> => {
      set({ isLoadingRecipes: true });
      try {
        // When requesting the default page, fetch the entire collection to keep UI in sync
        if (page === 1) {
          const first = await recipeApi.getAll(1, limit);
          const aggregated: Recipe[] = Array.isArray(first.recipes) ? [...first.recipes] : [];
          // The first page says how many there are, so the rest can load together
          const pageCount = first.pagination?.hasNextPage ? first.pagination.totalPages : 1;
          const rest = await Promise.all(
            Array.from({ length: pageCount - 1 }, (_, index) => recipeApi.getAll(index + 2, limit))
          );
          for (const { recipes: pageRecipes } of rest) {
            if (Array.isArray(pageRecipes)) aggregated.push(...pageRecipes);
          }

          set({ recipes: aggregated, isLoadingRecipes: false });
          return aggregated;
        }

        // Fallback: fetch a single requested page
        const { recipes } = await recipeApi.getAll(page, limit);
        set({ recipes, isLoadingRecipes: false });
        return recipes;
      } catch (error) {
        set({ isLoadingRecipes: false });
        throw new Error(getErrorMessage(error, 'Failed to fetch recipes'));
      }
    };

    // Set up request deduplication for page 1 (full fetch)
    if (page === 1) {
      fetchRecipesPromise = fetchAll();
      fetchRecipesPromise.finally(() => {
        fetchRecipesPromise = null;
      });
      return fetchRecipesPromise;
    }

    return fetchAll();
  },

  addRecipe: async (recipe) => {
    try {
      const newRecipe = await recipeApi.add(recipe);
      set((state) => ({
        recipes: [newRecipe, ...state.recipes],
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to add recipe'));
    }
  },

  updateRecipe: async (id, recipe) => {
    try {
      const updatedRecipe = await recipeApi.update(id, recipe);
      set((state) => ({
        recipes: state.recipes.map((r) => (r.id === id ? updatedRecipe : r)),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to update recipe'));
    }
  },

  markRecipeMade: async (id, made, details) => {
    try {
      const result = made ? await recipeApi.markMade(id, details) : await recipeApi.unmarkMade(id);
      set((state) => ({
        recipes: state.recipes.map((r) =>
          r.id === id ? { ...r, times_made: result.times_made, last_made_at: result.last_made_at } : r
        ),
      }));
      return result.times_made;
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to update made status'));
    }
  },

  deleteRecipe: async (id) => {
    try {
      await recipeApi.delete(id);
      set((state) => ({
        recipes: state.recipes.filter((r) => r.id !== id),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to delete recipe'));
    }
  },

  bulkDeleteRecipes: async (ids) => {
    if (!Array.isArray(ids) || ids.length === 0) {
      return 0;
    }

    try {
      const { deleted } = await recipeApi.deleteBulk(ids);
      const idsToDelete = new Set(ids);
      set((state) => ({
        recipes: state.recipes.filter((r) => !r.id || !idsToDelete.has(r.id)),
      }));
      return deleted;
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to delete recipes'));
    }
  },

  // Collection Actions
  fetchCollections: async () => {
    try {
      const collections = await collectionsApi.getAll();
      set({ collections });
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to fetch collections'));
    }
  },

  addCollection: async (collection) => {
    try {
      const newCollection = await collectionsApi.add(collection);
      set((state) => ({
        collections: [...state.collections, newCollection],
      }));
      return newCollection;
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to add collection'));
    }
  },

  updateCollection: async (id, collection) => {
    try {
      const updatedCollection = await collectionsApi.update(id, collection);
      set((state) => ({
        collections: state.collections.map((c) =>
          c.id === id ? updatedCollection : c
        ),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to update collection'));
    }
  },

  deleteCollection: async (id, options) => {
    try {
      const result = await collectionsApi.delete(id, options);
      set((state) => {
        const newState: Partial<RecipesSlice> = {
          collections: state.collections.filter((c) => c.id !== id),
        };
        // If recipes were deleted, also remove them from state
        if (options?.deleteRecipes) {
          newState.recipes = state.recipes.filter((r) => r.collection_id !== id);
        }
        return newState as RecipesSlice;
      });
      return result;
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to delete collection'));
    }
  },

  // Favorites Actions
  fetchFavorites: async () => {
    try {
      const favorites = await favoritesApi.getAll();
      set({ favorites });
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to fetch favorites'));
    }
  },

  addFavorite: async (recipeName, recipeId?) => {
    try {
      const newFavorite = await favoritesApi.add(recipeName, recipeId);
      set((state) => ({
        favorites: [...state.favorites, newFavorite],
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to add favorite'));
    }
  },

  removeFavorite: async (id) => {
    try {
      await favoritesApi.remove(id);
      set((state) => ({
        favorites: state.favorites.filter((f) => f.id !== id),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to remove favorite'));
    }
  },

  // Custom Glasses Actions
  fetchCustomGlasses: async () => {
    try {
      const customGlasses = await glassesApi.getAll();
      set({ customGlasses });
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to fetch custom glasses'));
    }
  },

  addCustomGlass: async (name) => {
    try {
      const newGlass = await glassesApi.add(name);
      set((state) => ({
        customGlasses: [...state.customGlasses, newGlass],
      }));
      return newGlass;
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to add custom glass'));
    }
  },

  deleteCustomGlass: async (id) => {
    try {
      await glassesApi.delete(id);
      set((state) => ({
        customGlasses: state.customGlasses.filter((g) => g.id !== id),
      }));
    } catch (error) {
      throw new Error(getErrorMessage(error, 'Failed to delete custom glass'));
    }
  },
});
