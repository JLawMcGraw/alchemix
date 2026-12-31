/**
 * Lab Notebook Routes
 *
 * - GET    /api/notebook                  Drinks made and experiments, newest first
 * - POST   /api/notebook/experiments      Save the result of a side-by-side tasting
 * - DELETE /api/notebook/experiments/:id  Remove one
 *
 * Drinks are logged through POST /api/recipes/:id/made.
 */

import { Router, Request, Response } from 'express';
import { NotFoundError, ValidationError } from '../errors/AppError';
import { authMiddleware } from '../middleware/auth';
import { apiLimiter } from '../config/rateLimiter';
import { notebookService } from '../services/NotebookService';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(authMiddleware, apiLimiter);

router.get('/', asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const [log, experiments] = await Promise.all([notebookService.getLog(userId), notebookService.getExperiments(userId)]);
  res.json({ success: true, data: { log, experiments } });
}));

router.post('/experiments', asyncHandler(async (req: Request, res: Response) => {
  const experiment = await notebookService.addExperiment(req.user!.userId, req.body);
  res.status(201).json({ success: true, data: experiment });
}));

router.delete('/experiments/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ValidationError('Invalid experiment ID');
  if (!(await notebookService.deleteExperiment(req.user!.userId, id))) throw new NotFoundError('Experiment not found');
  res.json({ success: true });
}));

export default router;
