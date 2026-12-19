import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { env } from '../config/env';
import { statsLimiter } from '../middleware/rateLimiter';
import { getPublicSiteStats, recordSiteVisit } from '../services/statsService';

export const VISITOR_COOKIE_NAME = 'kb_vid';
const VISITOR_COOKIE_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

const router = Router();

router.get('/', statsLimiter, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await getPublicSiteStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

router.post('/visit', statsLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existingVisitorId = req.cookies?.[VISITOR_COOKIE_NAME];
    const isReturningVisitor =
      typeof existingVisitorId === 'string' && existingVisitorId.trim().length > 0;

    if (!isReturningVisitor) {
      const visitorId = crypto.randomUUID();
      res.cookie(VISITOR_COOKIE_NAME, visitorId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: VISITOR_COOKIE_MAX_AGE_MS,
        path: '/',
      });
    }

    const stats = await recordSiteVisit(isReturningVisitor);
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

export default router;
