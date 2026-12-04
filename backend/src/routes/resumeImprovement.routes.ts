import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import {
  improveResume,
  getImprovementHistory,
  getImprovementById,
  deleteImprovement,
  exportImprovementReport
} from '../controllers/resumeImprovement.controller';

const router = Router();

router.post('/analyze', requireAuth as any, improveResume as any);
router.post('/', requireAuth as any, improveResume as any);
router.get('/history', requireAuth as any, getImprovementHistory as any);
router.get('/:id/export', requireAuth as any, exportImprovementReport as any);
router.get('/:id', requireAuth as any, getImprovementById as any);
router.delete('/:id', requireAuth as any, deleteImprovement as any);

export default router;
