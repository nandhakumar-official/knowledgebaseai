import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from './errorHandler';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  keyPrefix: string;
  windowMs: number;
  max: number;
  message: string;
  keyGenerator?: (req: Request) => string;
}

const MAX_STORE_ENTRIES = 5000;
const stores = new Set<Map<string, RateLimitBucket>>();

function getClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return ip.replace(/^::ffff:/, '');
}

function pruneExpiredBuckets(store: Map<string, RateLimitBucket>, now: number): void {
  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) {
      store.delete(key);
    }
  }
}

/**
 * Clears all in-memory rate-limit counters. Useful in automated tests.
 */
export function resetAllRateLimiters(): void {
  for (const store of stores) {
    store.clear();
  }
}

/**
 * Creates a fixed-window Express rate limiter that blocks abusive traffic
 * before handlers touch MongoDB Atlas or third-party AI APIs.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const store = new Map<string, RateLimitBucket>();
  stores.add(store);

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (store.size >= MAX_STORE_ENTRIES) {
      pruneExpiredBuckets(store, now);
    }

    const identity = options.keyGenerator
      ? options.keyGenerator(req)
      : req.user?.id
        ? `user:${req.user.id}`
        : `ip:${getClientIp(req)}`;
    const bucketKey = `${options.keyPrefix}:${identity}`;

    const existing = store.get(bucketKey);
    const bucket: RateLimitBucket =
      existing && existing.resetAt > now
        ? existing
        : { count: 0, resetAt: now + options.windowMs };

    bucket.count += 1;
    store.set(bucketKey, bucket);

    const remaining = Math.max(0, options.max - bucket.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(options.max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(retryAfterSeconds));

    if (bucket.count > options.max) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(new AppError(options.message, 429, 'RATE_LIMIT_EXCEEDED'));
      return;
    }

    next();
  };
}

/**
 * Global per-IP API guard mounted before auth/DB middleware to stop request floods.
 */
export const globalApiLimiter = createRateLimiter({
  keyPrefix: 'global',
  windowMs: 60 * 1000,
  max: 120,
  keyGenerator: (req) => `ip:${getClientIp(req)}`,
  message: 'Too many requests from your connection. Please pause for a moment and try again.',
});

/**
 * Strict per-IP guard for login, registration, and OAuth flows (protects DB & Google OAuth).
 */
export const authLimiter = createRateLimiter({
  keyPrefix: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => `ip:${getClientIp(req)}`,
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
});

/**
 * Per-user guard placed before routes that invoke Google Gemini LLM or Embeddings.
 */
export const aiLimiter = createRateLimiter({
  keyPrefix: 'ai',
  windowMs: 60 * 1000,
  max: 15,
  message: 'You are making AI requests too quickly. Please wait a few seconds and try again.',
});

/**
 * Strict cooldown for full knowledge-base reindexing (protects bulk Gemini & Atlas calls).
 */
export const reindexLimiter = createRateLimiter({
  keyPrefix: 'reindex',
  windowMs: 15 * 60 * 1000,
  max: 3,
  message: 'Knowledge base sync can only be run a few times every 15 minutes. Please try again shortly.',
});

/**
 * Per-user guard for note/document/account writes and deletions in MongoDB Atlas.
 */
export const writeLimiter = createRateLimiter({
  keyPrefix: 'write',
  windowMs: 5 * 60 * 1000,
  max: 40,
  message: 'Too many changes in a short time. Please wait a moment and try again.',
});

/**
 * Per-IP guard for public site visitor/member counter endpoints.
 */
export const statsLimiter = createRateLimiter({
  keyPrefix: 'stats',
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => `ip:${getClientIp(req)}`,
  message: 'Too many stats requests. Please try again in a moment.',
});
