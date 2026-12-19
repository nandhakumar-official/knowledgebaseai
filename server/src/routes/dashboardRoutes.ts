import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import { getDocumentsDashboardStats } from '../services/documentService';
import { getNotesDashboardStats } from '../services/noteService';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const [notesStats, documentsStats] = await Promise.all([
      getNotesDashboardStats(userId),
      getDocumentsDashboardStats(userId),
    ]);

    const recentActivity = [
      ...notesStats.recent.map((note) => ({
        id: note.id,
        type: 'note' as const,
        title: note.title,
        updatedAt: note.updatedAt,
      })),
      ...documentsStats.recent.map((doc) => ({
        id: doc.id,
        type: 'document' as const,
        title: doc.title,
        updatedAt: doc.updatedAt,
      })),
    ]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 6);

    res.json({
      counts: {
        notes: notesStats.count,
        documents: documentsStats.count,
      },
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
