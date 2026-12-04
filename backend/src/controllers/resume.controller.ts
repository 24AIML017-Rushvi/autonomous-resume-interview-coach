import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import prisma from '../utils/prisma';
import fs from 'fs';
import path from 'path';
import { indexResumeInRAG, deleteResumeFromRAG } from '../services/rag.service';
import { getResumeFilePath, getUploadsDir } from '../utils/storage';
const { PDFParse } = require('pdf-parse');

const RESUME_PUBLIC_SELECT = {
  id: true,
  userId: true,
  title: true,
  originalFileName: true,
  storedFileName: true,
  fileUrl: true,
  fileSize: true,
  mimeType: true,
  resumeText: true,
  status: true,
  parsingStatus: true,
  createdAt: true,
  updatedAt: true
} as const;

export const uploadResume = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ success: false, message: 'Please select a PDF file to upload.' });
      return;
    }

    const file = req.file;
    getUploadsDir();

    // Extract text and retain buffer for persistent DB backup
    let extractedText = '';
    let status = 'Ready';
    let parsingStatus = 'SUCCESS';
    let fileBuffer: Buffer;

    try {
      fileBuffer = fs.readFileSync(file.path);
      const parser = new PDFParse({ data: fileBuffer });
      const parsedData = await parser.getText();
      extractedText = parsedData.text || '';

      const trimmedText = extractedText.trim();
      if (trimmedText.length === 0) {
        status = 'SCANNED_PDF';
        parsingStatus = 'SCANNED_PDF';
        extractedText = '';
      }
    } catch (parseError: any) {
      console.error('[uploadResume] Parser error details:', parseError);
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      res.status(422).json({
        success: false,
        message: 'Parsing failure: Could not extract text from the PDF file structure.'
      });
      return;
    }

    const title = file.originalname;

    const resume = await prisma.resume.create({
      data: {
        userId: req.user.id,
        title,
        originalFileName: file.originalname,
        storedFileName: file.filename,
        fileUrl: `/uploads/resumes/${file.filename}`,
        fileSize: file.size,
        mimeType: file.mimetype,
        fileData: new Uint8Array(fileBuffer),
        resumeText: extractedText,
        status,
        parsingStatus
      },
      select: RESUME_PUBLIC_SELECT
    });

    if (extractedText.trim()) {
      await indexResumeInRAG(resume.id, req.user.id, extractedText, resume.title);
    }

    res.status(201).json({
      success: true,
      message: 'Resume uploaded and parsed successfully.',
      resume
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    next(error);
  }
};

export const updateResumeFile = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const file = req.file;

    if (!file) {
      res.status(400).json({ success: false, message: 'Please select a PDF file to upload.' });
      return;
    }

    const resume = await prisma.resume.findUnique({
      where: { id }
    });

    if (!resume) {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      res.status(404).json({ success: false, message: 'Resume not found.' });
      return;
    }

    if (resume.userId !== req.user.id) {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      res.status(403).json({ success: false, message: 'Access denied: You do not own this resume.' });
      return;
    }

    let extractedText = '';
    let status = 'Ready';
    let parsingStatus = 'SUCCESS';
    let fileBuffer: Buffer;

    try {
      fileBuffer = fs.readFileSync(file.path);
      const parser = new PDFParse({ data: fileBuffer });
      const parsedData = await parser.getText();
      extractedText = parsedData.text || '';

      const trimmedText = extractedText.trim();
      if (trimmedText.length === 0) {
        status = 'SCANNED_PDF';
        parsingStatus = 'SCANNED_PDF';
        extractedText = '';
      }
    } catch (parseError: any) {
      console.error('[updateResumeFile] Parser error details:', parseError);
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      res.status(422).json({
        success: false,
        message: 'Parsing failure: Could not extract text from the PDF file.'
      });
      return;
    }

    const oldFilePath = getResumeFilePath(resume.storedFileName);
    if (fs.existsSync(oldFilePath)) {
      try {
        fs.unlinkSync(oldFilePath);
      } catch (unlinkError) {
        console.warn('[updateResumeFile] Warning: Could not delete old physical file:', unlinkError);
      }
    }

    const updatedResume = await prisma.resume.update({
      where: { id },
      data: {
        originalFileName: file.originalname,
        storedFileName: file.filename,
        fileUrl: `/uploads/resumes/${file.filename}`,
        fileSize: file.size,
        mimeType: file.mimetype,
        fileData: new Uint8Array(fileBuffer),
        resumeText: extractedText,
        status,
        parsingStatus,
        updatedAt: new Date()
      },
      select: RESUME_PUBLIC_SELECT
    });

    if (extractedText.trim()) {
      await indexResumeInRAG(updatedResume.id, req.user.id, extractedText, updatedResume.title);
    } else {
      await deleteResumeFromRAG(updatedResume.id);
    }

    res.status(200).json({
      success: true,
      message: 'Resume replaced successfully.',
      resume: updatedResume
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    next(error);
  }
};

export const getResumes = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized.' });
      return;
    }

    const resumes = await prisma.resume.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      select: RESUME_PUBLIC_SELECT
    });

    res.status(200).json({
      success: true,
      resumes
    });
  } catch (error) {
    next(error);
  }
};

export const getResumeById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized.' });
      return;
    }

    const resume = await prisma.resume.findUnique({
      where: { id: req.params.id },
      select: RESUME_PUBLIC_SELECT
    });

    if (!resume) {
      res.status(404).json({ success: false, message: 'Resume not found.' });
      return;
    }

    if (resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied: You do not own this resume.' });
      return;
    }

    res.status(200).json({
      success: true,
      resume
    });
  } catch (error) {
    next(error);
  }
};

async function streamResumeFile(req: AuthenticatedRequest, res: Response, disposition: 'inline' | 'attachment'): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized.' });
    return;
  }

  const rawParam = req.params.id || req.params.filename || '';
  const searchParam = decodeURIComponent(rawParam).trim();

  const resume = await prisma.resume.findFirst({
    where: {
      userId: req.user.id,
      OR: [
        { id: searchParam },
        { storedFileName: searchParam },
        { storedFileName: path.basename(searchParam) },
        { originalFileName: searchParam },
        { title: searchParam }
      ]
    }
  });

  if (!resume) {
    res.status(404).json({ success: false, message: 'Resume file not found or access denied.' });
    return;
  }

  const isPdf = resume.originalFileName.toLowerCase().endsWith('.pdf') || resume.mimeType === 'application/pdf';
  res.setHeader('Content-Type', isPdf ? 'application/pdf' : (resume.mimeType || 'application/pdf'));
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${encodeURIComponent(resume.originalFileName)}"`
  );

  const filePath = getResumeFilePath(resume.storedFileName);
  if (fs.existsSync(filePath)) {
    res.sendFile(path.resolve(filePath));
    return;
  }

  if (resume.fileData) {
    const buffer = Buffer.from(resume.fileData);
    res.send(buffer);
    return;
  }

  res.status(404).json({ success: false, message: 'Resume PDF file not found in storage.' });
}

export const previewResumeFile = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    await streamResumeFile(req, res, 'inline');
  } catch (error) {
    next(error);
  }
};

export const downloadResumeFile = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    await streamResumeFile(req, res, 'inline');
  } catch (error) {
    next(error);
  }
};

export const renameResume = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized.' });
      return;
    }

    const { title } = req.body;
    if (!title || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ success: false, message: 'Title is required.' });
      return;
    }

    const resume = await prisma.resume.findUnique({
      where: { id: req.params.id }
    });

    if (!resume) {
      res.status(404).json({ success: false, message: 'Resume not found.' });
      return;
    }

    if (resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    let cleanTitle = title.trim();
    if (!cleanTitle.toLowerCase().endsWith('.pdf')) {
      cleanTitle += '.pdf';
    }

    const updatedResume = await prisma.resume.update({
      where: { id: req.params.id },
      data: { title: cleanTitle },
      select: RESUME_PUBLIC_SELECT
    });

    res.status(200).json({
      success: true,
      message: 'Resume renamed successfully.',
      resume: updatedResume
    });
  } catch (error) {
    next(error);
  }
};

export const deleteResume = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized.' });
      return;
    }

    const resume = await prisma.resume.findUnique({
      where: { id: req.params.id }
    });

    if (!resume) {
      res.status(404).json({ success: false, message: 'Resume not found.' });
      return;
    }

    if (resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const filePath = getResumeFilePath(resume.storedFileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await prisma.resume.delete({
      where: { id: req.params.id }
    });

    await deleteResumeFromRAG(req.params.id);

    res.status(200).json({
      success: true,
      message: 'Resume deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};
