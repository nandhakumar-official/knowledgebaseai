import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { aiLimiter } from '../middleware/rateLimiter';
import { requireAuth } from '../middleware/requireAuth';
import { translateNoteById, translateText } from '../services/translationService';
import { parseBody } from '../utils/validation';

const router = Router();

const targetLangSchema = z.enum(['tamil', 'english', 'tanglish']);
const sourceLangSchema = z.enum(['auto', 'tamil', 'english', 'tanglish']);

const translateSchema = z
  .object({
    noteId: z.string().trim().min(1).optional(),
    text: z.string().trim().min(1).max(20_000).optional(),
    sourceLanguage: sourceLangSchema.optional().default('auto'),
    targetLanguage: targetLangSchema,
  })
  .refine((data) => Boolean(data.noteId || data.text), {
    message: 'Either noteId or text must be provided',
  });

router.use(requireAuth);

router.post('/', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(translateSchema, req.body);

    if (input.noteId) {
      const result = await translateNoteById(req.user!.id, input.noteId, {
        sourceLanguage: input.sourceLanguage,
        targetLanguage: input.targetLanguage,
      });
      res.json(result);
      return;
    }

    const result = await translateText({
      text: input.text!,
      sourceLanguage: input.sourceLanguage,
      targetLanguage: input.targetLanguage,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
