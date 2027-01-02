/**
 * Domain Types - Core business entities shared across frontend and backend
 *
 * These types represent the core domain model of AlcheMix.
 * They are intentionally database-agnostic and focus on business logic.
 */

// ═══════════════════════════════════════════════════════════════════════════
// USER & AUTHENTICATION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * User entity (public-facing fields only)
 * Backend may extend this with password_hash, tokens, etc.
 */
export interface User {
  id: number;
  email: string;
  is_verified?: boolean;
  has_seeded_classics?: boolean;
  password_changed_at?: string | null;
  created_at?: string;
}

/**
 * Login credentials for authentication
 */
export interface LoginCredentials {
  email: string;
  password: string;
}

/**
 * Signup credentials for registration
 */
export interface SignupCredentials {
  email: string;
  password: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// INVENTORY
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Inventory item categories
 */
export type InventoryCategory =
  | 'spirit'
  | 'liqueur'
  | 'wine'
  | 'beer'
  | 'bitters'
  | 'mixer'
  | 'syrup'
  | 'garnish'
  | 'pantry';

/**
 * Periodic Table Group (Column) - What the ingredient DOES
 */
export type PeriodicGroup = 'Base' | 'Bridge' | 'Modifier' | 'Sweetener' | 'Reagent' | 'Catalyst';

/**
 * Periodic Table Period (Row) - Where the ingredient COMES FROM
 */
export type PeriodicPeriod = 'Agave' | 'Cane' | 'Grain' | 'Grape' | 'Fruit' | 'Botanic';

/**
 * Base inventory item fields (for creating/updating)
 */
export interface InventoryItemInput {
  name: string;
  category: InventoryCategory;
  type?: string;
  abv?: string | number;
  stock_number?: number;
  spirit_classification?: string;
  distillation_method?: string;
  distillery_location?: string;
  age_statement?: string;
  additional_notes?: string;
  profile_nose?: string;
  palate?: string;
  finish?: string;
  tasting_notes?: string;
  periodic_group?: PeriodicGroup | null;
  periodic_period?: PeriodicPeriod | null;
  image_path?: string | null;
}

/**
 * Full inventory item (from database)
 */
export interface InventoryItem extends InventoryItemInput {
  id: number;
  user_id: number;
  created_at: string;
}

/**
 * Backwards compatibility alias
 */
export type Bottle = InventoryItem;

// ═══════════════════════════════════════════════════════════════════════════
// RECIPES & COLLECTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Recipe collection for organizing recipes
 */
export interface Collection {
  id?: number;
  user_id?: number;
  name: string;
  description?: string;
  recipe_count?: number;
  created_at?: string;
}

/**
 * Recipe entity
 */
export interface Recipe {
  id?: number;
  user_id?: number;
  collection_id?: number;
  name: string;
  ingredients: string | string[];
  instructions?: string;
  glass?: string;
  category?: string;
  spirit_type?: string;
  compatibility?: number;
  missing?: string[];
  formula?: string;
  times_made?: number;
  last_made_at?: string | null;
  created_at?: string;
}

/**
 * Favorite recipe reference
 */
export interface Favorite {
  id?: number;
  user_id?: number;
  recipe_name: string;
  recipe_id?: number;
  created_at?: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// CHAT & MESSAGING
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Something the bartender did for the user during a reply
 */
export interface BartenderAction {
  type: 'shopping_list' | 'recipe_made' | 'recipe_saved' | 'taste_notes';
  label: string;
}

/**
 * Chat message in AI conversation
 */
export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: BartenderAction[];
  timestamp?: string;
}

/** A saved chat with the bartender, for the list of previous chats */
export interface ChatSummary {
  id: number;
  /** The first thing the user asked */
  title: string;
  updatedAt: string;
}

/** One line of a drink the bartender made */
export interface DesignedIngredient {
  name: string;
  /** Null for a garnish */
  amount: number | null;
  /** '' when counted, as in "1 egg white" */
  unit: 'oz' | 'dash' | 'tsp' | '';
  /** One of the user's bottles, as named in their bar, one worth buying, or '' */
  bottle: string;
  /** Strength of the bottle in percent, null without one */
  abv: number | null;
  /** Amounts that would still work, in the same unit */
  range: { from: number; to: number } | null;
}

/** A drink the bartender made or changed in the drink builder */
/** A syrup, infusion or the like, made before the drink */
export interface HomemadeIngredient {
  name: string;
  instructions: string;
}

export interface DesignedDrink {
  /** What the bartender says about it */
  reply: string;
  name: string;
  glass: string;
  homemade: HomemadeIngredient[];
  instructions: string;
  ingredients: DesignedIngredient[];
}

/** The drink being made, as the builder sends it */
export interface DrinkToDesign {
  name: string;
  glass: string;
  instructions: string;
  /** Lines as written in a recipe */
  ingredients: string[];
  /** The builder's own numbers, in words */
  balance: string;
}

/**
 * Bottle details read from a photo of its label. Unknown fields are empty.
 */
export interface IdentifiedBottle {
  name: string;
  category: InventoryCategory;
  type: string;
  abv: string;
  origin: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// SHOPPING LIST
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Shopping list item
 */
export interface ShoppingListItem {
  id: number;
  name: string;
  checked: boolean;
  createdAt: string;
}

/**
 * Ingredient suggestion for shopping
 */
export interface ShoppingListSuggestion {
  ingredient: string;
  unlocks: number;
  kind?: MissingKind;
  /** The user's own recipe for it, when it's homemade and they have one */
  recipeId?: number;
}

/**
 * Shopping list statistics
 */
export interface ShoppingListStats {
  totalRecipes: number;
  craftable: number;
  nearMisses: number;
  inventoryItems: number;
  missing2to3?: number;
  missing4plus?: number;
}

/** How to get a missing ingredient: at the grocery store, in the kitchen, or as a new bottle */
export type MissingKind = 'grocery' | 'homemade' | 'bottle';

/** One ingredient a drink still needs */
export interface MissingItem {
  name: string;
  kind: MissingKind;
  /** The user's own recipe for it, when it's homemade and they have one */
  recipeId?: number;
}

/**
 * How close a drink is. "store" needs only groceries, "homemade" needs something
 * made first (and maybe groceries), "one-bottle" needs a single new bottle.
 */
export type Readiness = 'ready' | 'store' | 'homemade' | 'one-bottle' | 'far';

/** How close one drink is, and what it still needs */
export interface DrinkReadiness {
  id: number;
  readiness: Readiness;
  missing: MissingItem[];
}

/** How a bottle or a basic covers one line of a recipe */
export interface IngredientMatch {
  ingredient: string;
  /** "basic" is assumed to be in every kitchen, like ice and sugar */
  status: 'have' | 'basic' | 'missing';
  /** The user's bottles that work, best first */
  bottles: { name: string; isCloseMatch: boolean; /** What it tastes like, in one short line */ note?: string }[];
}

/**
 * Recipe that can be crafted with current inventory
 */
export interface CraftableRecipe {
  id: number;
  name: string;
  ingredients: string[];
}

/**
 * Recipe missing one ingredient
 */
export interface NearMissRecipe {
  id: number;
  name: string;
  ingredients: string[];
  missingIngredient: string;
}

/**
 * Recipe missing 2-3 ingredients
 */
export interface NeedFewRecipe {
  id: number;
  name: string;
  ingredients: string[];
  missingCount: number;
  missingIngredients?: string[];
}

/**
 * Recipe missing 4+ ingredients
 */
export interface MajorGapsRecipe {
  id: number;
  name: string;
  ingredients: string[];
  missingCount: number;
  missingIngredients?: string[];
}

// ═══════════════════════════════════════════════════════════════════════════
// LAB NOTEBOOK
// ═══════════════════════════════════════════════════════════════════════════

/** 1 not for me, 2 good, 3 loved it */
export type DrinkRating = 1 | 2 | 3;

/** One time the user made a drink */
export interface DrinkLogEntry {
  id: number;
  /** Null once the recipe is deleted */
  recipe_id: number | null;
  recipe_name: string;
  rating: DrinkRating | null;
  note: string | null;
  bottles: string[];
  made_at: string;
}

/** The result of tasting two versions of a drink side by side */
export interface ExperimentInput {
  title: string;
  recipe_a_id: number | null;
  recipe_b_id: number | null;
  label_a: string;
  label_b: string;
  winner: 'a' | 'b' | 'tie';
  note: string | null;
}

export interface Experiment extends ExperimentInput {
  id: number;
  created_at: string;
}
