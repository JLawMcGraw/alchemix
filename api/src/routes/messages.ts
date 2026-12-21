/**
 * AI Bartender Routes
 *
 * - POST   /api/messages/stream            Send a message, stream the reply (SSE)
 * - GET    /api/messages/history           The saved conversation and taste notes
 * - DELETE /api/messages/history           Start a new chat
 * - PUT    /api/messages/taste-notes       Edit what the bartender remembers
 * - GET    /api/messages/dashboard-insight Short suggestion for the dashboard
 * - POST   /api/messages/identify-bottle   Read a bottle label from a photo
 *
 * Only routes that call the AI are rate limited, per user.
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { authMiddleware } from '../middleware/auth';
import { userRateLimit } from '../middleware/userRateLimit';
import { BartenderError, bartenderService, type LabelImageType } from '../services/bartender/BartenderService';
import { clearChat, getChat, getTasteNotes, setTasteNotes } from '../services/bartender/chatHistory';
import { asyncHandler } from '../utils/asyncHandler';
import { logger } from '../utils/logger';

const router = Router();

const MAX_MESSAGE_LENGTH = 2000;
const LABEL_IMAGE_TYPES: string[] = ['image/jpeg', 'image/png', 'image/webp'] satisfies LabelImageType[];

const labelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, LABEL_IMAGE_TYPES.includes(file.mimetype)),
});

/** Dashboard notes are kept for a few hours, since the dashboard loads often. */
const NOTE_TTL_MS = 6 * 60 * 60 * 1000;
const noteCache = new Map<number, { insight: string; expires: number }>();

function sendBartenderError(res: Response, error: unknown): void {
  if (!(error instanceof BartenderError)) throw error;
  res.status(error.status).json({ success: false, error: error.message });
}

router.use(authMiddleware);

router.post('/stream', userRateLimit(30, 60), asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';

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
    for await (const event of bartenderService.reply(userId, message, controller.signal)) {
      send(event.type === 'text' ? { text: event.text } : { action: event.action });
    }
    send({ done: true });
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
  const [messages, tasteNotes] = await Promise.all([getChat(userId), getTasteNotes(userId)]);
  res.json({ success: true, data: { messages, tasteNotes } });
}));

router.delete('/history', asyncHandler(async (req: Request, res: Response) => {
  await clearChat(req.user!.userId);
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
