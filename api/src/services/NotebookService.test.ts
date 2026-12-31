import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../database/db', () => ({ queryOne: vi.fn(), queryAll: vi.fn(), execute: vi.fn() }));
vi.mock('../middleware/auth', () => ({
  authMiddleware: vi.fn((req: Request & { user?: { userId: number } }, _res: Response, next: NextFunction) => {
    req.user = { userId: 1 };
    next();
  }),
}));

import { execute, queryAll, queryOne } from '../database/db';
import { errorHandler } from '../middleware/errorHandler';
import notebookRoutes from '../routes/notebook';
import { readMadeDetails } from './NotebookService';

const app = express();
app.use(express.json());
app.use('/api/notebook', notebookRoutes);
app.use(errorHandler);

const RESULT = { title: 'Daiquiri', recipe_a_id: 5, recipe_b_id: 5, label_a: 'El Dorado 8', label_b: 'Hampden', winner: 'a', note: ' Rounder ' };

beforeEach(() => vi.clearAllMocks());

describe('readMadeDetails', () => {
  it('takes a rating, a note and the bottles', () => {
    expect(readMadeDetails({ rating: 3, note: '  Less lime ', bottles: ['El Dorado 8', '', 4] })).toEqual({
      rating: 3, note: 'Less lime', bottles: ['El Dorado 8'],
    });
  });

  it('needs none of them', () => {
    expect(readMadeDetails(undefined)).toEqual({ rating: null, note: null, bottles: [] });
  });

  it.each([0, 4, 2.5, '3'])('turns down a rating of %s', (rating) => {
    expect(() => readMadeDetails({ rating })).toThrow('Rating must be 1, 2 or 3');
  });
});

describe('notebook routes', () => {
  it('returns the log and the experiments of the user', async () => {
    vi.mocked(queryAll).mockResolvedValueOnce([{ id: 1 }]).mockResolvedValueOnce([{ id: 2 }]);
    const res = await request(app).get('/api/notebook');
    expect(res.body.data).toEqual({ log: [{ id: 1 }], experiments: [{ id: 2 }] });
    for (const [sql, params] of vi.mocked(queryAll).mock.calls) {
      expect(sql).toContain('WHERE user_id = $1');
      expect(params?.[0]).toBe(1);
    }
  });

  it('saves a result, and only links recipes the user owns', async () => {
    vi.mocked(queryOne).mockResolvedValue({ id: 3 });
    const res = await request(app).post('/api/notebook/experiments').send(RESULT);
    expect(res.status).toBe(201);
    const [sql, params] = vi.mocked(queryOne).mock.calls[0];
    expect(sql).toContain('id = $3 AND user_id = $1');
    expect(params).toEqual([1, 'Daiquiri', 5, 5, 'El Dorado 8', 'Hampden', 'a', 'Rounder']);
  });

  it.each([{ winner: 'c' }, { title: ' ' }, { label_b: undefined }])('turns down %o', async (change) => {
    const res = await request(app).post('/api/notebook/experiments').send({ ...RESULT, ...change });
    expect(res.status).toBe(400);
    expect(queryOne).not.toHaveBeenCalled();
  });

  it("deletes only the user's own result", async () => {
    vi.mocked(execute).mockResolvedValue({ rowCount: 0 } as never);
    expect((await request(app).delete('/api/notebook/experiments/9')).status).toBe(404);
    expect(vi.mocked(execute).mock.calls[0][1]).toEqual([9, 1]);
    expect((await request(app).delete('/api/notebook/experiments/abc')).status).toBe(400);
  });
});
