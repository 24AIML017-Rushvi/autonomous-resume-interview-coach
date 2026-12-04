import fs from 'fs';
import path from 'path';

/**
 * Resolves the persistent directory for resume uploads.
 * Uses UPLOAD_DIR when provided (e.g. Render Persistent Disk at /var/data/uploads/resumes)
 * and falls back to <cwd>/uploads/resumes in local development.
 */
export function getUploadsDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim();
  const dir = configured
    ? path.resolve(configured)
    : path.join(process.cwd(), 'uploads', 'resumes');

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getResumeFilePath(storedFileName: string): string {
  return path.join(getUploadsDir(), path.basename(storedFileName));
}
