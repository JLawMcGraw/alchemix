/**
 * Things the bartender can do for the user
 *
 * Every tool works only on the signed-in user's data, and nothing here deletes
 * anything. Inputs come from the model, so they are checked before use.
 */

import type Anthropic from '@anthropic-ai/sdk';
import { queryAll } from '../../database/db';
import { recipeService } from '../RecipeService';
import { shoppingListService } from '../ShoppingListService';
import { MAX_TASTE_NOTES_LENGTH, setTasteNotes } from './chatHistory';
import { UNCATEGORIZED } from './prompt';

/** Shown in the chat, and tells the app which data to refresh. */
export interface BartenderAction {
  type: 'shopping_list' | 'recipe_made' | 'recipe_saved' | 'taste_notes';
  label: string;
}

export interface ToolOutcome {
  content: string;
  isError?: boolean;
  action?: BartenderAction;
}

const text = (description: string) => ({ type: 'string', description }) as const;
const textList = (description: string) => ({ type: 'array', items: { type: 'string' }, description }) as const;

function defineTool(
  name: string,
  description: string,
  properties: Record<string, unknown>
): Anthropic.Beta.Messages.BetaTool {
  return {
    name,
    description,
    strict: true,
    input_schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
  };
}

export const BARTENDER_TOOLS: Anthropic.Beta.Messages.BetaTool[] = [
  defineTool(
    'get_recipes',
    "Look up the amounts, glass and method for recipes in the user's collection. A name shared by several books returns every version.",
    { recipe_names: textList('Recipe names, exactly as listed') }
  ),
  defineTool(
    'add_to_shopping_list',
    "Add ingredients or bottles to the user's shopping list.",
    { items: textList('Item names without amounts, e.g. "Green Chartreuse"') }
  ),
  defineTool(
    'log_drink_made',
    'Record that the user made a drink from their collection. Use it when they say they made it, not when they plan to.',
    { recipe_name: text('Recipe name, exactly as listed') }
  ),
  defineTool(
    'save_recipe',
    "Save a new recipe to the user's collection. Only for recipes that aren't already in it.",
    {
      name: text('Recipe name'),
      ingredients: textList('One ingredient per entry with its amount, e.g. "2 oz Bourbon"'),
      instructions: text('How to make it'),
      glass: text('Glass to serve it in'),
    }
  ),
  defineTool(
    'update_taste_notes',
    'Replace your notes on what the user likes and dislikes. Include everything in the current notes that still applies.',
    { notes: text(`The complete updated notes, under ${MAX_TASTE_NOTES_LENGTH} characters`) }
  ),
];

const fail = (content: string): ToolOutcome => ({ content, isError: true });

function readText(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  return typeof value === 'string' ? value.trim() : '';
}

function readTextList(input: Record<string, unknown>, key: string): string[] {
  const value = input[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim());
}

interface FoundRecipe {
  id: number;
  name: string;
  collection: string;
  ingredients: string;
  instructions: string | null;
  glass: string | null;
}

/** Finds recipes by "Name", which can match several books, or by "Name (Book)". */
async function findRecipes(userId: number, name: string): Promise<FoundRecipe[]> {
  return queryAll<FoundRecipe>(
    `SELECT * FROM (
       SELECT r.id, r.name, COALESCE(c.name, $3) AS collection, r.ingredients, r.instructions, r.glass
       FROM recipes r LEFT JOIN collections c ON c.id = r.collection_id
       WHERE r.user_id = $1
     ) found
     WHERE TRANSLATE(LOWER($2), '‘’', '''''') IN (
       TRANSLATE(LOWER(name), '‘’', ''''''),
       TRANSLATE(LOWER(name || ' (' || collection || ')'), '‘’', '''''')
     )
     ORDER BY id LIMIT 10`,
    [userId, name, UNCATEGORIZED]
  );
}

const fullName = (recipe: FoundRecipe) => `${recipe.name} (${recipe.collection})`;

export async function runBartenderTool(userId: number, name: string, rawInput: unknown): Promise<ToolOutcome> {
  const input = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Record<string, unknown>;

  switch (name) {
    case 'get_recipes': {
      const names = readTextList(input, 'recipe_names').slice(0, 10);
      const found = await Promise.all(names.map((recipeName) => findRecipes(userId, recipeName)));
      const recipes = [...new Map(found.flat().map((recipe) => [recipe.id, recipe])).values()];
      if (recipes.length === 0) return fail('No recipe with that name. Use the name exactly as listed.');
      return {
        content: JSON.stringify({
          recipes: recipes.map((recipe) => ({
            name: recipe.name,
            book: recipe.collection,
            ingredients: recipe.ingredients,
            glass: recipe.glass,
            instructions: recipe.instructions || 'No instructions saved. Use general knowledge and say so.',
          })),
          not_found: names.filter((_, index) => found[index].length === 0),
        }),
      };
    }

    case 'add_to_shopping_list': {
      const items = readTextList(input, 'items').slice(0, 20).map((item) => item.slice(0, 200));
      if (items.length === 0) return fail('No items given.');
      const added: string[] = [];
      for (const item of items) {
        if (await shoppingListService.addItem(userId, item)) added.push(item);
      }
      if (added.length === 0) return { content: 'Everything was already on the list.' };
      return {
        content: `Added: ${added.join(', ')}. Anything else was already on the list.`,
        action: { type: 'shopping_list', label: `Added ${added.join(', ')} to your shopping list` },
      };
    }

    case 'log_drink_made': {
      const versions = await findRecipes(userId, readText(input, 'recipe_name'));
      if (versions.length > 1) {
        return fail(
          `There are several versions: ${versions.map(fullName).join('; ')}. Use the full name if the chat makes clear which one they made. Otherwise ask.`
        );
      }
      const [recipe] = versions;
      const result = recipe && (await recipeService.markMade(recipe.id, userId));
      if (!result) return fail('No recipe with that name. Use the name exactly as listed.');
      return {
        content: `Logged. ${fullName(recipe)} has been made ${result.times_made} time(s).`,
        action: { type: 'recipe_made', label: `Logged ${fullName(recipe)} as made` },
      };
    }

    case 'save_recipe': {
      const recipeName = readText(input, 'name');
      if ((await findRecipes(userId, recipeName)).length > 0) return fail('A recipe with that name is already in the collection.');
      const checked = await recipeService.sanitizeCreateInput(
        {
          name: recipeName,
          ingredients: readTextList(input, 'ingredients'),
          instructions: readText(input, 'instructions'),
          glass: readText(input, 'glass'),
        },
        userId
      );
      if (!checked.valid || !checked.data) return fail(checked.error ?? 'Invalid recipe.');
      const recipe = await recipeService.create(userId, checked.data);
      return {
        content: `Saved ${recipe.name}.`,
        action: { type: 'recipe_saved', label: `Saved ${recipe.name} to your recipes` },
      };
    }

    case 'update_taste_notes': {
      const notes = readText(input, 'notes');
      if (!notes) return fail('Notes cannot be empty.');
      await setTasteNotes(userId, notes);
      return { content: 'Notes saved.', action: { type: 'taste_notes', label: 'Updated your taste notes' } };
    }

    default:
      return fail(`Unknown tool: ${name}`);
  }
}
