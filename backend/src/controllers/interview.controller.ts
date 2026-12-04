import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import prisma from '../utils/prisma';
import {
  buildFinalInterviewReport,
  evaluateInterviewAnswer,
  FinalInterviewSummary,
  generateInterviewQuestions,
  InterviewDifficultyParam,
  InterviewTypeParam
} from '../services/interview.service';
import {
  createPdfResponse,
  drawBulletList,
  drawProgressBarRow,
  drawReportHeader,
  drawScoreBanner,
  drawSectionHeading,
  ensurePdfSpace,
  finalizePdfFooters
} from '../utils/pdfReportGenerator';

const VALID_TYPES: InterviewTypeParam[] = ['TECHNICAL', 'HR', 'PROJECT_BASED'];
const VALID_DIFFICULTIES: InterviewDifficultyParam[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

export const startInterviewSession = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const {
      resumeId,
      jobMatchId,
      targetJobTitle,
      jobDescription,
      interviewType = 'TECHNICAL',
      difficulty = 'INTERMEDIATE',
      totalQuestions = 5
    } = req.body;

    if (!resumeId || typeof resumeId !== 'string') {
      res.status(400).json({ success: false, message: 'A valid resumeId is required.' });
      return;
    }

    const typeNorm = String(interviewType).toUpperCase() as InterviewTypeParam;
    const diffNorm = String(difficulty).toUpperCase() as InterviewDifficultyParam;

    if (!VALID_TYPES.includes(typeNorm)) {
      res.status(400).json({ success: false, message: 'interviewType must be TECHNICAL, HR, or PROJECT_BASED.' });
      return;
    }

    if (!VALID_DIFFICULTIES.includes(diffNorm)) {
      res.status(400).json({ success: false, message: 'difficulty must be BEGINNER, INTERMEDIATE, or ADVANCED.' });
      return;
    }

    const questionCount = Math.min(8, Math.max(3, Number(totalQuestions) || 5));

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

    if (!resume.resumeText || !resume.resumeText.trim()) {
      res.status(400).json({
        success: false,
        message: 'Selected resume has no extractable text. Please upload a text-based PDF first.'
      });
      return;
    }

    let linkedJobMatch = null;
    if (jobMatchId && typeof jobMatchId === 'string') {
      linkedJobMatch = await prisma.jobMatch.findUnique({ where: { id: jobMatchId } });
      if (linkedJobMatch && linkedJobMatch.userId !== req.user.id) {
        linkedJobMatch = null;
      }
    }

    const resolvedRole =
      (typeof targetJobTitle === 'string' && targetJobTitle.trim()) ||
      linkedJobMatch?.jobTitle ||
      'Software Engineer';

    const resolvedJD =
      (typeof jobDescription === 'string' && jobDescription.trim()) ||
      linkedJobMatch?.jobDescription ||
      undefined;

    const { questions, providerUsed } = await generateInterviewQuestions({
      userId: req.user.id,
      resumeId: resume.id,
      resumeText: resume.resumeText,
      targetJobTitle: resolvedRole,
      jobDescription: resolvedJD,
      interviewType: typeNorm,
      difficulty: diffNorm,
      totalQuestions: questionCount
    });

    const session = await prisma.interviewSession.create({
      data: {
        userId: req.user.id,
        resumeId: resume.id,
        jobMatchId: linkedJobMatch?.id || null,
        targetJobTitle: resolvedRole,
        jobDescription: resolvedJD || null,
        interviewType: typeNorm,
        difficulty: diffNorm,
        status: 'IN_PROGRESS',
        totalQuestions: questions.length,
        questions: {
          create: questions.map((q) => ({
            questionOrder: q.questionOrder,
            questionText: q.questionText,
            category: q.category,
            contextSnippet: q.contextSnippet
          }))
        }
      },
      include: {
        resume: {
          select: { id: true, title: true, originalFileName: true }
        },
        questions: {
          orderBy: { questionOrder: 'asc' }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Mock interview session started.',
      providerUsed,
      session
    });
  } catch (error) {
    next(error);
  }
};

export const submitInterviewAnswer = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id: sessionId } = req.params;
    const { questionId, answer } = req.body;

    if (!questionId || typeof questionId !== 'string') {
      res.status(400).json({ success: false, message: 'questionId is required.' });
      return;
    }

    if (!answer || typeof answer !== 'string' || !answer.trim()) {
      res.status(400).json({ success: false, message: 'Please provide an answer before submitting.' });
      return;
    }

    const session = await prisma.interviewSession.findUnique({
      where: { id: sessionId },
      include: {
        resume: true,
        questions: { orderBy: { questionOrder: 'asc' } }
      }
    });

    if (!session) {
      res.status(404).json({ success: false, message: 'Interview session not found.' });
      return;
    }

    if (session.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const question = session.questions.find((q) => q.id === questionId);
    if (!question) {
      res.status(404).json({ success: false, message: 'Question not found in this session.' });
      return;
    }

    const evaluation = await evaluateInterviewAnswer({
      userId: req.user.id,
      resumeId: session.resumeId,
      resumeText: session.resume.resumeText || '',
      jobDescription: session.jobDescription || undefined,
      targetJobTitle: session.targetJobTitle || undefined,
      interviewType: session.interviewType as InterviewTypeParam,
      difficulty: session.difficulty as InterviewDifficultyParam,
      questionText: question.questionText,
      userAnswer: answer.trim()
    });

    const updatedQuestion = await prisma.interviewQuestion.update({
      where: { id: questionId },
      data: {
        userAnswer: answer.trim(),
        score: evaluation.score,
        strengths: evaluation.strengths,
        weaknesses: evaluation.weaknesses,
        improvementSuggestions: evaluation.improvementSuggestions,
        aiFeedback: evaluation.aiFeedback,
        answeredAt: new Date()
      }
    });

    // Reload all questions to check if session is complete
    const allQuestions = await prisma.interviewQuestion.findMany({
      where: { sessionId: session.id },
      orderBy: { questionOrder: 'asc' }
    });

    const allAnswered = allQuestions.every((q) => q.userAnswer !== null && q.score !== null);
    let updatedSession = session;

    if (allAnswered) {
      const summary = buildFinalInterviewReport(allQuestions);
      updatedSession = (await prisma.interviewSession.update({
        where: { id: session.id },
        data: {
          status: 'COMPLETED',
          overallScore: summary.overallScore,
          summaryReport: summary as any,
          completedAt: new Date()
        },
        include: {
          resume: true,
          questions: { orderBy: { questionOrder: 'asc' } }
        }
      })) as any;
    } else {
      updatedSession = (await prisma.interviewSession.findUnique({
        where: { id: session.id },
        include: {
          resume: true,
          questions: { orderBy: { questionOrder: 'asc' } }
        }
      })) as any;
    }

    res.status(200).json({
      success: true,
      message: 'Answer evaluated successfully.',
      evaluation: {
        ...evaluation,
        question: updatedQuestion
      },
      session: updatedSession
    });
  } catch (error) {
    next(error);
  }
};

export const completeInterviewSession = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const session = await prisma.interviewSession.findUnique({
      where: { id },
      include: {
        resume: { select: { id: true, title: true, originalFileName: true } },
        questions: { orderBy: { questionOrder: 'asc' } }
      }
    });

    if (!session) {
      res.status(404).json({ success: false, message: 'Interview session not found.' });
      return;
    }

    if (session.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const summary = buildFinalInterviewReport(session.questions);
    const updated = await prisma.interviewSession.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        overallScore: summary.overallScore,
        summaryReport: summary as any,
        completedAt: session.completedAt || new Date()
      },
      include: {
        resume: { select: { id: true, title: true, originalFileName: true } },
        questions: { orderBy: { questionOrder: 'asc' } }
      }
    });

    res.status(200).json({
      success: true,
      message: 'Interview session finalized.',
      session: updated
    });
  } catch (error) {
    next(error);
  }
};

export const getInterviewHistory = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const sessions = await prisma.interviewSession.findMany({
      where: { userId: req.user.id },
      include: {
        resume: {
          select: { id: true, title: true, originalFileName: true }
        },
        questions: {
          select: { id: true, score: true, userAnswer: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.status(200).json({
      success: true,
      sessions
    });
  } catch (error) {
    next(error);
  }
};

export const getInterviewSessionById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const session = await prisma.interviewSession.findUnique({
      where: { id },
      include: {
        resume: {
          select: { id: true, title: true, originalFileName: true }
        },
        questions: {
          orderBy: { questionOrder: 'asc' }
        }
      }
    });

    if (!session) {
      res.status(404).json({ success: false, message: 'Interview session not found.' });
      return;
    }

    if (session.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    res.status(200).json({
      success: true,
      session
    });
  } catch (error) {
    next(error);
  }
};

export const deleteInterviewSession = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const session = await prisma.interviewSession.findUnique({ where: { id } });

    if (!session) {
      res.status(404).json({ success: false, message: 'Interview session not found.' });
      return;
    }

    if (session.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    await prisma.interviewSession.delete({ where: { id } });

    res.status(200).json({
      success: true,
      message: 'Interview session deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};

export const exportInterviewReport = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const session = await prisma.interviewSession.findUnique({
      where: { id },
      include: {
        resume: { select: { id: true, title: true } },
        questions: { orderBy: { questionOrder: 'asc' } }
      }
    });

    if (!session) {
      res.status(404).json({ success: false, message: 'Interview session not found.' });
      return;
    }

    if (session.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const summary =
      (session.summaryReport as FinalInterviewSummary | null) ||
      buildFinalInterviewReport(session.questions);

    const safeRole = (session.targetJobTitle || 'Mock_Interview').replace(/[^a-z0-9_-]/gi, '_');
    const doc = createPdfResponse(res, `Interview_Report_${safeRole}.pdf`);

    drawReportHeader(
      doc,
      'AI Mock Interview Performance Report',
      `${session.interviewType} Interview  •  ${session.difficulty} Difficulty`,
      [
        `Target Role: ${session.targetJobTitle || 'Software Role'}`,
        `Resume Document: ${session.resume.title}`,
        `Session Date: ${new Date(session.createdAt).toLocaleString()}  |  Questions Answered: ${summary.answeredCount}/${summary.totalQuestions}`
      ]
    );

    const score = summary.overallScore;
    const color = score >= 80 ? '#10B981' : score >= 65 ? '#3B82F6' : score >= 50 ? '#F59E0B' : '#EF4444';
    drawScoreBanner(doc, 'Overall Interview Performance', score, summary.readinessLevel, color);

    if (summary.categoryScores?.length) {
      drawSectionHeading(doc, 'Topic & Category Performance');
      summary.categoryScores.forEach((cat) => {
        const cColor = cat.score >= 80 ? '#10B981' : cat.score >= 60 ? '#3B82F6' : '#F59E0B';
        drawProgressBarRow(doc, cat.category, `${cat.score}/100`, cat.score, cColor);
      });
    }

    drawSectionHeading(doc, 'Key Strengths & Growth Areas');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#10B981').text('Top Strengths:', 48);
    drawBulletList(doc, summary.topStrengths, 'No strengths recorded yet.');
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#EF4444').text('Areas to Improve:', 48);
    drawBulletList(doc, summary.keyWeaknesses, 'No weaknesses recorded.');
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#2563EB').text('Actionable Recommendations:', 48);
    drawBulletList(doc, summary.recommendations, 'Continue practicing structured technical walkthroughs.');

    drawSectionHeading(doc, 'Question-by-Question Evaluation');
    session.questions.forEach((q) => {
      ensurePdfSpace(doc, 110);
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#0F172A')
        .text(`Q${q.questionOrder} [${q.category || 'General'}] — Score: ${q.score ?? 'N/A'}/100`, 48, doc.y, {
          width: doc.page.width - 96
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#1E293B')
        .text(q.questionText, 48, doc.y + 2, { width: doc.page.width - 96 });
      doc.moveDown(0.25);

      doc.font('Helvetica-Bold').fontSize(9).fillColor('#64748B').text('Your Answer:', 54);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#334155')
        .text(q.userAnswer || 'Not answered.', 54, doc.y, { width: doc.page.width - 102 });
      doc.moveDown(0.25);

      if (q.aiFeedback) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#2563EB').text('AI Feedback:', 54);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#1E293B')
          .text(q.aiFeedback, 54, doc.y, { width: doc.page.width - 102 });
      }
      doc.moveDown(0.5);
    });

    finalizePdfFooters(doc);
  } catch (error) {
    next(error);
  }
};
