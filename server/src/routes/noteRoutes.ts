import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { writeLimiter } from '../middleware/rateLimiter';
import { requireAuth } from '../middleware/requireAuth';
import {
  createNote,
  deleteNote,
  getNoteById,
  listNotes,
  updateNote,
} from '../services/noteService';
import { parseBody } from '../utils/validation';

const router = Router();

const createNoteSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  content: z.string().trim().min(1, 'Content is required').max(100_000),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
});

const updateNoteSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
    content: z.string().trim().min(1, 'Content cannot be empty').max(100_000).optional(),
    tags: z.array(z.string().trim().max(40)).max(20).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const notes = await listNotes(req.user!.id, q);
    res.json({ notes });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const note = await getNoteById(req.user!.id, String(req.params.id));
    res.json({ note });
  } catch (err) {
    next(err);
  }
});

router.post('/', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(createNoteSchema, req.body);
    const note = await createNote(req.user!.id, input);
    res.status(201).json({ note });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(updateNoteSchema, req.body);
    const note = await updateNote(req.user!.id, String(req.params.id), input);
    res.json({ note });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deleteNote(req.user!.id, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
