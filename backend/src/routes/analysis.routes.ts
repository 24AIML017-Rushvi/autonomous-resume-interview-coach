import { Router } from 'express';
import { 
  getAnalysisHistory, 
  deleteAnalysis,
  getAnalysisReportById,
  exportAnalysisReport
} from '../controllers/analysis.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth as any);

router.get('/history', getAnalysisHistory as any);
router.get('/report/:id', getAnalysisReportById as any);
router.get('/:id/export', exportAnalysisReport as any);
router.delete('/:id', deleteAnalysis as any);

export default router;
