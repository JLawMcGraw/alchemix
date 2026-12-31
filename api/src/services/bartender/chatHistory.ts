/**
 * Saved chat and taste notes
 *
 * Chats are kept until the user deletes them. The bartender only reads the open one;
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

export interface SavedChat {
  id: number;
  messages: SavedMessage[];
}

export interface ChatSummary {
  id: number;
  /** The first thing the user asked */
  title: string;
  updatedAt: string;
}

export const MAX_TASTE_NOTES_LENGTH = 1000;

/** One chat's messages. Empty when the chat is gone or isn't this user's. */
export async function getMessages(userId: number, chatId: number): Promise<SavedMessage[]> {
  return queryAll<SavedMessage>(
    `SELECT role, content, actions, created_at AS timestamp
     FROM chat_messages WHERE user_id = $1 AND chat_id = $2 ORDER BY id`,
    [userId, chatId]
  );
}

/** The chat asked for, or the one used last if there's no such chat */
export async function getChat(userId: number, chatId: number | null = null): Promise<SavedChat | null> {
  const chat = await queryOne<{ id: number }>(
    `SELECT id FROM chats WHERE user_id = $1
     ORDER BY (id = $2::int) DESC, updated_at DESC, id DESC LIMIT 1`,
    [userId, chatId]
  );
  return chat && { id: chat.id, messages: await getMessages(userId, chat.id) };
}

/** Every saved chat, the one used last first */
export async function listChats(userId: number): Promise<ChatSummary[]> {
  return queryAll<ChatSummary>(
    `SELECT chats.id, LEFT(first.content, 200) AS title, chats.updated_at AS "updatedAt"
     FROM chats
     JOIN LATERAL (
       SELECT content FROM chat_messages WHERE chat_id = chats.id AND role = 'user' ORDER BY id LIMIT 1
     ) first ON TRUE
     WHERE chats.user_id = $1 ORDER BY chats.updated_at DESC, chats.id DESC`,
    [userId]
  );
}

/** Returns false if there was no such chat */
export async function deleteChat(userId: number, chatId: number): Promise<boolean> {
  const { rowCount } = await execute('DELETE FROM chats WHERE id = $1 AND user_id = $2', [chatId, userId]);
  return Boolean(rowCount);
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

/**
 * Saves a finished exchange and returns its chat. Failed or abandoned replies are never stored.
 *
 * @param chatId - The open chat. Without one, or if it was deleted meanwhile, a new chat starts.
 */
export async function saveExchange(
  userId: number,
  chatId: number | null,
  message: string,
  reply: string,
  actions: BartenderAction[],
  suggestedRecipeIds: number[] = []
): Promise<number> {
  return transaction(async (client) => {
    const open = await client.query<{ id: number }>(
      'UPDATE chats SET updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING id',
      [chatId, userId]
    );
    const { rows: [chat] } = open.rows.length > 0
      ? open
      : await client.query<{ id: number }>('INSERT INTO chats (user_id) VALUES ($1) RETURNING id', [userId]);

    const insert = 'INSERT INTO chat_messages (user_id, chat_id, role, content, actions) VALUES ($1, $2, $3, $4, $5)';
    await client.query(insert, [userId, chat.id, 'user', message, '[]']);
    await client.query(insert, [userId, chat.id, 'assistant', reply, JSON.stringify(actions)]);
    if (suggestedRecipeIds.length > 0) {
      // Read from recipes, so one deleted in the meantime is skipped
      await client.query(
        `INSERT INTO bartender_suggestions (user_id, recipe_id)
         SELECT user_id, id FROM recipes WHERE user_id = $1 AND id = ANY($2::int[])
         ON CONFLICT (user_id, recipe_id) DO UPDATE SET suggested_at = NOW()`,
        [userId, suggestedRecipeIds]
      );
    }
    return chat.id;
  });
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
