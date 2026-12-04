import { Request, Response, NextFunction } from 'express';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction): void => {
  const statusCode = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
  const isProd = process.env.NODE_ENV === 'production';

  console.error(`[Error] ${req.method} ${req.originalUrl} (${statusCode}):`, err?.message || err);

  if (err?.message?.startsWith('CORS origin not allowed')) {
    res.status(403).json({
      success: false,
      message: 'Origin not allowed by CORS policy'
    });
    return;
  }

  res.status(statusCode).json({
    success: false,
    message: isProd && statusCode >= 500 ? 'Internal server error' : (err?.message || 'Internal server error')
  });
};
