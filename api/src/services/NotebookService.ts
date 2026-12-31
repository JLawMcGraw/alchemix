/**
 * Notebook Service
 *
 * What the user learned from the drinks they made: a log with ratings and notes,
 * and experiments that compare two versions of a drink side by side.
 */

import type { DrinkLogEntry, DrinkRating, Experiment, ExperimentInput } from '@alchemix/types';
import { execute, queryAll, queryOne } from '../database/db';
import { ValidationError } from '../errors/AppError';

const MAX_LOG_ENTRIES = 200;
const MAX_EXPERIMENTS = 100;
const MAX_NOTE_LENGTH = 1000;
const MAX_LABEL_LENGTH = 200;
const MAX_BOTTLES = 20;

export interface MadeDetails {
  rating: DrinkRating | null;
  note: string | null;
  bottles: string[];
}

function readText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, maxLength) || null;
}

function readId(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** Checks what was sent along with "I made it". Everything in it is optional. */
export function readMadeDetails(body: unknown): MadeDetails {
  const input = (body ?? {}) as Record<string, unknown>;
  const { rating } = input;
  if (rating !== undefined && rating !== null && rating !== 1 && rating !== 2 && rating !== 3) {
    throw new ValidationError('Rating must be 1, 2 or 3');
  }
  const bottles = Array.isArray(input.bottles) ? input.bottles : [];
  return {
    rating: rating ?? null,
    note: readText(input.note, MAX_NOTE_LENGTH),
    bottles: bottles
      .map((name) => readText(name, MAX_LABEL_LENGTH))
      .filter((name): name is string => name !== null)
      .slice(0, MAX_BOTTLES),
  };
}

class NotebookService {
  /** Drinks made, newest first */
  async getLog(userId: number, limit: number = MAX_LOG_ENTRIES): Promise<DrinkLogEntry[]> {
    return queryAll<DrinkLogEntry>(
      `SELECT id, recipe_id, recipe_name, rating, note, bottles, made_at
       FROM drink_log WHERE user_id = $1 ORDER BY made_at DESC, id DESC LIMIT $2`,
      [userId, limit]
    );
  }

  /** Side-by-side tastings, newest first */
  async getExperiments(userId: number, limit: number = MAX_EXPERIMENTS): Promise<Experiment[]> {
    return queryAll<Experiment>(
      `SELECT id, title, recipe_a_id, recipe_b_id, label_a, label_b, winner, note, created_at
       FROM experiments WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`,
      [userId, limit]
    );
  }

  /** Saves the result of a tasting. The recipes must be the user's own. */
  async addExperiment(userId: number, body: unknown): Promise<Experiment> {
    const input = (body ?? {}) as Partial<Record<keyof ExperimentInput, unknown>>;
    const title = readText(input.title, MAX_LABEL_LENGTH);
    const labelA = readText(input.label_a, MAX_LABEL_LENGTH);
    const labelB = readText(input.label_b, MAX_LABEL_LENGTH);
    if (!title || !labelA || !labelB) throw new ValidationError('A title and a label for each side are required');
    if (input.winner !== 'a' && input.winner !== 'b' && input.winner !== 'tie') {
      throw new ValidationError('Winner must be a, b or tie');
    }

    const created = await queryOne<Experiment>(
      `INSERT INTO experiments (user_id, title, recipe_a_id, recipe_b_id, label_a, label_b, winner, note)
       VALUES ($1, $2,
               (SELECT id FROM recipes WHERE id = $3 AND user_id = $1),
               (SELECT id FROM recipes WHERE id = $4 AND user_id = $1),
               $5, $6, $7, $8)
       RETURNING id, title, recipe_a_id, recipe_b_id, label_a, label_b, winner, note, created_at`,
      [
        userId, title, readId(input.recipe_a_id), readId(input.recipe_b_id),
        labelA, labelB, input.winner, readText(input.note, MAX_NOTE_LENGTH),
      ]
    );
    return created!;
  }

  /** False when there is no such experiment, or it isn't theirs */
  async deleteExperiment(userId: number, id: number): Promise<boolean> {
    const { rowCount } = await execute('DELETE FROM experiments WHERE id = $1 AND user_id = $2', [id, userId]);
    return (rowCount ?? 0) > 0;
  }
}

export const notebookService = new NotebookService();
