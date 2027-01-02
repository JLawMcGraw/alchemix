// AlcheMix Frontend Types
// Re-exports shared types and defines frontend-specific types

// Re-export all shared types from @alchemix/types
export type {
  // User & Auth
  User,
  LoginCredentials,
  SignupCredentials,

  // Inventory
  InventoryCategory,
  PeriodicGroup,
  PeriodicPeriod,
  InventoryItemInput,
  InventoryItem,
  Bottle,

  // Recipes & Collections
  Collection,
  Recipe,
  Favorite,

  // Chat
  ChatMessage,
  ChatSummary,
  BartenderAction,
  DesignedDrink,
  DrinkToDesign,
  HomemadeIngredient,
  IdentifiedBottle,

  // Shopping List
  ShoppingListItem,
  ShoppingListSuggestion,
  ShoppingListStats,
  CraftableRecipe,
  NearMissRecipe,
  NeedFewRecipe,
  MajorGapsRecipe,
  MissingItem,
  MissingKind,
  Readiness,
  DrinkReadiness,
  IngredientMatch,

  // Notebook
  DrinkRating,
  DrinkLogEntry,
  Experiment,
  ExperimentInput,
} from '@alchemix/types';

export type {
  // API types
  ApiResponse,
  PaginationMetadata,
  AuthResponse,
  ShoppingListResponse,
} from '@alchemix/types';

// ═══════════════════════════════════════════════════════════════════════════
// FRONTEND-SPECIFIC TYPES
// ═══════════════════════════════════════════════════════════════════════════
