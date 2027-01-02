/**
 * Bartender Service
 *
 * All calls to the Claude API: the bartender chat, the dashboard note, the drink
 * builder and reading a bottle label from a photo.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { DesignedDrink, DrinkToDesign } from '@alchemix/types';
import { queryAll } from '../../database/db';
import { logger } from '../../utils/logger';
import { VALID_CATEGORIES } from '../InventoryService';
import { shoppingListService } from '../ShoppingListService';
import { notebookService } from '../NotebookService';
import { getMessages, getRecentSuggestions, getTasteNotes, saveExchange } from './chatHistory';
import {
  BARTENDER_INSTRUCTIONS,
  buildCollectionPrompt,
  buildDesignPrompt,
  buildDesignRequest,
  buildDiscoveryPrompt,
  buildFlavorPrompt,
  buildSpecsPrompt,
  buildTastePrompt,
  DESIGN_INSTRUCTIONS,
  findNamedRecipes,
  labelRecipes,
  rankRecipes,
  shuffle,
  type BarData,
  type PromptBottle,
} from './prompt';
import { BARTENDER_TOOLS, runBartenderTool, type BartenderAction } from './tools';

/**
 * AI_MODEL can override this. The model must support effort and server-side
 * refusal fallbacks (Claude Sonnet 5.5, Claude Opus 5.5 and newer).
 */
const DEFAULT_MODEL = 'claude-sonnet-5-5';

/** Enough for a lookup, an action and a reply, with room for a correction. */
const MAX_TOOL_ROUNDS = 6;

/** The app's own glasses, as in the frontend's GlassSelector */
const GLASSES = ['Coupe', 'Rocks', 'Highball', 'Nick & Nora', 'Martini', 'Collins', 'Tiki Mug'];

const MAX_HISTORY_MESSAGES = 40;
const HISTORY_TRIM_STEP = 20;

export type BartenderEvent =
  | { type: 'text'; text: string }
  | { type: 'action'; action: BartenderAction }
  /** The reply is saved, in this chat */
  | { type: 'saved'; chatId: number };

export interface IdentifiedBottle {
  name: string;
  category: string;
  type: string;
  abv: string;
  origin: string;
}

export type LabelImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** An error whose message is safe to show to the user. */
export class BartenderError extends Error {
  constructor(message: string, readonly status: number = 502) {
    super(message);
    this.name = 'BartenderError';
  }
}

function toBartenderError(error: unknown): BartenderError {
  if (error instanceof BartenderError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new BartenderError("The bartender isn't set up correctly. Check the Anthropic API key.", 503);
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new BartenderError('The bartender is swamped right now. Try again in a minute.', 503);
  }
  // The API reports this as a plain 400, so the message is the only way to tell
  if (error instanceof Error && error.message.includes('credit balance is too low')) {
    return new BartenderError('The bartender is out of API credit. Add credit to the Anthropic account to carry on.', 503);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new BartenderError("Couldn't reach the bartender. Try again in a moment.");
  }
  return new BartenderError('The bartender ran into a problem. Please try again.');
}

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey === 'your-api-key-here') {
    throw new BartenderError("The bartender isn't set up yet. Add an Anthropic API key to the server.", 503);
  }
  return new Anthropic({ apiKey });
}

/** Settings shared by every request. If a request is declined, the API retries it on a fallback model. */
function baseParams() {
  return {
    model: process.env.AI_MODEL || DEFAULT_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default' as const,
    output_config: { effort: 'low' as const },
  };
}

function logUsage(purpose: string, userId: number, message: Anthropic.Beta.Messages.BetaMessage): void {
  const { input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens } = message.usage;
  logger.info('AI usage', {
    purpose,
    userId,
    model: message.model,
    input_tokens,
    output_tokens,
    cache_read_input_tokens,
    cache_creation_input_tokens,
  });
}

function textOf(message: Anthropic.Beta.Messages.BetaMessage): string {
  return message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim();
}

function parseIngredients(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export async function loadBarData(userId: number): Promise<BarData> {
  const [recipes, bottles, tasteNotes, log, experiments] = await Promise.all([
    queryAll<{
      id: number;
      name: string;
      collection: string | null;
      ingredients: string;
      times_made: number;
      favorite: boolean;
    }>(
      `SELECT r.id, r.name, c.name AS collection, r.ingredients, r.times_made,
              EXISTS (
                SELECT 1 FROM favorites f
                WHERE f.user_id = r.user_id
                  AND (f.recipe_id = r.id OR (f.recipe_id IS NULL AND LOWER(f.recipe_name) = LOWER(r.name)))
              ) AS favorite
       FROM recipes r LEFT JOIN collections c ON c.id = r.collection_id
       WHERE r.user_id = $1 ORDER BY r.id`,
      [userId]
    ),
    queryAll<PromptBottle>(
      `SELECT name, type, spirit_classification AS classification, abv, distillery_location AS location,
              COALESCE(NULLIF(tasting_notes, ''), NULLIF(CONCAT_WS('; ', profile_nose, palate, finish), '')) AS notes
       FROM inventory_items WHERE user_id = $1 AND stock_number > 0 ORDER BY id`,
      [userId]
    ),
    getTasteNotes(userId),
    notebookService.getLog(userId),
    notebookService.getExperiments(userId),
  ]);

  return {
    recipes: recipes.map((recipe) => ({
      id: recipe.id,
      name: recipe.name,
      collection: recipe.collection,
      ingredients: parseIngredients(recipe.ingredients),
      timesMade: recipe.times_made,
      favorite: recipe.favorite,
    })),
    bottles,
    tasteNotes,
    log,
    experiments,
  };
}

/** Trims in steps, so the start of the conversation (and its cache) stays the same for several turns. */
export function trimHistory<T>(messages: T[]): T[] {
  const excess = Math.max(0, messages.length - MAX_HISTORY_MESSAGES);
  return messages.slice(Math.ceil(excess / HISTORY_TRIM_STEP) * HISTORY_TRIM_STEP);
}

class BartenderService {
  /**
   * Reply to the user, streaming text and any actions taken.
   * The exchange is saved once the reply is complete.
   */
  async *reply(
    userId: number,
    message: string,
    chatId: number | null = null,
    signal?: AbortSignal
  ): AsyncGenerator<BartenderEvent, void, unknown> {
    try {
      const client = getClient();
      const [barData, history, recentIds] = await Promise.all([
        loadBarData(userId),
        chatId === null ? [] : getMessages(userId, chatId),
        getRecentSuggestions(userId),
      ]);
      const ranked = rankRecipes(barData);

      const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
        { type: 'text', text: BARTENDER_INSTRUCTIONS },
        { type: 'text', text: buildCollectionPrompt(barData, ranked), cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `${buildTastePrompt(barData)}\n\n${buildDiscoveryPrompt(ranked, recentIds)}` },
      ];
      const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
        ...trimHistory(history).map(({ role, content }) => ({ role, content })),
        { role: 'user', content: message },
      ];

      const actions: BartenderAction[] = [];
      let reply = '';

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const stream = client.beta.messages.stream(
          { ...baseParams(), system, tools: BARTENDER_TOOLS, messages, cache_control: { type: 'ephemeral' } },
          { signal }
        );

        let startedRound = false;
        for await (const event of stream) {
          if (event.type !== 'content_block_delta' || event.delta.type !== 'text_delta') continue;
          // Separate what was said before a tool call from what comes after it
          const text = !startedRound && reply ? `\n\n${event.delta.text}` : event.delta.text;
          startedRound = true;
          reply += text;
          yield { type: 'text', text };
        }

        const response = await stream.finalMessage();
        logUsage('chat', userId, response);

        if (response.stop_reason === 'refusal') {
          throw new BartenderError("The bartender can't help with that one. Try asking another way.", 422);
        }

        const toolCalls = response.content.filter(
          (block): block is Anthropic.Beta.Messages.BetaToolUseBlock => block.type === 'tool_use'
        );
        if (response.stop_reason !== 'tool_use' || toolCalls.length === 0) break;

        messages.push({ role: 'assistant', content: response.content });
        const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
        for (const call of toolCalls) {
          const outcome = await runBartenderTool(userId, call.name, call.input);
          if (outcome.action) {
            actions.push(outcome.action);
            yield { type: 'action', action: outcome.action };
          }
          results.push({
            type: 'tool_result',
            tool_use_id: call.id,
            content: outcome.content,
            is_error: outcome.isError ?? false,
          });
        }
        messages.push({ role: 'user', content: results });
      }

      if (!reply) {
        // The model acted but added no words, or used every round on lookups
        if (actions.length === 0) throw new BartenderError('The bartender went quiet. Please try again.');
        reply = 'Done.';
        yield { type: 'text', text: reply };
      }

      const savedIn = await saveExchange(userId, chatId, message, reply, actions, findNamedRecipes(reply, barData.recipes));
      yield { type: 'saved', chatId: savedIn };
    } catch (error) {
      if (signal?.aborted) throw error;
      logger.error('Bartender reply failed', { userId, error: error instanceof Error ? error.message : String(error) });
      throw toBartenderError(error);
    }
  }

  /** A short suggestion for the dashboard, based on what the user can make now. */
  async getDashboardNote(userId: number, now: Date = new Date()): Promise<string> {
    const [{ craftableRecipes, recommendations }, { recipes }] = await Promise.all([
      shoppingListService.getSmartRecommendations(userId),
      loadBarData(userId),
    ]);
    if (craftableRecipes.length === 0 && recommendations.length === 0) return '';

    const month = now.toLocaleString('en-US', { month: 'long' });
    const labels = labelRecipes(recipes);
    const craftable = shuffle(craftableRecipes).slice(0, 60).map(({ id, name }) => labels.get(id) ?? name).join('; ');
    const nextBottle = recommendations[0];

    try {
      const response = await getClient().beta.messages.create({
        ...baseParams(),
        messages: [{
          role: 'user',
          content: `Write a note of two short sentences for a home cocktail app's dashboard, in the voice of a warm, slightly dry bartender. It's ${month}. Suggest one or two of these drinks the user can make now, and why they suit the moment. Put drink names in bold (**Name**), exactly as listed, and nothing else in bold. Reply with only the note.

Ready to make: ${craftable || 'nothing yet'}
${nextBottle ? `Best next purchase: ${nextBottle.ingredient}, which unlocks ${nextBottle.unlocks} more` : ''}`,
        }],
      });
      logUsage('dashboard', userId, response);
      return response.stop_reason === 'refusal' ? '' : textOf(response);
    } catch (error) {
      logger.error('Dashboard note failed', { userId, error: error instanceof Error ? error.message : String(error) });
      throw toBartenderError(error);
    }
  }

  /** Make a drink in the builder, or change or judge the one that's there. Saves nothing. */
  async designDrink(userId: number, request: string, drink: DrinkToDesign, onlyOwnBottles = false): Promise<DesignedDrink> {
    const text = { type: 'string' };
    const object = (properties: Record<string, unknown>) => ({
      type: 'object',
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    });
    const schema = object({
      reply: text,
      name: text,
      glass: { type: 'string', enum: GLASSES },
      ingredients: {
        type: 'array',
        items: object({
          name: text,
          amount: { anyOf: [{ type: 'number' }, { type: 'null' }] },
          unit: { type: 'string', enum: ['oz', 'dash', 'tsp', ''], description: 'Empty when counted, as in 1 egg white' },
          bottle: text,
          abv: { anyOf: [{ type: 'number' }, { type: 'null' }] },
          range: { anyOf: [object({ from: { type: 'number' }, to: { type: 'number' } }), { type: 'null' }] },
        }),
      },
      homemade: { type: 'array', items: object({ name: text, instructions: text }) },
      instructions: text,
    });

    try {
      const client = getClient();
      const barData = await loadBarData(userId);
      // Different each time, so it comes after the cached part
      const inspiration = [buildSpecsPrompt(barData.recipes), drink.ingredients.length === 0 && buildFlavorPrompt()]
        .filter(Boolean)
        .join('\n\n');
      const response = await client.beta.messages.create({
        ...baseParams(),
        output_config: { effort: 'high', format: { type: 'json_schema', schema } },
        system: [
          { type: 'text', text: DESIGN_INSTRUCTIONS },
          { type: 'text', text: buildDesignPrompt(barData, onlyOwnBottles), cache_control: { type: 'ephemeral' } },
          ...(inspiration ? [{ type: 'text' as const, text: inspiration }] : []),
        ],
        messages: [{ role: 'user', content: buildDesignRequest(request, drink) }],
      });
      logUsage('design', userId, response);

      if (response.stop_reason === 'refusal') {
        logger.warn('Drink design refused', { userId, category: response.stop_details?.category });
        throw new BartenderError("The bartender can't help with that one. Try asking another way.", 422);
      }
      const designed = JSON.parse(textOf(response)) as DesignedDrink;
      return {
        ...designed,
        homemade: designed.homemade.filter(({ name, instructions }) => name.trim() && instructions.trim()),
        ingredients: designed.ingredients
          .filter(({ name }) => name.trim())
          .map((line) => {
            const amount = line.amount !== null && line.amount > 0 ? line.amount : null;
            const { from, to } = line.range ?? { from: 0, to: 0 };
            const isUsable = amount !== null && from > 0 && from < to && from <= amount && amount <= to;
            return { ...line, amount, range: isUsable ? { from, to } : null };
          }),
      };
    } catch (error) {
      logger.error('Drink design failed', { userId, error: error instanceof Error ? error.message : String(error) });
      throw toBartenderError(error);
    }
  }

  /** Read a bottle's details from a photo of its label. Unknown fields come back empty. */
  async identifyBottle(userId: number, image: Buffer, mediaType: LabelImageType): Promise<IdentifiedBottle> {
    const fields = {
      name: {
        type: 'string',
        description: 'Brand and product name, e.g. "Buffalo Trace". Empty if this is not a bottle or package.',
      },
      category: { type: 'string', enum: [...VALID_CATEGORIES] },
      type: {
        type: 'string',
        description: 'Style a recipe would call for, e.g. "Bourbon", "London Dry Gin", "Sweet Vermouth"',
      },
      abv: { type: 'string', description: 'Alcohol percentage as a plain number, e.g. "45". Empty if not visible.' },
      origin: { type: 'string', description: 'Country or region. Empty if unknown.' },
    };

    try {
      const response = await getClient().beta.messages.create({
        ...baseParams(),
        output_config: {
          effort: 'low',
          format: {
            type: 'json_schema',
            schema: { type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false },
          },
        },
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: image.toString('base64') } },
            { type: 'text', text: 'Identify this bar ingredient from its label so it can be added to a home bar inventory.' },
          ],
        }],
      });
      logUsage('identify', userId, response);

      const bottle = response.stop_reason === 'refusal' ? null : (JSON.parse(textOf(response)) as IdentifiedBottle);
      if (!bottle?.name) {
        throw new BartenderError("Couldn't read a label in that photo. Try a closer, brighter shot.", 422);
      }
      return bottle;
    } catch (error) {
      logger.error('Bottle identification failed', { userId, error: error instanceof Error ? error.message : String(error) });
      throw toBartenderError(error);
    }
  }
}

export const bartenderService = new BartenderService();
