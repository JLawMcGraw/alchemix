import Anthropic from '@anthropic-ai/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { streamMock, createMock } = vi.hoisted(() => ({ streamMock: vi.fn(), createMock: vi.fn() }));

vi.mock('@anthropic-ai/sdk', async (importOriginal) => {
  const { default: Real } = await importOriginal<typeof import('@anthropic-ai/sdk')>();
  class FakeAnthropic {
    beta = { messages: { stream: streamMock, create: createMock } };
  }
  // Keep the real error classes, which the service checks with instanceof
  for (const key of ['AuthenticationError', 'PermissionDeniedError', 'RateLimitError', 'APIConnectionError'] as const) {
    Object.assign(FakeAnthropic, { [key]: Real[key] });
  }
  return { default: FakeAnthropic };
});

const clientQuery = vi.fn();
vi.mock('../../database/db', () => ({
  queryOne: vi.fn(),
  queryAll: vi.fn(),
  execute: vi.fn(),
  transaction: vi.fn(),
}));

import { execute, queryAll, queryOne, transaction } from '../../database/db';
import { BartenderError, bartenderService, trimHistory, type BartenderEvent } from './BartenderService';
import {
  buildCollectionPrompt,
  buildDiscoveryPrompt,
  buildSpecsPrompt,
  buildTastePrompt,
  findNamedRecipes,
  MAX_PROMPT_RECIPES,
  rankRecipes,
  shortIngredient,
  type BarData,
} from './prompt';
import { BARTENDER_TOOLS, runBartenderTool } from './tools';

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

const bar: BarData = {
  recipes: [
    { id: 1, name: 'Mai Tai', collection: null, ingredients: ['2 oz Rum', '1 oz Lime Juice', '0.5 oz Orgeat', '0.5 oz Curacao'], timesMade: 0, favorite: false },
    { id: 2, name: 'Aviation', collection: 'Classics', ingredients: ['2 oz Gin', '0.75 oz Lemon Juice', '0.25 oz Creme de Violette'], timesMade: 0, favorite: false },
    { id: 3, name: 'Gimlet', collection: 'Classics', ingredients: ['2 oz Gin', '1 oz Lime Juice'], timesMade: 2, favorite: true },
    { id: 4, name: 'Gimlet', collection: 'Death & Co.', ingredients: ['2 ounces Gin', '1½ ounces Lime Cordial'], timesMade: 0, favorite: false },
  ],
  bottles: [
    { name: 'Tanqueray', type: 'London Dry', classification: null, abv: '47.3%', notes: 'my favorite\nfor sours' },
    { name: 'Limes', type: null, classification: null, abv: null, notes: null },
    { name: 'Lemons', type: null, classification: null, abv: null, notes: null },
  ],
  tasteNotes: 'Dislikes licorice',
};

describe('buildCollectionPrompt', () => {
  it('groups every recipe by what the user can make', () => {
    const prompt = buildCollectionPrompt(bar);
    const [, ready, missingOne, missingMore] = prompt.split('\n## ');

    expect(ready).toContain('Ready to make (1)');
    expect(missingOne).toContain('- Aviation | gin; lemon juice; *creme de violette');
    expect(missingMore).toContain('### Uncategorized\n- Mai Tai');
  });

  it('names the book when several have a recipe with the same name', () => {
    const [, ready, missingOne] = buildCollectionPrompt(bar).split('\n## ');
    expect(ready).toContain('### Classics\n- Gimlet (Classics) | gin; lime juice');
    expect(missingOne).toContain('### Death & Co.\n- Gimlet (Death & Co.) | gin; *lime cordial');
  });

  it("includes the user's own bottle notes and taste notes on one line each", () => {
    const prompt = buildCollectionPrompt(bar);
    expect(prompt).toContain('- Tanqueray | London Dry | 47.3% | notes: my favorite for sours');
    expect(buildTastePrompt(bar)).toContain('# Taste notes\nDislikes licorice');
  });

  it('stays the same when only tastes change, so the cached part is kept', () => {
    const changed = structuredClone(bar);
    changed.tasteNotes = 'Loves mezcal';
    changed.recipes[0].timesMade = 1;
    changed.recipes[1].favorite = true;
    expect(buildCollectionPrompt(changed)).toBe(buildCollectionPrompt(bar));
    expect(buildTastePrompt(changed)).toContain('# Favorites\nAviation; Gimlet (Classics)');
    expect(buildTastePrompt(changed)).toContain('Mai Tai (1x); Gimlet (Classics) (2x)');
  });

  it('tells the bartender what they thought of their drinks', () => {
    const base = { recipe_id: 1, made_at: '2026-12-31', bottles: [] };
    const taste = buildTastePrompt({
      ...bar,
      log: [
        { ...base, id: 2, recipe_name: 'Mai Tai', rating: 3, note: 'Less\nlime', bottles: ['El Dorado 8'] },
        { ...base, id: 1, recipe_name: 'Gimlet', rating: null, note: null },
      ],
      experiments: [{
        id: 1, title: 'Bombo', recipe_a_id: 5, recipe_b_id: 5, label_a: 'El Dorado 8', label_b: 'Hampden', winner: 'b', note: null, created_at: '2026-12-31',
      }],
    });
    expect(taste).toContain('newest first\n- Mai Tai: loved it; "Less lime"; made with El Dorado 8\n\n');
    expect(taste).toContain('- Bombo: preferred Hampden to El Dorado 8');
  });

  it('is identical between turns, so it can be cached', () => {
    expect(buildCollectionPrompt(bar)).toBe(buildCollectionPrompt(structuredClone(bar)));
  });

  it('labels strong drinks and batches, and lists syrups apart from drinks', () => {
    const recipe = (id: number, name: string, ingredients: string[]) =>
      ({ id, name, collection: null, ingredients, timesMade: 0, favorite: false });
    const prompt = buildCollectionPrompt({
      ...bar,
      recipes: [
        recipe(1, 'Bombo', ['¼ ounce simple syrup', '2 ounces gin']),
        recipe(2, 'Gimlet', ['2 oz Gin', '1 oz Lime Juice']),
        recipe(3, 'Gin Bowl', ['2 cups lime juice', '1 bottle gin']),
        recipe(4, 'Sugar Syrup', ['1 cup sugar', '1 cup water']),
      ],
    });
    const [, ready, , , others] = prompt.split('\n## ');

    expect(ready).toContain('Ready to make (3)');
    expect(ready).toMatch(/^- Bombo \| .* \| spirit-forward$/m);
    expect(ready).toMatch(/^- Gimlet \| gin; lime juice$/m);
    expect(ready).toMatch(/^- Gin Bowl \| .* \| batch$/m);
    expect(ready).not.toContain('Sugar Syrup');
    expect(others).toMatch(/^Not drinks/);
    expect(others).toContain('- Sugar Syrup');
  });

  it('says so when a huge collection is cut short', () => {
    const recipes = Array.from({ length: MAX_PROMPT_RECIPES + 5 }, (_, i) => ({
      id: i, name: `Drink ${i}`, collection: null, ingredients: ['1 oz Gin'], timesMade: 0, favorite: false,
    }));
    expect(buildCollectionPrompt({ ...bar, recipes })).toContain(`Only the ${MAX_PROMPT_RECIPES} closest`);
    expect(buildCollectionPrompt(bar)).not.toContain('closest to craftable are listed');
  });
});

describe('buildDiscoveryPrompt', () => {
  const recipe = (id: number, name: string, collection: string, timesMade = 0) =>
    ({ id, name, collection, ingredients: ['2 oz Gin'], timesMade, favorite: false });
  const ranked = rankRecipes({
    ...bar,
    recipes: [
      recipe(1, "Ti' Punch", 'Classics'),
      recipe(2, 'Ti Punch', 'Death & Co.'),
      recipe(3, 'Made Before', 'Classics', 2),
      recipe(4, 'Overlooked', 'Classics'),
      recipe(5, 'Other', 'Classics'),
      recipe(6, 'Gin Syrup', 'Classics'),
    ],
  });

  it('offers only drinks that were not suggested or made, in any version', () => {
    const [lately, fresh] = buildDiscoveryPrompt(ranked, [1]).split('\n\n');
    expect(lately).toContain("Ti' Punch");
    expect(fresh).toContain('- Overlooked | gin');
    expect(fresh).toContain('from Classics');
    expect(fresh).not.toMatch(/Punch|Made Before|Syrup/);
  });

  it('changes the order from one message to the next', () => {
    const order = (random: number) =>
      [...buildDiscoveryPrompt(ranked, [1], () => random).matchAll(/^- (\w+)/gm)].map((match) => match[1]);
    expect(order(0)).toEqual([...order(0.99)].reverse());
  });

  it('ignores suggestions whose recipe is gone', () => {
    expect(buildDiscoveryPrompt(ranked, [999])).toContain('Nothing yet');
  });
});

describe('findNamedRecipes', () => {
  it('reads bold names, with or without the book', () => {
    expect(findNamedRecipes('Try **Mai Tai**: or the **Gimlet (Classics)**, not Aviation.', bar.recipes)).toEqual([1, 3]);
    expect(findNamedRecipes('**Gimlet**', bar.recipes)).toEqual([3, 4]);
  });
});

describe('shortIngredient', () => {
  it.each([
    ['1½ ounces Rittenhouse 100 Rye', 'rittenhouse 100 rye'],
    ['2 1/2 oz Gin or vodka', 'gin or vodka'],
    ['8-10 Fresh mint leaves', 'mint leaves'],
    ['2 to 3 dashes Angostura bitters', 'angostura bitters'],
    ['1 oz 151 rum', '151 rum'],
    ['30ml lime juice', 'lime juice'],
    ['1 tsp. of sugar', 'sugar'],
    ['Teaspoon Pernod', 'pernod'],
    ['1 Lime, quartered', 'lime, quartered'],
    ['Club soda to top', 'club soda to top'],
    ['Partida tequila', 'partida tequila'],
    ['4 ounces unsweetened pineapple juice (see page 9)', 'pineapple juice'],
    ['8 ounces (1 cup) crushed ice', ''],
    ['1 oz Ice wine', 'ice wine'],
    ['1 ounce date syrup*', 'date syrup'],
  ])('%s', (ingredient, expected) => expect(shortIngredient(ingredient)).toBe(expected));
});

describe('trimHistory', () => {
  const messages = (count: number) => Array.from({ length: count }, (_, i) => i);

  it('keeps short chats whole and trims long ones in steps', () => {
    expect(trimHistory(messages(40))).toHaveLength(40);
    expect(trimHistory(messages(42))[0]).toBe(20);
    expect(trimHistory(messages(60))[0]).toBe(20);
    expect(trimHistory(messages(62))[0]).toBe(40);
  });
});

describe('runBartenderTool', () => {
  beforeEach(() => vi.resetAllMocks());

  it('adds items to the shopping list and reports only new ones', async () => {
    mocked(queryOne).mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 9 });
    mocked(execute).mockResolvedValue({ rows: [{ id: 1, name: 'Campari', checked: false, created_at: '' }] });

    const outcome = await runBartenderTool(7, 'add_to_shopping_list', { items: ['Campari', 'Orgeat', '  '] });

    expect(outcome.action).toEqual({ type: 'shopping_list', label: 'Added Campari to your shopping list' });
    expect(mocked(execute).mock.calls[0][1]).toEqual([7, 'Campari']);
  });

  it("only looks up the signed-in user's recipes", async () => {
    mocked(queryAll).mockResolvedValue([]);
    const outcome = await runBartenderTool(7, 'log_drink_made', { recipe_name: 'Gimlet' });
    expect(outcome.isError).toBe(true);
    expect(mocked(queryAll).mock.calls[0][1].slice(0, 2)).toEqual([7, 'Gimlet']);
    expect(execute).not.toHaveBeenCalled();
  });

  const gimlets = [
    { id: 3, name: 'Gimlet', collection: 'Classics', ingredients: '["2 oz Gin"]', instructions: 'Shake.', glass: 'Coupe' },
    { id: 4, name: 'Gimlet', collection: 'Death & Co.', ingredients: '["2 oz Gin"]', instructions: null, glass: null },
  ];

  it('asks which version was made instead of guessing', async () => {
    mocked(queryAll).mockResolvedValue(gimlets);
    const outcome = await runBartenderTool(7, 'log_drink_made', { recipe_name: 'Gimlet' });
    expect(outcome.isError).toBe(true);
    expect(outcome.content).toContain('Gimlet (Classics); Gimlet (Death & Co.)');
    expect(execute).not.toHaveBeenCalled();
  });

  it('looks up several recipes at once, with every version and the names it could not find', async () => {
    mocked(queryAll).mockResolvedValueOnce(gimlets).mockResolvedValueOnce([gimlets[1]]).mockResolvedValueOnce([]);
    const outcome = await runBartenderTool(7, 'get_recipes', { recipe_names: ['Gimlet', 'Gimlet (Death & Co.)', 'Nope'] });
    const { recipes, not_found } = JSON.parse(outcome.content);
    expect(recipes.map((recipe: { book: string }) => recipe.book)).toEqual(['Classics', 'Death & Co.']);
    expect(not_found).toEqual(['Nope']);
  });

  it('will not save a recipe that already exists', async () => {
    mocked(queryAll).mockResolvedValue([{ id: 1, name: 'Gimlet', collection: 'Classics' }]);
    const outcome = await runBartenderTool(7, 'save_recipe', { name: 'gimlet', ingredients: ['2 oz Gin'], instructions: '', glass: '' });
    expect(outcome.isError).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['add_to_shopping_list', { items: 'Campari' }],
    ['update_taste_notes', { notes: 5 }],
    ['save_recipe', null],
    ['drop_tables', {}],
  ])('rejects bad input for %s', async (name, input) => {
    mocked(queryAll).mockResolvedValue([]);
    expect((await runBartenderTool(7, name, input)).isError).toBe(true);
    expect(execute).not.toHaveBeenCalled();
  });

  it('has no tool that deletes anything', () => {
    expect(BARTENDER_TOOLS.map((tool) => tool.name).join(' ')).not.toMatch(/delete|remove|clear/);
  });
});

/** A stand-in for one streamed model response. */
function fakeResponse(text: string[], toolCalls: { name: string; input: unknown }[] = [], stopReason?: string) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const part of text) {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: part } };
      }
    },
    finalMessage: async () => ({
      model: 'test',
      usage: {},
      stop_reason: stopReason ?? (toolCalls.length > 0 ? 'tool_use' : 'end_turn'),
      content: [
        ...(text.length > 0 ? [{ type: 'text', text: text.join('') }] : []),
        ...toolCalls.map((call, i) => ({ type: 'tool_use', id: `call_${i}`, ...call })),
      ],
    }),
  };
}

/** The parameters of every message saved */
const savedMessages = () =>
  clientQuery.mock.calls.filter(([sql]) => sql.includes('INSERT INTO chat_messages')).map(([, params]) => params);

async function collect(message = 'hi', chatId: number | null = 5) {
  const events: BartenderEvent[] = [];
  for await (const event of bartenderService.reply(7, message, chatId)) events.push(event);
  return events;
}

describe('bartenderService.reply', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    mocked(queryAll).mockResolvedValue([]);
    mocked(queryOne).mockResolvedValue(null);
    mocked(transaction).mockImplementation(async (fn) => fn({ query: clientQuery }));
    // Chat 5 exists. A new chat gets number 6.
    clientQuery.mockImplementation(async (sql: string, params: unknown[]) => {
      if (sql.includes('UPDATE chats')) return { rows: params[0] === 5 ? [{ id: 5 }] : [] };
      return { rows: sql.includes('INSERT INTO chats') ? [{ id: 6 }] : [] };
    });
  });

  it('streams text and saves the exchange', async () => {
    streamMock.mockReturnValueOnce(fakeResponse(['Try a ', '**Gimlet**.']));
    expect(await collect('something with gin')).toEqual([
      { type: 'text', text: 'Try a ' },
      { type: 'text', text: '**Gimlet**.' },
      { type: 'saved', chatId: 5 },
    ]);
    expect(savedMessages()).toEqual([
      [7, 5, 'user', 'something with gin', '[]'],
      [7, 5, 'assistant', 'Try a **Gimlet**.', '[]'],
    ]);
  });

  it.each([null, 99])('starts a new chat when there is none open or it was deleted (%s)', async (chatId) => {
    streamMock.mockReturnValueOnce(fakeResponse(['Hello.']));
    expect((await collect('hi', chatId)).at(-1)).toEqual({ type: 'saved', chatId: 6 });
    expect(savedMessages().map((params) => params[1])).toEqual([6, 6]);
  });

  it('remembers which recipes it suggested', async () => {
    mocked(queryAll).mockImplementation(async (sql: string) =>
      sql.includes('FROM recipes') ? [{ id: 3, name: 'Gimlet', collection: 'Classics', ingredients: '["2 oz Gin"]', times_made: 0, favorite: false }] : []
    );
    streamMock.mockReturnValueOnce(fakeResponse(['Try a **Gimlet**.']));
    await collect('something with gin');
    const [sql, params] = clientQuery.mock.calls.at(-1)!;
    expect(sql).toContain('bartender_suggestions');
    expect(params).toEqual([7, [3]]);
  });

  it('runs a tool, returns its result to the model and reports the action', async () => {
    mocked(execute).mockResolvedValue({ rows: [{ id: 1, name: 'Campari', checked: false, created_at: '' }] });
    streamMock
      .mockReturnValueOnce(fakeResponse(['Sure.'], [{ name: 'add_to_shopping_list', input: { items: ['Campari'] } }]))
      .mockReturnValueOnce(fakeResponse(['Done!']));

    const events = await collect('add campari');

    const action = { type: 'shopping_list', label: 'Added Campari to your shopping list' };
    expect(events).toEqual([
      { type: 'text', text: 'Sure.' },
      { type: 'action', action },
      { type: 'text', text: '\n\nDone!' },
      { type: 'saved', chatId: 5 },
    ]);
    const secondRequest = streamMock.mock.calls[1][0];
    expect(secondRequest.messages.at(-1).content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'call_0', is_error: false });
    expect(savedMessages()[1]).toEqual([7, 5, 'assistant', 'Sure.\n\nDone!', JSON.stringify([action])]);
  });

  it('sends saved history and an unchanged system prompt on every round', async () => {
    mocked(queryAll).mockImplementation(async (sql: string) =>
      sql.includes('chat_messages') ? [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'Evening!' }] : []
    );
    streamMock
      .mockReturnValueOnce(fakeResponse([], [{ name: 'get_recipes', input: { recipe_names: ['x'] } }]))
      .mockReturnValueOnce(fakeResponse(['ok']));
    await collect('next');
    expect(mocked(queryAll).mock.calls.find(([sql]) => sql.includes('chat_messages'))![1]).toEqual([7, 5]);
    const [first, second] = streamMock.mock.calls.map((call) => call[0]);
    expect(first.messages.slice(0, 2)).toEqual([{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'Evening!' }]);
    expect(second.system).toEqual(first.system);
  });

  it('stops after a fixed number of tool rounds', async () => {
    streamMock.mockImplementation(() => fakeResponse([], [{ name: 'get_recipes', input: { recipe_names: ['x'] } }]));
    await expect(collect()).rejects.toThrow('went quiet');
    expect(streamMock).toHaveBeenCalledTimes(6);
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it('explains failures in plain words, without internal details, and saves nothing', async () => {
    streamMock.mockImplementation(() => { throw new Error('ECONNRESET at 10.0.0.4'); });
    await expect(collect()).rejects.toThrow('The bartender ran into a problem. Please try again.');

    streamMock.mockImplementation(() => { throw new Anthropic.RateLimitError(429, undefined, 'slow down', new Headers()); });
    await expect(collect()).rejects.toThrow('swamped');

    streamMock.mockImplementation(() => { throw new Error('400 Your credit balance is too low to access the Anthropic API. (request_id: req_1)'); });
    await expect(collect()).rejects.toThrow('out of API credit');

    streamMock.mockReturnValue(fakeResponse([], [], 'refusal'));
    await expect(collect()).rejects.toBeInstanceOf(BartenderError);

    vi.stubEnv('ANTHROPIC_API_KEY', '');
    await expect(collect()).rejects.toThrow("isn't set up yet");
    expect(clientQuery).not.toHaveBeenCalled();
  });
});

describe('bartenderService.identifyBottle', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
  });
  const respond = (text: string) => createMock.mockResolvedValue({ model: 't', usage: {}, stop_reason: 'end_turn', content: [{ type: 'text', text }] });

  it('returns the label details', async () => {
    const bottle = { name: 'Campari', category: 'liqueur', type: 'Amaro', abv: '24', origin: 'Italy' };
    respond(JSON.stringify(bottle));
    expect(await bartenderService.identifyBottle(7, Buffer.from('x'), 'image/png')).toEqual(bottle);
  });

  it('asks for a better photo when there is no label', async () => {
    respond(JSON.stringify({ name: '', category: 'pantry', type: '', abv: '', origin: '' }));
    await expect(bartenderService.identifyBottle(7, Buffer.from('x'), 'image/png')).rejects.toThrow("Couldn't read a label");
  });
});

describe('buildSpecsPrompt', () => {
  const recipe = (id: number, collection: string, ingredients: string[]) => ({ id, name: `Secret ${id}`, collection, ingredients, timesMade: 0, favorite: false });

  it('shows amounts from the professional books, without the names', () => {
    const prompt = buildSpecsPrompt([
      recipe(1, 'Death & Co.', ['2 oz rye (or bourbon)', '1 oz sweet vermouth', '2 dashes bitters']),
      recipe(2, 'Death & Co.', ['2 oz gin', '¾ oz lemon juice', '¾ oz simple syrup']),
      recipe(3, 'My Creations', ['5 oz gin', '1 oz lime juice', '1 oz syrup']),
    ]);
    expect(prompt).toMatch(/Stirred[^]*2 oz rye\s*; 1 oz sweet vermouth[^]*Sours[^]*2 oz gin; ¾ oz lemon juice/);
    expect(prompt).not.toMatch(/Secret|5 oz/);
  });

  it('is empty without such a book', () => {
    expect(buildSpecsPrompt([recipe(1, 'Classics', ['2 oz gin', '1 oz lime', '1 oz syrup'])])).toBe('');
  });
});

describe('bartenderService.designDrink', () => {
  const draft = { name: '', glass: '', instructions: '', ingredients: ['2 oz Gin'], balance: 'acid 0.00' };
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    mocked(queryAll).mockImplementation(async (sql: string) =>
      sql.includes('inventory_items') ? [{ name: 'Tanqueray', type: 'Gin', classification: null, abv: '47.3', notes: 'juniper' }] : []
    );
  });
  const respond = (stop_reason: string, text: string) =>
    createMock.mockResolvedValue({ model: 't', usage: {}, stop_reason, content: [{ type: 'text', text }] });

  it('sends the bar, the drink and its balance, and drops unusable lines', async () => {
    const line = { name: 'Gin', amount: 2, unit: 'oz', bottle: 'Tanqueray', abv: 47.3, range: { from: 1.5, to: 2 } };
    respond('end_turn', JSON.stringify({
      reply: 'Hi', name: 'X', glass: 'Coupe', homemade: [{ name: 'Syrup', instructions: 'Stir.' }, { name: 'Ice', instructions: ' ' }], instructions: 'Stir.', ingredients: [line, { ...line, name: ' ' }, { ...line, name: 'Lemon twist', amount: 0 }, { ...line, amount: 3 }],
    }));
    const designed = await bartenderService.designDrink(7, 'add some acid', draft, true);
    expect(designed.ingredients).toEqual([line, { ...line, name: 'Lemon twist', amount: null, range: null }, { ...line, amount: 3, range: null }]);

    expect(designed.homemade).toEqual([{ name: 'Syrup', instructions: 'Stir.' }]);

    const sent = createMock.mock.calls[0][0];
    expect(sent.system[1].text).toContain('- Tanqueray | Gin | 47.3% | notes: juniper');
    expect(sent.messages[0].content).toContain('- 2 oz Gin\nBalance: acid 0.00');
    expect(sent.messages[0].content).toContain('add some acid');
    expect(JSON.stringify(sent.system)).not.toContain('# Places to start');

    await bartenderService.designDrink(7, 'surprise me', { ...draft, ingredients: [] });
    expect(JSON.stringify(createMock.mock.calls[1][0].system)).not.toContain('Tanqueray');
    expect(createMock.mock.calls[1][0].system.at(-1).text).toContain('# Places to start');
  });

  it('explains a refusal and an unreadable answer', async () => {
    respond('refusal', '');
    await expect(bartenderService.designDrink(7, 'x', draft)).rejects.toThrow("can't help with that one");
    respond('max_tokens', '{"reply": "Hal');
    await expect(bartenderService.designDrink(7, 'x', draft)).rejects.toThrow('ran into a problem');
  });
});
