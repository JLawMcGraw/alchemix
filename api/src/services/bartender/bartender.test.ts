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
import { buildCollectionPrompt, MAX_PROMPT_RECIPES, type BarData } from './prompt';
import { BARTENDER_TOOLS, runBartenderTool } from './tools';

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

const bar: BarData = {
  recipes: [
    { name: 'Mai Tai', ingredients: ['2 oz Rum', '1 oz Lime Juice', '0.5 oz Orgeat', '0.5 oz Curacao'], glass: null, timesMade: 0 },
    { name: 'Aviation', ingredients: ['2 oz Gin', '0.75 oz Lemon Juice', '0.25 oz Creme de Violette'], glass: 'Coupe', timesMade: 0 },
    { name: 'Gimlet', ingredients: ['2 oz Gin', '1 oz Lime Juice'], glass: 'Coupe', timesMade: 2 },
  ],
  bottles: [
    { name: 'Tanqueray', type: 'London Dry', classification: null, abv: '47.3%', notes: 'my favorite\nfor sours' },
    { name: 'Limes', type: null, classification: null, abv: null, notes: null },
    { name: 'Lemons', type: null, classification: null, abv: null, notes: null },
  ],
  favorites: ['gimlet'],
  tasteNotes: 'Dislikes licorice',
};

describe('buildCollectionPrompt', () => {
  it('groups every recipe by what the user can make', () => {
    const prompt = buildCollectionPrompt(bar);
    const [, ready, missingOne, missingMore] = prompt.split('\n## ');

    expect(ready).toContain('Ready to make (1)');
    expect(ready).toContain('- Gimlet | 2 oz Gin; 1 oz Lime Juice | glass: Coupe | made 2x | favorite');
    expect(missingOne).toContain('- Aviation');
    expect(missingOne).toContain('MISSING: creme de violette');
    expect(missingMore).toContain('- Mai Tai');
  });

  it("includes the user's own bottle notes and taste notes on one line each", () => {
    const prompt = buildCollectionPrompt(bar);
    expect(prompt).toContain('- Tanqueray | London Dry | 47.3% | notes: my favorite for sours');
    expect(prompt).toContain('# Taste notes\nDislikes licorice');
  });

  it('is identical between turns, so it can be cached', () => {
    expect(buildCollectionPrompt(bar)).toBe(buildCollectionPrompt(structuredClone(bar)));
  });

  it('says so when a huge collection is cut short', () => {
    const recipes = Array.from({ length: MAX_PROMPT_RECIPES + 5 }, (_, i) => ({
      name: `Drink ${i}`, ingredients: ['1 oz Gin'], glass: null, timesMade: 0,
    }));
    expect(buildCollectionPrompt({ ...bar, recipes })).toContain(`Only the ${MAX_PROMPT_RECIPES} closest`);
    expect(buildCollectionPrompt(bar)).not.toContain('closest to craftable are listed');
  });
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
    mocked(queryOne).mockResolvedValue(null);
    const outcome = await runBartenderTool(7, 'log_drink_made', { recipe_name: 'Gimlet' });
    expect(outcome.isError).toBe(true);
    expect(mocked(queryOne).mock.calls[0][1]).toEqual([7, 'Gimlet']);
    expect(execute).not.toHaveBeenCalled();
  });

  it('will not save a recipe that already exists', async () => {
    mocked(queryOne).mockResolvedValue({ id: 1, name: 'Gimlet' });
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
    mocked(queryOne).mockResolvedValue(null);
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

async function collect(message = 'hi') {
  const events: BartenderEvent[] = [];
  for await (const event of bartenderService.reply(7, message)) events.push(event);
  return events;
}

describe('bartenderService.reply', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    mocked(queryAll).mockResolvedValue([]);
    mocked(queryOne).mockResolvedValue(null);
    mocked(transaction).mockImplementation(async (fn) => fn({ query: clientQuery }));
  });

  it('streams text and saves the exchange', async () => {
    streamMock.mockReturnValueOnce(fakeResponse(['Try a ', '**Gimlet**.']));
    expect(await collect('something with gin')).toEqual([
      { type: 'text', text: 'Try a ' },
      { type: 'text', text: '**Gimlet**.' },
    ]);
    expect(clientQuery.mock.calls.map((call) => call[1])).toEqual([
      [7, 'user', 'something with gin', '[]'],
      [7, 'assistant', 'Try a **Gimlet**.', '[]'],
    ]);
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
    ]);
    const secondRequest = streamMock.mock.calls[1][0];
    expect(secondRequest.messages.at(-1).content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'call_0', is_error: false });
    expect(clientQuery.mock.calls[1][1]).toEqual([7, 'assistant', 'Sure.\n\nDone!', JSON.stringify([action])]);
  });

  it('sends saved history and an unchanged system prompt on every round', async () => {
    mocked(queryAll).mockImplementation(async (sql: string) =>
      sql.includes('chat_messages') ? [{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'Evening!' }] : []
    );
    streamMock
      .mockReturnValueOnce(fakeResponse([], [{ name: 'get_recipe_instructions', input: { recipe_name: 'x' } }]))
      .mockReturnValueOnce(fakeResponse(['ok']));
    await collect('next');
    const [first, second] = streamMock.mock.calls.map((call) => call[0]);
    expect(first.messages.slice(0, 2)).toEqual([{ role: 'user', content: 'hello' }, { role: 'assistant', content: 'Evening!' }]);
    expect(second.system).toEqual(first.system);
  });

  it('stops after a fixed number of tool rounds', async () => {
    streamMock.mockImplementation(() => fakeResponse([], [{ name: 'get_recipe_instructions', input: { recipe_name: 'x' } }]));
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
