import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { aiLimiter, reindexLimiter } from '../middleware/rateLimiter';
import { requireAuth } from '../middleware/requireAuth';
import { KnowledgeDocument } from '../models/Document';
import { Note } from '../models/Note';
import { chunkDocumentPages, chunkNote } from '../services/chunkService';
import {
  ensureVectorSearchIndex,
  indexSourceChunks,
  searchUserChunks,
} from '../services/vectorSearchService';

const router = Router();

router.use(requireAuth);

router.get('/', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      throw new AppError('Query parameter "q" is required', 400, 'VALIDATION_ERROR');
    }

    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 5;
    const limit = Number.isFinite(rawLimit) ? rawLimit : 5;

    const searchResult = await searchUserChunks(req.user!.id, q, { limit });
    res.json({
      query: q,
      mode: searchResult.mode,
      results: searchResult.results,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reindex', reindexLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const [notes, documents, vectorIndex] = await Promise.all([
      Note.find({ userId }),
      KnowledgeDocument.find({ userId }),
      ensureVectorSearchIndex(),
    ]);

    let chunksIndexed = 0;

    for (const note of notes) {
      const { indexedCount } = await indexSourceChunks({
        userId,
        sourceType: 'note',
        sourceId: String(note._id),
        sourceTitle: note.title,
        segments: chunkNote({
          title: note.title,
          content: note.content,
          tags: note.tags,
          createdAt: note.createdAt,
        }),
      });
      chunksIndexed += indexedCount;
    }

    for (const doc of documents) {
      const { indexedCount } = await indexSourceChunks({
        userId,
        sourceType: 'document',
        sourceId: String(doc._id),
        sourceTitle: doc.title,
        segments: chunkDocumentPages(doc.pages),
      });
      chunksIndexed += indexedCount;
    }

    res.json({
      notesIndexed: notes.length,
      documentsIndexed: documents.length,
      chunksIndexed,
      vectorIndex,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
