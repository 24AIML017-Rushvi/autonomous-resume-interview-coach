import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import {
  startInterviewSession,
  submitInterviewAnswer,
  completeInterviewSession,
  getInterviewHistory,
  getInterviewSessionById,
  deleteInterviewSession,
  exportInterviewReport
} from '../controllers/interview.controller';

const router = Router();

router.use(requireAuth as any);

router.post('/start', startInterviewSession as any);
router.get('/history', getInterviewHistory as any);
router.get('/:id/export', exportInterviewReport as any);
router.post('/:id/answer', submitInterviewAnswer as any);
router.post('/:id/complete', completeInterviewSession as any);
router.get('/:id', getInterviewSessionById as any);
router.delete('/:id', deleteInterviewSession as any);

export default router;
