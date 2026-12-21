/**
 * Saved chat and taste notes
 *
 * Each user has one current conversation. Starting a new chat deletes it;
 * taste notes carry over between chats.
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

/** Saves a finished exchange. Failed or abandoned replies are never stored. */
export async function saveExchange(
  userId: number,
  message: string,
  reply: string,
  actions: BartenderAction[]
): Promise<void> {
  await transaction(async (client) => {
    const insert = 'INSERT INTO chat_messages (user_id, role, content, actions) VALUES ($1, $2, $3, $4)';
    await client.query(insert, [userId, 'user', message, '[]']);
    await client.query(insert, [userId, 'assistant', reply, JSON.stringify(actions)]);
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
