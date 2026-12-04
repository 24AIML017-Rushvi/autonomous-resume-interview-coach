import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import prisma from '../utils/prisma';
import {
  generateResumeImprovements,
  AIImprovementContext,
  StructuredImprovementResult
} from '../services/aiImprovement.service';
import {
  createPdfResponse,
  drawBulletList,
  drawReportHeader,
  drawSectionHeading,
  ensurePdfSpace,
  finalizePdfFooters
} from '../utils/pdfReportGenerator';

/**
 * Generates AI-powered resume improvements for the selected resume.
 * Combines resume text, RAG retrieved chunks, latest ATS analysis, and optional Job Match data.
 */
export const improveResume = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { resumeId, jobMatchId, jobTitle, jobDescription, regenerateHint } = req.body;

    if (!resumeId || typeof resumeId !== 'string') {
      res.status(400).json({ success: false, message: 'A valid resumeId is required.' });
      return;
    }

    const resume = await prisma.resume.findUnique({
      where: { id: resumeId }
    });

    if (!resume) {
      res.status(404).json({ success: false, message: 'Resume not found.' });
      return;
    }

    if (resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied: You do not own this resume.' });
      return;
    }

    const resumeText = resume.resumeText || '';
    if (!resumeText.trim()) {
      res.status(400).json({
        success: false,
        message: 'The selected resume has no extractable text layer. Please upload a standard text-based PDF.'
      });
      return;
    }

    const latestAts = await prisma.resumeAnalysis.findFirst({
      where: { resumeId: resume.id },
      orderBy: { createdAt: 'desc' }
    });

    let jobMatch = null;
    if (jobMatchId && typeof jobMatchId === 'string') {
      jobMatch = await prisma.jobMatch.findUnique({
        where: { id: jobMatchId }
      });
    } else if (!jobDescription) {
      jobMatch = await prisma.jobMatch.findFirst({
        where: { resumeId: resume.id, userId: req.user.id },
        orderBy: { createdAt: 'desc' }
      });
    }

    const context: AIImprovementContext = {
      userId: req.user.id,
      resumeId: resume.id,
      resumeTitle: resume.title,
      resumeText,
      atsScore: latestAts?.atsScore,
      extractedSkills: (latestAts?.skills as string[]) || [],
      matchedKeywords: (latestAts?.matchedKeywords as string[]) || [],
      missingKeywords: (latestAts?.missingKeywords as string[]) || [],
      atsSuggestions: (latestAts?.suggestions as string[]) || [],
      jobTitle: (jobTitle as string) || jobMatch?.jobTitle || undefined,
      jobDescription: (jobDescription as string) || jobMatch?.jobDescription || undefined,
      jobMatchPercentage: jobMatch?.matchPercentage || undefined,
      jobMatchedSkills: (jobMatch?.matchedSkills as string[]) || undefined,
      jobMissingSkills: (jobMatch?.missingSkills as string[]) || undefined,
      jobMissingKeywords: (jobMatch?.missingKeywords as string[]) || undefined,
      regenerateHint: typeof regenerateHint === 'string' ? regenerateHint : undefined
    };

    const improvementData = await generateResumeImprovements(context);

    const improvementRecord = await prisma.resumeImprovement.create({
      data: {
        userId: req.user.id,
        resumeId: resume.id,
        jobMatchId: jobMatch?.id || null,
        targetJobTitle: context.jobTitle || 'General Software Role',
        improvementData: improvementData as any
      },
      include: {
        resume: {
          select: {
            id: true,
            title: true,
            originalFileName: true
          }
        },
        jobMatch: {
          select: {
            id: true,
            jobTitle: true,
            matchPercentage: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'AI Resume Improvement generated successfully.',
      improvement: improvementRecord
    });
  } catch (error) {
    next(error);
  }
};

export const getImprovementHistory = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const improvements = await prisma.resumeImprovement.findMany({
      where: {
        userId: req.user.id
      },
      include: {
        resume: {
          select: {
            id: true,
            title: true,
            originalFileName: true
          }
        },
        jobMatch: {
          select: {
            id: true,
            jobTitle: true,
            matchPercentage: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    res.status(200).json({
      success: true,
      improvements
    });
  } catch (error) {
    next(error);
  }
};

export const getImprovementById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    const improvement = await prisma.resumeImprovement.findUnique({
      where: { id },
      include: {
        resume: {
          select: {
            id: true,
            title: true,
            originalFileName: true
          }
        },
        jobMatch: {
          select: {
            id: true,
            jobTitle: true,
            matchPercentage: true
          }
        }
      }
    });

    if (!improvement) {
      res.status(404).json({ success: false, message: 'Improvement record not found.' });
      return;
    }

    if (improvement.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    res.status(200).json({
      success: true,
      improvement
    });
  } catch (error) {
    next(error);
  }
};

export const deleteImprovement = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    const improvement = await prisma.resumeImprovement.findUnique({
      where: { id }
    });

    if (!improvement) {
      res.status(404).json({ success: false, message: 'Improvement record not found.' });
      return;
    }

    if (improvement.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    await prisma.resumeImprovement.delete({
      where: { id }
    });

    res.status(200).json({
      success: true,
      message: 'Improvement record deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};

export const exportImprovementReport = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const record = await prisma.resumeImprovement.findUnique({
      where: { id },
      include: {
        resume: {
          select: { id: true, title: true, originalFileName: true }
        }
      }
    });

    if (!record) {
      res.status(404).json({ success: false, message: 'Improvement report not found.' });
      return;
    }

    if (record.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const data = record.improvementData as unknown as StructuredImprovementResult;
    const safeTitle = record.resume.title.replace(/\.pdf$/i, '').replace(/[^a-z0-9_-]/gi, '_');
    const doc = createPdfResponse(res, `Resume_Improvements_${safeTitle}.pdf`);

    drawReportHeader(
      doc,
      'AI Resume Improvement Suggestions',
      'Factual, ATS-Aligned Rewrites Grounded in Your Resume Content',
      [
        `Resume Document: ${record.resume.title}`,
        `Target Role: ${record.targetJobTitle || 'General Software Role'}`,
        `Generated: ${new Date(record.createdAt).toLocaleString()}  |  Engine: ${data.providerUsed || 'AI'}`
      ]
    );

    if (data.summary) {
      drawSectionHeading(doc, 'Professional Summary (Original vs. Improved)');
      ensurePdfSpace(doc, 70);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#64748B').text('Original:', 48);
      doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text(data.summary.current || 'None detected', 48, doc.y, { width: doc.page.width - 96 });
      doc.moveDown(0.4);
      ensurePdfSpace(doc, 70);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#2563EB').text('Improved:', 48);
      doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A').text(data.summary.improved || '', 48, doc.y, { width: doc.page.width - 96 });
      doc.moveDown(0.4);
    }

    const renderBulletPairs = (title: string, pairs: { current: string; improved: string }[]) => {
      if (!pairs || pairs.length === 0) return;
      drawSectionHeading(doc, title);
      pairs.forEach((p, idx) => {
        ensurePdfSpace(doc, 75);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#64748B').text(`#${idx + 1} Original:`, 48);
        doc.font('Helvetica').fontSize(9).fillColor('#475569').text(p.current, 54, doc.y, { width: doc.page.width - 102 });
        doc.moveDown(0.2);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#059669').text(`#${idx + 1} Improved:`, 48);
        doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A').text(p.improved, 54, doc.y, { width: doc.page.width - 102 });
        doc.moveDown(0.45);
      });
    };

    renderBulletPairs('Work Experience Improvements', data.experience || []);
    renderBulletPairs('Project Descriptions Improvements', data.projects || []);

    if (data.skills) {
      drawSectionHeading(doc, 'Technical Skills Presentation');
      if (data.skills.recommendedCategories && data.skills.recommendedCategories.length > 0) {
        data.skills.recommendedCategories.forEach((cat) => {
          ensurePdfSpace(doc, 28);
          doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text(`${cat.category}: `, 48, doc.y, { continued: true });
          doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text(cat.skills.join(', '));
          doc.moveDown(0.2);
        });
      } else {
        doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text((data.skills.current || []).join(', ') || 'None detected', 48);
      }
      doc.moveDown(0.4);
      if (data.skills.suggestions?.length) {
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F766E').text('Skills Recommendations:', 48);
        drawBulletList(doc, data.skills.suggestions);
      }
    }

    renderBulletPairs('Achievements Improvements', data.achievements || []);

    if (data.overallSuggestions?.length) {
      drawSectionHeading(doc, 'Overall Strategic Suggestions');
      drawBulletList(doc, data.overallSuggestions);
    }

    finalizePdfFooters(doc);
  } catch (error) {
    next(error);
  }
};
