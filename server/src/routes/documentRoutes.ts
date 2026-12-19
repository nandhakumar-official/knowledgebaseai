import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { AppError } from '../middleware/errorHandler';
import { aiLimiter, writeLimiter } from '../middleware/rateLimiter';
import { requireAuth } from '../middleware/requireAuth';
import {
  deleteDocument,
  getDocumentById,
  getUserDocumentStorageStats,
  listDocuments,
  uploadDocumentFile,
} from '../services/documentService';
import { extractDocumentInsights } from '../services/ragService';

const MAX_FILE_BYTES = 15 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES },
});

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const [documents, storage] = await Promise.all([
      listDocuments(req.user!.id, q),
      getUserDocumentStorageStats(req.user!.id),
    ]);
    res.json({ documents, storage });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const document = await getDocumentById(req.user!.id, String(req.params.id));
    res.json({ document });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/insights', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const insights = await extractDocumentInsights(req.user!.id, String(req.params.id));
    res.json({ insights });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/upload',
  aiLimiter,
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        throw new AppError('Please attach a file under the "file" field', 400, 'FILE_REQUIRED');
      }

      const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
      const document = await uploadDocumentFile(req.user!.id, req.file, title);
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  },
);

router.delete('/:id', writeLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deleteDocument(req.user!.id, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
