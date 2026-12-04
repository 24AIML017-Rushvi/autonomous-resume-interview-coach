import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.routes';
import resumeRoutes from './routes/resume.routes';
import analysisRoutes from './routes/analysis.routes';
import jobMatchRoutes from './routes/jobMatch.routes';
import resumeImprovementRoutes from './routes/resumeImprovement.routes';
import interviewRoutes from './routes/interview.routes';
import dashboardRoutes from './routes/dashboard.routes';
import { improveResume } from './controllers/resumeImprovement.controller';
import { downloadResumeFile } from './controllers/resume.controller';
import { requireAuth } from './middlewares/auth.middleware';
import { errorHandler } from './middlewares/error.middleware';
import prisma from './utils/prisma';
import { checkRAGHealth } from './services/rag.service';

const app = express();

// Trust Render/Vercel/Cloud reverse proxy headers for Secure cookies
app.set('trust proxy', 1);

// Security Headers configured to allow cross-origin PDF preview embedding
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: false,
    frameguard: false
  })
);

// Cross Origin Resource Sharing with Credentials (supports comma-separated FRONTEND_URL / CORS_ORIGINS)
const rawOrigins = [
  process.env.FRONTEND_URL || '',
  process.env.CORS_ORIGINS || ''
]
  .join(',')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = new Set<string>([
  ...rawOrigins,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174'
]);

app.use(
  cors({
    origin: (origin, callback) => {
      const normalized = origin ? origin.replace(/\/+$/, '') : origin;
      if (!normalized || allowedOrigins.has(normalized)) {
        callback(null, true);
        return;
      }
      if (
        process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)
      ) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin not allowed: ${normalized}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

// Body parsing
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Cookie parsing for HttpOnly tokens
app.use(cookieParser());

// Protected resume file streaming routes (never expose /uploads unauthenticated)
app.get(
  ['/uploads/:id', '/uploads/resumes/:id', '/api/uploads/:id', '/api/uploads/resumes/:id'],
  requireAuth as any,
  downloadResumeFile as any
);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/resumes', resumeRoutes);
app.post(['/api/resume/improve', '/api/resumes/improve', '/api/api/resume/improve', '/resume/improve'], requireAuth as any, improveResume as any);
app.use('/api/analysis', analysisRoutes);
app.use('/api/job-match', jobMatchRoutes);
app.use(['/api/resume-improvement', '/api/api/resume-improvement', '/resume-improvement'], resumeImprovementRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Health Check Endpoints (for Render / Uptime Monitors)
app.get(['/health', '/api/health'], async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const rag = await checkRAGHealth();
    res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
      ragService: rag.ok ? 'connected' : 'fallback-mode',
      ragModel: rag.model || null,
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('[HealthCheck] Database check failed:', err?.message || err);
    res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected'
    });
  }
});

// Base route for sanity check
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Autonomous Resume & Interview Coach Auth API is active.'
  });
});

// Global Error Handler
app.use(errorHandler as any);

export default app;
