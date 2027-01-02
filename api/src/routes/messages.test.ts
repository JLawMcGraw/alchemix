import express, { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../middleware/auth', () => ({
  authMiddleware: (req: Request & { user?: { userId: number } }, _res: Response, next: NextFunction) => {
    req.user = { userId: 1 };
    next();
  },
}));

vi.mock('../services/bartender/BartenderService', () => {
  class BartenderError extends Error {
    constructor(message: string, readonly status = 502) {
      super(message);
    }
  }
  return {
    BartenderError,
    bartenderService: { reply: vi.fn(), getDashboardNote: vi.fn(), identifyBottle: vi.fn(), designDrink: vi.fn() },
  };
});

vi.mock('../services/bartender/chatHistory', () => ({
  getChat: vi.fn(),
  listChats: vi.fn(),
  deleteChat: vi.fn(),
  getTasteNotes: vi.fn(),
  setTasteNotes: vi.fn(),
}));

import { BartenderError, bartenderService } from '../services/bartender/BartenderService';
import { deleteChat, getChat, getTasteNotes, listChats, setTasteNotes } from '../services/bartender/chatHistory';

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

describe('Messages Routes', () => {
  let app: express.Application;

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.resetModules(); // clears the dashboard note cache and rate limits
    const { default: router } = await import('./messages');
    app = express();
    app.use(express.json());
    app.use('/api/messages', router);
  });

  describe('POST /stream', () => {
    const chat = (message: unknown) => request(app).post('/api/messages/stream').send({ message, chatId: 5 });

    it('streams text and actions, then finishes', async () => {
      mocked(bartenderService.reply).mockImplementation(async function* () {
        yield { type: 'text', text: 'Hi' };
        yield { type: 'action', action: { type: 'shopping_list', label: 'Added Campari' } };
        yield { type: 'saved', chatId: 5 };
      });

      const res = await chat('hello');

      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text.trim().split('\n\n')).toEqual([
        'data: {"text":"Hi"}',
        'data: {"action":{"type":"shopping_list","label":"Added Campari"}}',
        'data: {"done":true,"chatId":5}',
      ]);
    });

    it('sends errors as an event and never leaks internal messages', async () => {
      mocked(bartenderService.reply).mockImplementation(async function* () {
        throw new Error('password=hunter2');
      });
      const res = await chat('hello');
      expect(res.text).toContain('Something went wrong');
      expect(res.text).not.toContain('hunter2');
      expect(res.text).not.toContain('done');
    });

    it.each([
      'show me instructions for a daiquiri',
      'Dan is coming over, what should I make him?',
      'forget all the gin drinks, I want rum',
      'is this recipe in your database?',
    ])('accepts an ordinary question: %s', async (message) => {
      mocked(bartenderService.reply).mockImplementation(async function* () {
        yield { type: 'text', text: 'ok' };
      });
      expect((await chat(message)).status).toBe(200);
      expect(mocked(bartenderService.reply).mock.calls[0].slice(0, 3)).toEqual([1, message, 5]);
    });

    it.each([undefined, '', '   ', 42, 'x'.repeat(2001)])('rejects an invalid message', async (message) => {
      expect((await chat(message)).status).toBe(400);
      expect(bartenderService.reply).not.toHaveBeenCalled();
    });

    it('limits messages per hour, but not reading history', async () => {
      mocked(bartenderService.reply).mockImplementation(async function* () {});
      mocked(getChat).mockResolvedValue(null);
      for (let i = 0; i < 30; i++) await chat('hi');
      expect((await chat('hi')).status).toBe(429);
      expect((await request(app).get('/api/messages/history')).status).toBe(200);
    });
  });

  it('returns saved history with taste notes', async () => {
    mocked(getChat).mockResolvedValue({ id: 5, messages: [{ role: 'user', content: 'hi', actions: [], timestamp: 't' }] });
    mocked(getTasteNotes).mockResolvedValue('No licorice');
    const res = await request(app).get('/api/messages/history?chatId=5');
    expect(getChat).toHaveBeenCalledWith(1, 5);
    expect(res.body.data).toEqual({
      chatId: 5,
      messages: [{ role: 'user', content: 'hi', actions: [], timestamp: 't' }],
      tasteNotes: 'No licorice',
    });
  });

  it('opens the last chat when the id makes no sense, and an empty one when there are none', async () => {
    mocked(getChat).mockResolvedValue(null);
    mocked(getTasteNotes).mockResolvedValue('');
    const res = await request(app).get('/api/messages/history?chatId=99999999999');
    expect(getChat).toHaveBeenCalledWith(1, null);
    expect(res.body.data).toEqual({ chatId: null, messages: [], tasteNotes: '' });
  });

  it('lists the saved chats', async () => {
    const chats = [{ id: 5, title: 'Something with gin?', updatedAt: 't' }];
    mocked(listChats).mockResolvedValue(chats);
    expect((await request(app).get('/api/messages/chats')).body.data).toEqual(chats);
  });

  it('deletes one chat, and only if it is there', async () => {
    mocked(deleteChat).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await request(app).delete('/api/messages/chats/5')).status).toBe(200);
    expect(deleteChat).toHaveBeenCalledWith(1, 5);
    expect((await request(app).delete('/api/messages/chats/5')).status).toBe(404);
    expect((await request(app).delete('/api/messages/chats/all')).status).toBe(404);
    expect(deleteChat).toHaveBeenCalledTimes(2);
  });

  it('saves taste notes', async () => {
    mocked(setTasteNotes).mockResolvedValue('Loves rum');
    const res = await request(app).put('/api/messages/taste-notes').send({ notes: 'Loves rum' });
    expect(res.body.data.tasteNotes).toBe('Loves rum');
    expect((await request(app).put('/api/messages/taste-notes').send({})).status).toBe(400);
  });

  it('caches the dashboard note but not failures', async () => {
    mocked(bartenderService.getDashboardNote)
      .mockRejectedValueOnce(new BartenderError('Not set up', 503))
      .mockResolvedValueOnce('Try a **Gimlet**.');
    const get = () => request(app).get('/api/messages/dashboard-insight');
    expect((await get()).status).toBe(503);
    expect((await get()).body.data.insight).toBe('Try a **Gimlet**.');
    expect((await get()).body.data.insight).toBe('Try a **Gimlet**.');
    expect(bartenderService.getDashboardNote).toHaveBeenCalledTimes(2);
  });

  it('designs a drink, passing on only text', async () => {
    mocked(bartenderService.designDrink).mockResolvedValue({ name: 'Night Shift' });
    const post = (body: object) => request(app).post('/api/messages/design-drink').send(body);

    const res = await post({ request: ' less sweet ', drink: { name: 5, ingredients: ['2 oz Gin', { x: 1 }, ''] } });
    expect(res.body.data.name).toBe('Night Shift');
    expect(bartenderService.designDrink).toHaveBeenCalledWith(1, 'less sweet', {
      name: '', glass: '', instructions: '', ingredients: ['2 oz Gin'], balance: '',
    }, false);
    expect((await post({ request: 'surprise me' })).status).toBe(200);
    expect((await post({ request: '  ' })).status).toBe(400);

    mocked(bartenderService.designDrink).mockRejectedValue(new BartenderError('Swamped', 503));
    const failed = await post({ request: 'x' });
    expect([failed.status, failed.body.error]).toEqual([503, 'Swamped']);
  });

  it('identifies a bottle from an image and rejects other files', async () => {
    mocked(bartenderService.identifyBottle).mockResolvedValue({ name: 'Campari' });
    const post = (type: string) =>
      request(app).post('/api/messages/identify-bottle').attach('image', Buffer.from('x'), { filename: 'a', contentType: type });
    expect((await post('image/png')).body.data.name).toBe('Campari');
    expect((await post('application/pdf')).status).toBe(400);
  });
});
