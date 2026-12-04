import jwt from 'jsonwebtoken';

function resolveJwtSecret(envKey: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET', devFallback: string): string {
  const value = process.env[envKey]?.trim();
  if (value && value.length >= 16) {
    return value;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`[Security] ${envKey} must be set and at least 16 characters in production.`);
  }
  return value || devFallback;
}

const ACCESS_SECRET = resolveJwtSecret('JWT_ACCESS_SECRET', 'dev-only-access-secret-key-change-me');
const REFRESH_SECRET = resolveJwtSecret('JWT_REFRESH_SECRET', 'dev-only-refresh-secret-key-change-me');

export interface AccessTokenPayload {
  userId: string;
  role: string;
}

export interface RefreshTokenPayload {
  userId: string;
}

export function generateAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: '15m' });
}

export function generateRefreshToken(payload: RefreshTokenPayload, rememberMe = false): string {
  const expiresIn = rememberMe ? '30d' : '7d';
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, ACCESS_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, REFRESH_SECRET) as RefreshTokenPayload;
}
