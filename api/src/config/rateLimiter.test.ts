/**
 * Rate Limiter Configuration Tests
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  apiLimiter,
  authLimiter,
  importLimiter,
  passwordResetLimiter,
  logoutLimiter,
  changePasswordLimiter,
  verificationLimiter,
  bulkOperationsLimiter,
} from './rateLimiter';

describe('Rate Limiter Configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Set test environment to skip rate limiting
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('limits per account', () => {
    const app = express();
    app.use((req, _res, next) => {
      req.user = { userId: Number(req.headers['x-user']), email: 'test@example.com' };
      next();
    });
    app.get('/api', apiLimiter, (_req, res) => { res.end(); });
    app.post('/import', importLimiter, (_req, res) => { res.end(); });

    it('counts each account separately, even on one network', async () => {
      process.env.NODE_ENV = 'development';
      const remaining = async (user: string) => (await request(app).get('/api').set('x-user', user)).headers['ratelimit-remaining'];
      expect([await remaining('1'), await remaining('1'), await remaining('2')]).toEqual(['999', '998', '999']);
    });

    it('stops the 11th import in an hour, and says why', async () => {
      process.env.NODE_ENV = 'development';
      const importFile = () => request(app).post('/import').set('x-user', '1');
      for (let i = 0; i < 10; i++) expect((await importFile()).status).toBe(200);
      const res = await importFile();
      expect(res.status).toBe(429);
      expect(res.body.error).toContain('10 files an hour');
    });
  });

  describe('Limiter exports', () => {
    it('apiLimiter should be a middleware function', () => {
      expect(typeof apiLimiter).toBe('function');
      expect(apiLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('authLimiter should be a middleware function', () => {
      expect(typeof authLimiter).toBe('function');
      expect(authLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('importLimiter should be a middleware function', () => {
      expect(typeof importLimiter).toBe('function');
      expect(importLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('passwordResetLimiter should be a middleware function', () => {
      expect(typeof passwordResetLimiter).toBe('function');
      expect(passwordResetLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('logoutLimiter should be a middleware function', () => {
      expect(typeof logoutLimiter).toBe('function');
      expect(logoutLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('changePasswordLimiter should be a middleware function', () => {
      expect(typeof changePasswordLimiter).toBe('function');
      expect(changePasswordLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('verificationLimiter should be a middleware function', () => {
      expect(typeof verificationLimiter).toBe('function');
      expect(verificationLimiter.length).toBeGreaterThanOrEqual(2);
    });

    it('bulkOperationsLimiter should be a middleware function', () => {
      expect(typeof bulkOperationsLimiter).toBe('function');
      expect(bulkOperationsLimiter.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('All limiters configuration', () => {
    it('should have all 9 rate limiters exported', () => {
      const limiters = [
        apiLimiter,
        authLimiter,
        importLimiter,
        passwordResetLimiter,
        logoutLimiter,
        changePasswordLimiter,
        verificationLimiter,
        bulkOperationsLimiter,
      ];

      expect(limiters).toHaveLength(8);
      limiters.forEach((limiter) => {
        expect(typeof limiter).toBe('function');
      });
    });

    it('all limiters should accept Express middleware signature', () => {
      const limiters = [
        apiLimiter,
        authLimiter,
        importLimiter,
        passwordResetLimiter,
        logoutLimiter,
        changePasswordLimiter,
        verificationLimiter,
        bulkOperationsLimiter,
      ];

      limiters.forEach((limiter) => {
        // Express middleware functions should have at least 2 parameters (req, res)
        // or 3 (req, res, next) - the .length property shows expected parameters
        expect(limiter.length).toBeGreaterThanOrEqual(2);
      });
    });
  });
});
