/**
 * AI Bartender Routes
 *
 * - POST   /api/messages/stream            Send a message, stream the reply (SSE)
 * - GET    /api/messages/history           A saved chat (?chatId=, or the last one) and taste notes
 * - GET    /api/messages/chats             Every saved chat, by its first question
 * - DELETE /api/messages/chats/:id         Delete a chat
 * - PUT    /api/messages/taste-notes       Edit what the bartender remembers
 * - GET    /api/messages/dashboard-insight Short suggestion for the dashboard
 * - POST   /api/messages/design-drink      Make or change a drink in the builder
 * - POST   /api/messages/identify-bottle   Read a bottle label from a photo
 *
 * Only routes that call the AI are rate limited, per user.
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { authMiddleware } from '../middleware/auth';
import { apiLimiter } from '../config/rateLimiter';
import { userRateLimit } from '../middleware/userRateLimit';
import { BartenderError, bartenderService, type LabelImageType } from '../services/bartender/BartenderService';
import { deleteChat, getChat, getTasteNotes, listChats, setTasteNotes } from '../services/bartender/chatHistory';
import { asyncHandler } from '../utils/asyncHandler';
import { logger } from '../utils/logger';

const router = Router();

const MAX_MESSAGE_LENGTH = 2000;
const MAX_DRINK_LINES = 30;
const LABEL_IMAGE_TYPES: string[] = ['image/jpeg', 'image/png', 'image/webp'] satisfies LabelImageType[];

const labelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, LABEL_IMAGE_TYPES.includes(file.mimetype)),
});

/** Dashboard notes are kept for a few hours, since the dashboard loads often. */
const NOTE_TTL_MS = 6 * 60 * 60 * 1000;
const noteCache = new Map<number, { insight: string; expires: number }>();

/** A chat id from a request, or null if it isn't one */
function readChatId(value: unknown): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

/** Text from a request, or '' if it isn't any */
function readText(value: unknown, maxLength: number = MAX_MESSAGE_LENGTH): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function sendBartenderError(res: Response, error: unknown): void {
  if (!(error instanceof BartenderError)) throw error;
  res.status(error.status).json({ success: false, error: error.message });
}

router.use(authMiddleware, apiLimiter);

router.post('/stream', userRateLimit(30, 60), asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  const chatId = readChatId(req.body.chatId);

  if (!message) {
    return res.status(400).json({ success: false, error: 'Message is required' });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ success: false, error: `Message too long (maximum ${MAX_MESSAGE_LENGTH} characters)` });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Stop paying for a reply nobody is reading
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    for await (const event of bartenderService.reply(userId, message, chatId, controller.signal)) {
      if (event.type === 'text') send({ text: event.text });
      else if (event.type === 'action') send({ action: event.action });
      else send({ done: true, chatId: event.chatId });
    }
  } catch (error) {
    if (controller.signal.aborted) {
      logger.info('Chat reply abandoned by client', { userId });
      return;
    }
    send({ error: error instanceof BartenderError ? error.message : 'Something went wrong. Please try again.' });
  }
  res.end();
}));

router.get('/history', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const [chat, tasteNotes] = await Promise.all([getChat(userId, readChatId(req.query.chatId)), getTasteNotes(userId)]);
  res.json({ success: true, data: { chatId: chat?.id ?? null, messages: chat?.messages ?? [], tasteNotes } });
}));

router.get('/chats', asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await listChats(req.user!.userId) });
}));

router.delete('/chats/:id', asyncHandler(async (req: Request, res: Response) => {
  const chatId = readChatId(req.params.id);
  if (chatId === null || !await deleteChat(req.user!.userId, chatId)) {
    return res.status(404).json({ success: false, error: 'Chat not found' });
  }
  res.json({ success: true });
}));

router.put('/taste-notes', asyncHandler(async (req: Request, res: Response) => {
  if (typeof req.body.notes !== 'string') {
    return res.status(400).json({ success: false, error: 'Notes must be text' });
  }
  const tasteNotes = await setTasteNotes(req.user!.userId, req.body.notes);
  res.json({ success: true, data: { tasteNotes } });
}));

router.get('/dashboard-insight', userRateLimit(30, 60), asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const cached = noteCache.get(userId);
  if (cached && cached.expires > Date.now()) {
    return res.json({ success: true, data: { insight: cached.insight } });
  }

  try {
    const insight = await bartenderService.getDashboardNote(userId);
    if (insight) noteCache.set(userId, { insight, expires: Date.now() + NOTE_TTL_MS });
    res.json({ success: true, data: { insight } });
  } catch (error) {
    sendBartenderError(res, error);
  }
}));

router.post('/design-drink', userRateLimit(30, 60), asyncHandler(async (req: Request, res: Response) => {
  const wanted = readText(req.body.request, 500);
  if (!wanted) {
    return res.status(400).json({ success: false, error: 'Say what you would like' });
  }
  const drink = req.body.drink ?? {};
  const lines: unknown[] = Array.isArray(drink.ingredients) ? drink.ingredients : [];

  try {
    const designed = await bartenderService.designDrink(req.user!.userId, wanted, {
      name: readText(drink.name),
      glass: readText(drink.glass),
      instructions: readText(drink.instructions),
      ingredients: lines.slice(0, MAX_DRINK_LINES).map((line) => readText(line, 300)).filter(Boolean),
      balance: readText(drink.balance),
    }, req.body.onlyOwnBottles === true);
    res.json({ success: true, data: designed });
  } catch (error) {
    sendBartenderError(res, error);
  }
}));

router.post(
  '/identify-bottle',
  userRateLimit(30, 60),
  labelUpload.single('image'),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Add a JPG, PNG or WebP photo' });
    }
    try {
      const mediaType = req.file.mimetype as LabelImageType;
      const bottle = await bartenderService.identifyBottle(req.user!.userId, req.file.buffer, mediaType);
      res.json({ success: true, data: bottle });
    } catch (error) {
      sendBartenderError(res, error);
    }
  })
);

export default router;
