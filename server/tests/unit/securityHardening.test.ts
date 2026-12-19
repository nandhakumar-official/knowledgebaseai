import type { NextFunction, Request, Response } from 'express';
import { loadEnv } from '../../src/config/env';
import { sanitizeRequestMiddleware } from '../../src/middleware/sanitize';

describe('Security Hardening', () => {
  it('strips MongoDB operators and prototype-pollution keys from body and query', () => {
    const req = {
      body: {
        email: 'user@example.com',
        $where: 'sleep(5000)',
        nested: {
          $ne: '',
          'profile.role': 'admin',
          safe: 'value',
        },
        list: [{ $gt: 0, title: 'Note 1' }],
      },
      query: {
        q: 'rag',
        $regex: '.*',
        'user.role': 'admin',
      },
    } as unknown as Request;

    const next = jest.fn() as NextFunction;
    sanitizeRequestMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.body).toEqual({
      email: 'user@example.com',
      nested: { safe: 'value' },
      list: [{ title: 'Note 1' }],
    });
    expect(req.query).toEqual({ q: 'rag' });
  });

  it('rejects weak or default JWT_SECRET when NODE_ENV is production', () => {
    const originalEnv = { ...process.env };
    try {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'dev-insecure-secret-change-in-production';
      expect(() => loadEnv()).toThrow(/JWT_SECRET must be at least 32 characters/i);

      process.env.JWT_SECRET = 'too-short-secret';
      expect(() => loadEnv()).toThrow(/JWT_SECRET must be at least 32 characters/i);

      process.env.JWT_SECRET = 'a-very-strong-production-secret-at-least-32-chars';
      expect(() => loadEnv()).not.toThrow();
    } finally {
      process.env = originalEnv;
    }
  });

  it('sanitizes whitespace, quotes, newlines, and trailing slashes from CLIENT_URL', () => {
    const originalEnv = { ...process.env };
    try {
      process.env.NODE_ENV = 'test';
      process.env.CLIENT_URL = ' "https://knowledgebase-ai-uxwt.onrender.com/\n" ';
      process.env.GOOGLE_CALLBACK_URL =
        ' "https://knowledgebase-ai-uxwt.onrender.com/api/auth/google/callback\r\n" ';
      const loaded = loadEnv();
      expect(loaded.CLIENT_URL).toBe('https://knowledgebase-ai-uxwt.onrender.com');
      expect(loaded.GOOGLE_CALLBACK_URL).toBe(
        'https://knowledgebase-ai-uxwt.onrender.com/api/auth/google/callback',
      );
    } finally {
      process.env = originalEnv;
    }
  });
});
