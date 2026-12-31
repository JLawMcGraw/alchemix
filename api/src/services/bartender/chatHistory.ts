/**
 * Saved chat and taste notes
 *
 * Each user has one current conversation. Starting a new chat deletes it;
 * taste notes and which recipes were suggested carry over between chats.
 */

import { execute, queryAll, queryOne, transaction } from '../../database/db';
import type { BartenderAction } from './tools';

export interface SavedMessage {
  role: 'user' | 'assistant';
  content: string;
  actions: BartenderAction[];
  timestamp: string;
}

export const MAX_TASTE_NOTES_LENGTH = 1000;

export async function getChat(userId: number): Promise<SavedMessage[]> {
  return queryAll<SavedMessage>(
    `SELECT role, content, actions, created_at AS timestamp
     FROM chat_messages WHERE user_id = $1 ORDER BY id`,
    [userId]
  );
}

/** How far back to avoid repeats. Older suggestions are fair game again. */
const RECENT_SUGGESTIONS = 60;

/** Recipes the bartender brought up lately, in any chat, newest first */
export async function getRecentSuggestions(userId: number): Promise<number[]> {
  const rows = await queryAll<{ recipe_id: number }>(
    `SELECT recipe_id FROM bartender_suggestions
     WHERE user_id = $1 ORDER BY suggested_at DESC, recipe_id LIMIT ${RECENT_SUGGESTIONS}`,
    [userId]
  );
  return rows.map(({ recipe_id }) => recipe_id);
}

/** Saves a finished exchange. Failed or abandoned replies are never stored. */
export async function saveExchange(
  userId: number,
  message: string,
  reply: string,
  actions: BartenderAction[],
  suggestedRecipeIds: number[] = []
): Promise<void> {
  await transaction(async (client) => {
    const insert = 'INSERT INTO chat_messages (user_id, role, content, actions) VALUES ($1, $2, $3, $4)';
    await client.query(insert, [userId, 'user', message, '[]']);
    await client.query(insert, [userId, 'assistant', reply, JSON.stringify(actions)]);
    if (suggestedRecipeIds.length > 0) {
      // Read from recipes, so one deleted in the meantime is skipped
      await client.query(
        `INSERT INTO bartender_suggestions (user_id, recipe_id)
         SELECT user_id, id FROM recipes WHERE user_id = $1 AND id = ANY($2::int[])
         ON CONFLICT (user_id, recipe_id) DO UPDATE SET suggested_at = NOW()`,
        [userId, suggestedRecipeIds]
      );
    }
  });
}

export async function clearChat(userId: number): Promise<void> {
  await execute('DELETE FROM chat_messages WHERE user_id = $1', [userId]);
}

export async function getTasteNotes(userId: number): Promise<string> {
  const row = await queryOne<{ taste_notes: string | null }>('SELECT taste_notes FROM users WHERE id = $1', [userId]);
  return row?.taste_notes ?? '';
}

export async function setTasteNotes(userId: number, notes: string): Promise<string> {
  const trimmed = notes.trim().slice(0, MAX_TASTE_NOTES_LENGTH);
  await execute('UPDATE users SET taste_notes = $1 WHERE id = $2', [trimmed || null, userId]);
  return trimmed;
}
