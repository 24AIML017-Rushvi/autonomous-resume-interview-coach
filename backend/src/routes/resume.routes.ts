import { Router } from 'express';
import { 
  uploadResume, 
  getResumes, 
  getResumeById, 
  downloadResumeFile, 
  previewResumeFile,
  renameResume, 
  deleteResume,
  updateResumeFile
} from '../controllers/resume.controller';
import { 
  analyzeResume, 
  getAnalysisByResumeId 
} from '../controllers/analysis.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { uploadMiddleware } from '../middlewares/upload.middleware';

const router = Router();

// Apply auth middleware to all resume routes
router.use(requireAuth as any);

router.post('/upload', uploadMiddleware as any, uploadResume as any);
router.get('/', getResumes as any);
router.get('/:id', getResumeById as any);
router.get('/:id/preview', previewResumeFile as any);
router.get('/:id/file', downloadResumeFile as any);
router.put('/:id', renameResume as any);
router.put('/:id/file', uploadMiddleware as any, updateResumeFile as any);
router.delete('/:id', deleteResume as any);
router.post('/:id/analyze', analyzeResume as any);
router.get('/:id/analysis', getAnalysisByResumeId as any);

export default router;
