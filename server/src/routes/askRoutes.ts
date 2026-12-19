import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { aiLimiter } from '../middleware/rateLimiter';
import { requireAuth } from '../middleware/requireAuth';
import { askKnowledgeBase } from '../services/ragService';
import { parseBody } from '../utils/validation';

const router = Router();

const askSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(2000),
});

router.use(requireAuth);

router.post('/', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { question } = parseBody(askSchema, req.body);
    const result = await askKnowledgeBase(req.user!.id, question);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
