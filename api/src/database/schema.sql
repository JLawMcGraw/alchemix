-- AlcheMix PostgreSQL Schema
--
-- This schema creates all tables required for the AlcheMix application.
-- Safe to run multiple times (uses IF NOT EXISTS).
--
-- Tables:
--   users                    - User authentication and accounts
--   inventory_items          - User's bar inventory
--   collections              - Recipe organization/grouping
--   recipes                  - Cocktail recipe library
--   favorites                - User's saved favorite recipes
--   shopping_list_items      - Shopping list
--   custom_glasses           - User-defined glassware types
--   inventory_classifications - Periodic table manual overrides
--   token_blacklist          - Revoked JWT tokens

-- ============================================================================
-- USERS TABLE
-- ============================================================================
-- Stores user authentication credentials and profile data.
--
-- Security Notes:
-- - Passwords are hashed with bcrypt (10 rounds)
-- - token_version increments on password change (invalidates all tokens)
-- - Email verification required before full access

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),

  -- Token versioning (for logout all devices, password changes)
  token_version INTEGER NOT NULL DEFAULT 0,

  -- Email verification
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_token TEXT,
  verification_token_expires TIMESTAMP,

  -- Password reset
  reset_token TEXT,
  reset_token_expires TIMESTAMP,

  -- Onboarding flags
  has_seeded_classics BOOLEAN NOT NULL DEFAULT FALSE
);

-- ============================================================================
-- INVENTORY ITEMS TABLE
-- ============================================================================
-- Stores user's bar inventory including spirits, mixers, garnishes, etc.
--
-- Categories: spirit, liqueur, wine, beer, bitters, mixer, syrup, garnish, pantry

CREATE TABLE IF NOT EXISTS inventory_items (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Required fields
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('spirit', 'liqueur', 'wine', 'beer', 'bitters', 'mixer', 'syrup', 'garnish', 'pantry')),

  -- Item details
  type TEXT,
  abv TEXT,
  stock_number INTEGER,
  spirit_classification TEXT,
  distillation_method TEXT,
  distillery_location TEXT,
  age_statement TEXT,
  additional_notes TEXT,

  -- Tasting notes
  profile_nose TEXT,
  palate TEXT,
  finish TEXT,
  tasting_notes TEXT,

  -- Periodic Table of Mixology tags
  periodic_group TEXT CHECK (periodic_group IN ('Base', 'Bridge', 'Modifier', 'Sweetener', 'Reagent', 'Catalyst')),
  periodic_period TEXT CHECK (periodic_period IN ('Agave', 'Cane', 'Grain', 'Grape', 'Fruit', 'Botanic')),

  -- Bottle photo
  image_path TEXT,

  created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- COLLECTIONS TABLE
-- ============================================================================
-- Stores user's recipe collections (books/groups for organizing recipes).

CREATE TABLE IF NOT EXISTS collections (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (user_id, name)
);

-- ============================================================================
-- RECIPES TABLE
-- ============================================================================
-- Stores user's cocktail recipe collection.
--
-- Ingredients are stored as JSON string for flexibility.

CREATE TABLE IF NOT EXISTS recipes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,

  -- Recipe details
  name TEXT NOT NULL,
  ingredients TEXT NOT NULL,  -- JSON string array
  instructions TEXT,
  glass TEXT,
  category TEXT,

  -- Mark-as-made tracking (drives "haven't tried" filtering in the AI bartender)
  times_made INTEGER NOT NULL DEFAULT 0,
  last_made_at TIMESTAMP,

  -- When this recipe was last shown by the AI bartender (cross-session novelty)
  last_recommended_at TIMESTAMP,

  created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- FAVORITES TABLE
-- ============================================================================
-- Stores user's favorited recipes (bookmarks).
--
-- Both recipe_name (denormalized) and recipe_id (reference) stored.
-- If recipe is deleted, favorite remains but recipe_id becomes NULL.

CREATE TABLE IF NOT EXISTS favorites (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_name TEXT NOT NULL,
  recipe_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- SHOPPING LIST ITEMS TABLE
-- ============================================================================
-- Stores user's shopping list items (ingredients to buy).

CREATE TABLE IF NOT EXISTS shopping_list_items (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  checked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- CUSTOM GLASSES TABLE
-- ============================================================================
-- Stores user-defined glassware types beyond the default set.

CREATE TABLE IF NOT EXISTS custom_glasses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (user_id, name)
);

-- ============================================================================
-- INVENTORY CLASSIFICATIONS TABLE
-- ============================================================================
-- Stores user manual overrides for Periodic Table classifications.
-- Auto-classification handles most items; this stores exceptions only.
--
-- group_num: 1=Base, 2=Bridge, 3=Modifier, 4=Sweetener, 5=Reagent, 6=Catalyst
-- period_num: 1=Agave, 2=Cane, 3=Grain, 4=Grape, 5=Fruit, 6=Botanic

CREATE TABLE IF NOT EXISTS inventory_classifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  inventory_item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  group_num INTEGER NOT NULL CHECK (group_num BETWEEN 1 AND 6),
  period_num INTEGER NOT NULL CHECK (period_num BETWEEN 1 AND 6),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (user_id, inventory_item_id)
);

-- ============================================================================
-- TOKEN BLACKLIST TABLE
-- ============================================================================
-- Persists revoked JWT tokens so revocations survive restarts.
-- Tokens are cleaned up after expiry by background job.

CREATE TABLE IF NOT EXISTS token_blacklist (
  token TEXT PRIMARY KEY,
  expires_at BIGINT NOT NULL  -- Unix timestamp (seconds)
);

-- ============================================================================
-- MIGRATIONS (add new columns to existing tables)
-- ============================================================================
-- These run after table creation to add columns that may not exist in older databases.

-- Add has_seeded_classics column to existing users table if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'has_seeded_classics'
  ) THEN
    ALTER TABLE users ADD COLUMN has_seeded_classics BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
END
$$;

-- Add mark-as-made tracking to recipes for existing databases
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'recipes' AND column_name = 'times_made'
  ) THEN
    ALTER TABLE recipes ADD COLUMN times_made INTEGER NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'recipes' AND column_name = 'last_made_at'
  ) THEN
    ALTER TABLE recipes ADD COLUMN last_made_at TIMESTAMP;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'recipes' AND column_name = 'last_recommended_at'
  ) THEN
    ALTER TABLE recipes ADD COLUMN last_recommended_at TIMESTAMP;
  END IF;
END
$$;

-- ============================================================================
-- INDEXES
-- ============================================================================
-- Performance indexes for common query patterns.

-- Core lookup indexes (user data isolation)
CREATE INDEX IF NOT EXISTS idx_inventory_items_user_id ON inventory_items(user_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_category ON inventory_items(category);
CREATE INDEX IF NOT EXISTS idx_collections_user_id ON collections(user_id);
CREATE INDEX IF NOT EXISTS idx_recipes_user_id ON recipes(user_id);
CREATE INDEX IF NOT EXISTS idx_recipes_collection_id ON recipes(collection_id);
CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_favorites_recipe_id ON favorites(recipe_id);
CREATE INDEX IF NOT EXISTS idx_shopping_list_items_user_id ON shopping_list_items(user_id);
CREATE INDEX IF NOT EXISTS idx_custom_glasses_user_id ON custom_glasses(user_id);

-- Inventory classifications indexes (Periodic Table V2)
CREATE INDEX IF NOT EXISTS idx_inventory_classifications_user ON inventory_classifications(user_id);
CREATE INDEX IF NOT EXISTS idx_inventory_classifications_item ON inventory_classifications(inventory_item_id);

-- Token blacklist index (fast expiry lookups for cleanup)
CREATE INDEX IF NOT EXISTS idx_token_blacklist_expires ON token_blacklist(expires_at);

-- User verification/reset token indexes (fast token lookups)
CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token);
CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token);

-- Composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_recipes_user_category ON recipes(user_id, category);
CREATE INDEX IF NOT EXISTS idx_inventory_user_category ON inventory_items(user_id, category);

-- Unique composite index to prevent duplicate favorites
CREATE UNIQUE INDEX IF NOT EXISTS idx_favorites_user_recipe ON favorites(user_id, recipe_id) WHERE recipe_id IS NOT NULL;

-- Password change tracking (read by login and /auth/me)
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP;

-- What the bartender remembers about the user's taste (user-editable)
ALTER TABLE users ADD COLUMN IF NOT EXISTS taste_notes TEXT;

-- ============================================================================
-- CHATS
-- ============================================================================
-- Conversations with the bartender. The one used last is opened first.

CREATE TABLE IF NOT EXISTS chats (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chats_user_id ON chats(user_id, updated_at);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  actions JSONB NOT NULL DEFAULT '[]',  -- things the bartender did, e.g. "Added Campari"
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id ON chat_messages(user_id, id);

ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS chat_id INTEGER REFERENCES chats(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat_id ON chat_messages(chat_id, id);

-- Messages from when each user had a single conversation become their first chat
WITH moved AS (
  INSERT INTO chats (user_id, created_at, updated_at)
  SELECT user_id, COALESCE(MIN(created_at), NOW()), COALESCE(MAX(created_at), NOW())
  FROM chat_messages WHERE chat_id IS NULL GROUP BY user_id
  RETURNING id, user_id
)
UPDATE chat_messages SET chat_id = moved.id
FROM moved WHERE chat_messages.user_id = moved.user_id AND chat_messages.chat_id IS NULL;

-- Recipes the bartender has brought up. Kept when a new chat starts, so that it
-- can suggest something different next time.
CREATE TABLE IF NOT EXISTS bartender_suggestions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  suggested_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, recipe_id)
);

-- ============================================================================
-- LAB NOTEBOOK
-- ============================================================================
-- What the user thought of the drinks they made. The recipe's name is kept as
-- well, so that notes outlive a recipe that is deleted or imported again.
CREATE TABLE IF NOT EXISTS drink_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
  recipe_name TEXT NOT NULL,
  rating SMALLINT CHECK (rating BETWEEN 1 AND 3),  -- 1 not for me, 2 good, 3 loved it
  note TEXT,
  bottles JSONB NOT NULL DEFAULT '[]',  -- names of the bottles used
  made_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_drink_log_user_id ON drink_log(user_id, made_at DESC);

-- Side-by-side tastings: two versions of a drink, or one drink with two bottles
CREATE TABLE IF NOT EXISTS experiments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  recipe_a_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
  recipe_b_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
  label_a TEXT NOT NULL,
  label_b TEXT NOT NULL,
  winner TEXT NOT NULL CHECK (winner IN ('a', 'b', 'tie')),
  note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_experiments_user_id ON experiments(user_id, created_at DESC);
