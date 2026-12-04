import { Router } from 'express';
import { 
  analyzeJobMatch, 
  getJobMatchHistory, 
  getJobMatchById, 
  deleteJobMatch,
  exportJobMatchReport
} from '../controllers/jobMatch.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

// Apply authentication to all job-match routes
router.use(requireAuth as any);

router.post('/', analyzeJobMatch as any);
router.get('/history', getJobMatchHistory as any);
router.get('/:id/export', exportJobMatchReport as any);
router.get('/:id', getJobMatchById as any);
router.delete('/:id', deleteJobMatch as any);

export default router;
