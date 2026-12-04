import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { getDashboardSummary } from '../controllers/dashboard.controller';

const router = Router();

router.use(requireAuth as any);
router.get('/summary', getDashboardSummary as any);

export default router;
