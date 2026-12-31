/**
 * Account Routes
 *
 * GET /auth/me - Get current user info
 * DELETE /auth/account - Delete user account
 * GET /auth/export - Export all user data
 * POST /auth/import - Import user data
 */

import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { queryOne, queryAll, execute, transaction } from '../../database/db';
import { authMiddleware } from '../../middleware/auth';
import { importLimiter } from '../../config/rateLimiter';
import { MAX_TASTE_NOTES_LENGTH } from '../../services/bartender/chatHistory';
import { UserRow } from '../../types';
import { asyncHandler } from '../../utils/asyncHandler';
import { getClearCookieOptions } from './utils';
import { logger } from '../../utils/logger';

const router = Router();

// The values the database accepts
const PERIODIC_GROUPS = ['Base', 'Bridge', 'Modifier', 'Sweetener', 'Reagent', 'Catalyst'];
const PERIODIC_PERIODS = ['Agave', 'Cane', 'Grain', 'Grape', 'Fruit', 'Botanic'];

/**
 * GET /auth/me - Get Current User Info
 *
 * Returns information about the currently authenticated user.
 * Requires valid JWT token.
 *
 * Response (200 OK):
 * {
 *   "success": true,
 *   "data": {
 *     "id": 1,
 *     "email": "user@example.com",
 *     "created_at": "2025-11-10T14:32:05.123Z",
 *     "is_verified": true
 *   }
 * }
 */
router.get('/me', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  // Fetch user from database (include has_seeded_classics for onboarding state)
  const user = await queryOne<UserRow>(
    'SELECT id, email, created_at, is_verified, has_seeded_classics, password_changed_at FROM users WHERE id = $1',
    [userId]
  );

  if (!user) {
    return res.status(404).json({
      success: false,
      error: 'User not found'
    });
  }

  res.json({
    success: true,
    data: {
      ...user,
      is_verified: Boolean(user.is_verified),
      has_seeded_classics: Boolean(user.has_seeded_classics)
    }
  });
}));

/**
 * DELETE /auth/account - Delete User Account
 *
 * Permanently deletes the user's account and all associated data.
 * Requires password confirmation for security.
 *
 * Request Body:
 * {
 *   "password": "CurrentPassword123!"
 * }
 *
 * Security:
 * - Requires authentication
 * - Requires password confirmation
 * - Deletes all user data (inventory, recipes, favorites, collections)
 * - Uses database transactions for data integrity
 */
router.delete('/account', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const { password } = req.body;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  if (!password) {
    return res.status(400).json({
      success: false,
      error: 'Password is required to delete account'
    });
  }

  // Get user with password hash
  const user = await queryOne<UserRow>(
    'SELECT id, email, password_hash FROM users WHERE id = $1',
    [userId]
  );

  if (!user) {
    return res.status(404).json({
      success: false,
      error: 'User not found'
    });
  }

  // Verify password
  const isValidPassword = await bcrypt.compare(password, user.password_hash!);
  if (!isValidPassword) {
    return res.status(401).json({
      success: false,
      error: 'Password is incorrect'
    });
  }

  // Atomic transaction: Delete all user data
  await transaction(async (client) => {
    await client.query('DELETE FROM favorites WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM recipes WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM collections WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM inventory_items WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM users WHERE id = $1', [userId]);

    logger.info('Account deleted', { userId, email: user.email, action: 'account_delete' });
  });

  // Clear cookies
  res.clearCookie('auth_token', getClearCookieOptions());
  res.clearCookie('csrf_token', {
    ...getClearCookieOptions(),
    httpOnly: false,
  });

  res.json({
    success: true,
    message: 'Account deleted successfully'
  });
}));

/** A date from an export file, or null if it isn't one */
function readDate(value: unknown): Date | null {
  // As a Date, because the database driver reads and writes those in the same time zone
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value) : null;
}

/**
 * GET /auth/export - Export All User Data
 *
 * Downloads all user data as JSON.
 *
 * Security:
 * - Requires authentication
 * - Only exports data belonging to the authenticated user
 */
router.get('/export', authMiddleware, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  // Get user info (without sensitive fields)
  const user = await queryOne<UserRow>(
    'SELECT id, email, created_at, is_verified, taste_notes FROM users WHERE id = $1',
    [userId]
  );

  if (!user) {
    return res.status(404).json({
      success: false,
      error: 'User not found'
    });
  }

  // Get all user data
  const inventory = await queryAll('SELECT * FROM inventory_items WHERE user_id = $1 ORDER BY id', [userId]);
  const recipes = await queryAll('SELECT * FROM recipes WHERE user_id = $1 ORDER BY id', [userId]);
  const favorites = await queryAll('SELECT * FROM favorites WHERE user_id = $1 ORDER BY id', [userId]);
  const collections = await queryAll('SELECT * FROM collections WHERE user_id = $1 ORDER BY id', [userId]);
  const drinkLog = await queryAll('SELECT * FROM drink_log WHERE user_id = $1 ORDER BY made_at, id', [userId]);
  const experiments = await queryAll('SELECT * FROM experiments WHERE user_id = $1 ORDER BY created_at, id', [userId]);
  const chats = await queryAll<{ id: number; created_at: Date; updated_at: Date }>(
    'SELECT id, created_at, updated_at FROM chats WHERE user_id = $1 ORDER BY created_at, id',
    [userId]
  );
  const chatMessages = await queryAll<{ chat_id: number }>(
    'SELECT chat_id, role, content, actions, created_at FROM chat_messages WHERE user_id = $1 ORDER BY id',
    [userId]
  );
  const messagesByChat = new Map<number, object[]>();
  for (const { chat_id, ...message } of chatMessages) {
    messagesByChat.set(chat_id, [...(messagesByChat.get(chat_id) ?? []), message]);
  }
  const shoppingList = await queryAll('SELECT name, checked, created_at FROM shopping_list_items WHERE user_id = $1 ORDER BY id', [userId]);
  const customGlasses = await queryAll('SELECT name, created_at FROM custom_glasses WHERE user_id = $1 ORDER BY id', [userId]);

  const exportData = {
    user: {
      id: user.id,
      email: user.email,
      created_at: user.created_at,
      is_verified: Boolean(user.is_verified)
    },
    inventory,
    recipes,
    favorites,
    collections,
    drinkLog,
    experiments,
    chats: chats.map(({ id, ...chat }) => ({ ...chat, messages: messagesByChat.get(id) ?? [] })),
    shoppingList,
    customGlasses,
    tasteNotes: user.taste_notes ?? '',
    exportedAt: new Date().toISOString()
  };

  res.json({
    success: true,
    data: exportData
  });
}));

/**
 * POST /auth/import - Import User Data
 *
 * Imports user data from a previously exported JSON file.
 *
 * Request Body:
 * {
 *   "data": {
 *     "inventory": [...],
 *     "recipes": [...],
 *     "favorites": [...],
 *     "collections": [...],
 *     "drinkLog": [...],
 *     "experiments": [...],
 *     "chats": [...],
 *     "shoppingList": [...],
 *     "customGlasses": [...],
 *     "tasteNotes": "..."
 *   },
 *   "options": {
 *     "overwrite": false  // If true, clears existing data before import
 *   }
 * }
 *
 * Security:
 * - Requires authentication
 * - Only imports data for the authenticated user
 * - Validates data structure before import
 */
router.post('/import', authMiddleware, importLimiter, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const { data, options } = req.body;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  if (!data) {
    return res.status(400).json({
      success: false,
      error: 'No data provided for import'
    });
  }

  const overwrite = options?.overwrite === true;
  const imported = {
    inventory: 0,
    recipes: 0,
    favorites: 0,
    collections: 0,
    notebook: 0,
    chats: 0,
    shoppingList: 0
  };
  /** Ids in the file to ids here, so that favorites and notebook entries still open their recipe */
  const recipeIds = new Map<unknown, number>();
  const collectionIds = new Map<unknown, number>();
  /** Photos of the bottles being replaced. The file can only point to these, never to someone else's. */
  const ownPhotos = new Set<unknown>();

  try {
    // Use transaction for atomicity
    await transaction(async (client) => {
      // If overwrite, clear existing data first
      if (overwrite) {
        const { rows: photos } = await client.query(
          'SELECT image_path FROM inventory_items WHERE user_id = $1 AND image_path IS NOT NULL',
          [userId]
        );
        photos?.forEach(({ image_path }) => ownPhotos.add(image_path));
        await client.query('DELETE FROM favorites WHERE user_id = $1', [userId]);
        await client.query('DELETE FROM recipes WHERE user_id = $1', [userId]);
        await client.query('DELETE FROM collections WHERE user_id = $1', [userId]);
        await client.query('DELETE FROM inventory_items WHERE user_id = $1', [userId]);
        // Files from before these were exported don't replace them
        if (Array.isArray(data.shoppingList)) await client.query('DELETE FROM shopping_list_items WHERE user_id = $1', [userId]);
        if (Array.isArray(data.customGlasses)) await client.query('DELETE FROM custom_glasses WHERE user_id = $1', [userId]);
        if (typeof data.tasteNotes === 'string') await client.query('UPDATE users SET taste_notes = NULL WHERE id = $1', [userId]);
        if (Array.isArray(data.drinkLog)) await client.query('DELETE FROM drink_log WHERE user_id = $1', [userId]);
        if (Array.isArray(data.chats)) await client.query('DELETE FROM chats WHERE user_id = $1', [userId]);
        if (Array.isArray(data.experiments)) await client.query('DELETE FROM experiments WHERE user_id = $1', [userId]);
      }

      // Import collections first (recipes may reference them)
      if (Array.isArray(data.collections)) {
        for (const collection of data.collections) {
          if (collection.name) {
            // A collection that already has this name takes in the file's recipes
            const { rows } = await client.query(
              `INSERT INTO collections (user_id, name, description, created_at)
               VALUES ($1, $2, $3, COALESCE($4::timestamp, NOW()))
               ON CONFLICT (user_id, name) DO UPDATE SET name = EXCLUDED.name
               RETURNING id`,
              [userId, collection.name, collection.description || null, readDate(collection.created_at)]
            );
            if (collection.id && rows?.[0]) collectionIds.set(collection.id, rows[0].id);
            imported.collections++;
          }
        }
      }

      // Import inventory items
      if (Array.isArray(data.inventory)) {
        for (const item of data.inventory) {
          if (item.name && item.category) {
            await client.query(`
              INSERT INTO inventory_items (
                user_id, name, category, type, abv, stock_number,
                spirit_classification, distillation_method, distillery_location,
                age_statement, additional_notes, profile_nose, palate, finish,
                tasting_notes, periodic_group, periodic_period, image_path, created_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
                COALESCE($19::timestamp, NOW()))
            `, [
              userId,
              item.name,
              item.category,
              item.type || null,
              item.abv || null,
              item.stock_number ?? null,
              item.spirit_classification || null,
              item.distillation_method || null,
              item.distillery_location || null,
              item.age_statement || null,
              item.additional_notes || null,
              item.profile_nose || null,
              item.palate || null,
              item.finish || null,
              item.tasting_notes || null,
              PERIODIC_GROUPS.includes(item.periodic_group) ? item.periodic_group : null,
              PERIODIC_PERIODS.includes(item.periodic_period) ? item.periodic_period : null,
              // delete() is true once, so two bottles never share a photo
              ownPhotos.delete(item.image_path) ? item.image_path : null,
              readDate(item.created_at)
            ]);
            imported.inventory++;
          }
        }
      }

      // Import recipes
      if (Array.isArray(data.recipes)) {
        for (const recipe of data.recipes) {
          if (recipe.name && recipe.ingredients) {
            const ingredients = typeof recipe.ingredients === 'string'
              ? recipe.ingredients
              : JSON.stringify(recipe.ingredients);
            const { rows } = await client.query(`
              INSERT INTO recipes (
                user_id, collection_id, name, ingredients, instructions, glass, category,
                times_made, last_made_at, last_recommended_at, created_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11::timestamp, NOW()))
              RETURNING id
            `, [
              userId,
              collectionIds.get(recipe.collection_id) ?? null,
              recipe.name,
              ingredients,
              recipe.instructions || null,
              recipe.glass || null,
              recipe.category || null,
              Number.isInteger(recipe.times_made) && recipe.times_made > 0 ? recipe.times_made : 0,
              readDate(recipe.last_made_at),
              readDate(recipe.last_recommended_at),
              readDate(recipe.created_at)
            ]);
            if (recipe.id && rows?.[0]) recipeIds.set(recipe.id, rows[0].id);
            imported.recipes++;
          }
        }
      }

      // Import favorites
      if (Array.isArray(data.favorites)) {
        for (const favorite of data.favorites) {
          const recipeName = favorite.recipe_name || favorite.name;
          if (recipeName) {
            await client.query(
              `INSERT INTO favorites (user_id, recipe_name, recipe_id, created_at)
               VALUES ($1, $2, $3, COALESCE($4::timestamp, NOW()))
               ON CONFLICT DO NOTHING`,
              [userId, recipeName, recipeIds.get(favorite.recipe_id) ?? null, readDate(favorite.created_at)]
            );
            imported.favorites++;
          }
        }
      }

      // Import the notebook
      if (Array.isArray(data.drinkLog)) {
        for (const entry of data.drinkLog) {
          if (entry?.recipe_name) {
            await client.query(
              `INSERT INTO drink_log (user_id, recipe_id, recipe_name, rating, note, bottles, made_at)
               VALUES ($1, $2, $3, $4, $5, $6::jsonb, COALESCE($7::timestamp, NOW()))`,
              [
                userId,
                recipeIds.get(entry.recipe_id) ?? null,
                entry.recipe_name,
                [1, 2, 3].includes(entry.rating) ? entry.rating : null,
                entry.note || null,
                JSON.stringify(Array.isArray(entry.bottles) ? entry.bottles : []),
                readDate(entry.made_at)
              ]
            );
            imported.notebook++;
          }
        }
      }
      if (Array.isArray(data.experiments)) {
        for (const entry of data.experiments) {
          if (entry?.title && entry.label_a && entry.label_b && ['a', 'b', 'tie'].includes(entry.winner)) {
            await client.query(
              `INSERT INTO experiments (user_id, title, recipe_a_id, recipe_b_id, label_a, label_b, winner, note, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamp, NOW()))`,
              [
                userId,
                entry.title,
                recipeIds.get(entry.recipe_a_id) ?? null,
                recipeIds.get(entry.recipe_b_id) ?? null,
                entry.label_a,
                entry.label_b,
                entry.winner,
                entry.note || null,
                readDate(entry.created_at)
              ]
            );
            imported.notebook++;
          }
        }
      }

      // Import chats with the bartender
      if (Array.isArray(data.chats)) {
        for (const chat of data.chats) {
          const messages = (Array.isArray(chat?.messages) ? chat.messages : []).filter(
            (message: { role?: unknown; content?: unknown } | null) =>
              ['user', 'assistant'].includes(message?.role as string) && typeof message?.content === 'string'
          );
          if (messages.length === 0) continue;
          const { rows } = await client.query(
            `INSERT INTO chats (user_id, created_at, updated_at)
             VALUES ($1, COALESCE($2::timestamp, NOW()), COALESCE($3::timestamp, NOW())) RETURNING id`,
            [userId, readDate(chat.created_at), readDate(chat.updated_at)]
          );
          for (const message of messages) {
            await client.query(
              `INSERT INTO chat_messages (user_id, chat_id, role, content, actions, created_at)
               VALUES ($1, $2, $3, $4, $5::jsonb, COALESCE($6::timestamp, NOW()))`,
              [
                userId,
                rows[0].id,
                message.role,
                message.content,
                JSON.stringify(Array.isArray(message.actions) ? message.actions : []),
                readDate(message.created_at)
              ]
            );
          }
          imported.chats++;
        }
      }

      // Import the shopping list, without repeating what's already on it
      if (Array.isArray(data.shoppingList)) {
        for (const item of data.shoppingList) {
          if (typeof item?.name === 'string' && item.name.trim()) {
            const { rowCount } = await client.query(
              `INSERT INTO shopping_list_items (user_id, name, checked, created_at)
               SELECT $1::int, $2::text, $3::boolean, COALESCE($4::timestamp, NOW())
               WHERE NOT EXISTS (
                 SELECT 1 FROM shopping_list_items WHERE user_id = $1::int AND LOWER(name) = LOWER($2::text)
               )`,
              [userId, item.name.trim(), item.checked === true, readDate(item.created_at)]
            );
            imported.shoppingList += rowCount ?? 0;
          }
        }
      }

      if (Array.isArray(data.customGlasses)) {
        for (const glass of data.customGlasses) {
          if (typeof glass?.name === 'string' && glass.name.trim()) {
            await client.query(
              `INSERT INTO custom_glasses (user_id, name, created_at) VALUES ($1, $2, COALESCE($3::timestamp, NOW()))
               ON CONFLICT DO NOTHING`,
              [userId, glass.name.trim(), readDate(glass.created_at)]
            );
          }
        }
      }

      // Taste notes the user already has are kept, unless they chose to overwrite
      if (typeof data.tasteNotes === 'string' && data.tasteNotes.trim()) {
        await client.query(
          "UPDATE users SET taste_notes = $2 WHERE id = $1 AND COALESCE(taste_notes, '') = ''",
          [userId, data.tasteNotes.trim().slice(0, MAX_TASTE_NOTES_LENGTH)]
        );
      }
    });

    logger.info('Data imported', { userId, imported, action: 'data_import' });

    res.json({
      success: true,
      message: 'Data imported successfully',
      imported
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Import failed', { userId, error: errorMessage, action: 'data_import' });
    res.status(500).json({
      success: false,
      error: 'Failed to import data'
    });
  }
}));

export default router;
