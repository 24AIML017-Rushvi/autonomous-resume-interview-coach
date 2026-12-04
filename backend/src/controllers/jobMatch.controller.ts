import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import prisma from '../utils/prisma';
import {
  extractSkills,
  matchResumeWithJobDescription,
  PartiallyMatchedSkill,
  SkillGapData
} from '../utils/skillExtractor';
import { computeSemanticJobMatch } from '../services/rag.service';
import { generateStructuredJSON } from '../services/llm.service';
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

export const analyzeJobMatch = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { resumeId, jobDescription, jobTitle } = req.body;

    if (!resumeId || typeof resumeId !== 'string') {
      res.status(400).json({ success: false, message: 'A valid resumeId is required.' });
      return;
    }

    if (!jobDescription || typeof jobDescription !== 'string' || !jobDescription.trim()) {
      res.status(400).json({ success: false, message: 'Please provide a job description to analyze.' });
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
        message: 'The selected resume has no extractable text layer. Please upload a text-based PDF.'
      });
      return;
    }

    const jdSkills = extractSkills(jobDescription);
    const resumeSkills = extractSkills(resumeText);

    // Run semantic matching via Sentence Transformers + ChromaDB RAG
    const semanticOutput = await computeSemanticJobMatch({
      resumeId: resume.id,
      userId: req.user.id,
      resumeText,
      jobDescription: jobDescription.trim(),
      jdSkills,
      resumeSkills
    });

    // Combine keyword & semantic matching
    const matchResult = matchResumeWithJobDescription(resumeText, jobDescription, semanticOutput);

    // Optional LLM-enriched job-specific recommendations grounded strictly in retrieved context
    let finalSuggestions = matchResult.suggestions;
    const llmPrompt = `
You are an expert ATS and Technical Recruiter.
Based ONLY on the candidate's verified resume excerpts and the job description below, provide 4 concise, actionable, job-specific recommendations.
STRICT RULE: Never invent skills, tools, or projects the candidate does not have. If a required skill is missing, advise how to bridge the gap or highlight transferable experience.

Target Job Title: ${jobTitle || 'Target Role'}
Match Score: ${matchResult.matchPercentage}% (Semantic: ${matchResult.semanticScore}%, Keyword: ${matchResult.skillGapData.keywordScore}%)
Matched Skills: ${JSON.stringify(matchResult.matchedSkills)}
Partially Matched Skills: ${JSON.stringify(matchResult.partiallyMatchedSkills)}
Missing Skills: ${JSON.stringify(matchResult.missingSkills)}
Top Aligned Resume Excerpts: ${JSON.stringify(matchResult.skillGapData.alignedChunks)}

Return strictly valid JSON: { "suggestions": ["..."] }
`;
    const llmEnriched = await generateStructuredJSON<{ suggestions?: string[] }>({
      prompt: llmPrompt,
      temperature: 0.2,
      timeoutMs: 12000
    });
    if (llmEnriched?.data?.suggestions && Array.isArray(llmEnriched.data.suggestions) && llmEnriched.data.suggestions.length > 0) {
      finalSuggestions = llmEnriched.data.suggestions.slice(0, 6);
    }

    const jobMatch = await prisma.jobMatch.create({
      data: {
        userId: req.user.id,
        resumeId,
        jobTitle: jobTitle && typeof jobTitle === 'string' && jobTitle.trim() ? jobTitle.trim() : 'Target Position',
        jobDescription: jobDescription.trim(),
        matchPercentage: matchResult.matchPercentage,
        semanticScore: matchResult.semanticScore,
        matchedSkills: matchResult.matchedSkills,
        partiallyMatchedSkills: matchResult.partiallyMatchedSkills as any,
        missingSkills: matchResult.missingSkills,
        matchedKeywords: matchResult.matchedKeywords,
        missingKeywords: matchResult.missingKeywords,
        skillGapData: matchResult.skillGapData as any,
        suggestions: finalSuggestions
      },
      include: {
        resume: {
          select: {
            id: true,
            title: true,
            originalFileName: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Job match analysis completed successfully.',
      match: jobMatch
    });
  } catch (error) {
    next(error);
  }
};

export const getJobMatchHistory = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const matches = await prisma.jobMatch.findMany({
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
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    res.status(200).json({
      success: true,
      matches
    });
  } catch (error) {
    next(error);
  }
};

export const getJobMatchById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    const match = await prisma.jobMatch.findUnique({
      where: { id },
      include: {
        resume: {
          select: {
            id: true,
            title: true,
            originalFileName: true,
            resumeText: true
          }
        }
      }
    });

    if (!match) {
      res.status(404).json({ success: false, message: 'Job match analysis not found.' });
      return;
    }

    if (match.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied: You do not own this analysis.' });
      return;
    }

    res.status(200).json({
      success: true,
      match
    });
  } catch (error) {
    next(error);
  }
};

export const deleteJobMatch = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    const match = await prisma.jobMatch.findUnique({
      where: { id }
    });

    if (!match) {
      res.status(404).json({ success: false, message: 'Job match analysis not found.' });
      return;
    }

    if (match.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied: You do not own this analysis.' });
      return;
    }

    await prisma.jobMatch.delete({
      where: { id }
    });

    res.status(200).json({
      success: true,
      message: 'Job match analysis removed successfully.'
    });
  } catch (error) {
    next(error);
  }
};

export const exportJobMatchReport = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;
    const match = await prisma.jobMatch.findUnique({
      where: { id },
      include: {
        resume: {
          select: { id: true, title: true, originalFileName: true }
        }
      }
    });

    if (!match) {
      res.status(404).json({ success: false, message: 'Job match report not found.' });
      return;
    }

    if (match.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const safeTitle = (match.jobTitle || 'Job_Match').replace(/[^a-z0-9_-]/gi, '_');
    const doc = createPdfResponse(res, `Job_Match_Report_${safeTitle}.pdf`);

    drawReportHeader(
      doc,
      'Job Description Match & Skill-Gap Report',
      'Semantic & Keyword Resume-to-Role Compatibility Analysis',
      [
        `Target Role: ${match.jobTitle || 'Target Position'}`,
        `Resume Document: ${match.resume.title}`,
        `Analysis Date: ${new Date(match.createdAt).toLocaleString()}`
      ]
    );

    const score = match.matchPercentage;
    const grade = score >= 80 ? 'Excellent Match' : score >= 65 ? 'Good Match' : score >= 50 ? 'Moderate Match' : 'Low Match';
    const color = score >= 80 ? '#10B981' : score >= 65 ? '#3B82F6' : score >= 50 ? '#F59E0B' : '#EF4444';
    drawScoreBanner(doc, 'Overall Job Alignment Score', score, grade, color);

    const partialSkills = (match.partiallyMatchedSkills as unknown as PartiallyMatchedSkill[] | null) || [];
    const matchedSkills = (match.matchedSkills as string[]) || [];
    const missingSkills = (match.missingSkills as string[]) || [];

    const gapData = (match.skillGapData as unknown as SkillGapData | null) || {
      keywordScore: score,
      semanticScore: match.semanticScore ?? score,
      matchedCount: matchedSkills.length,
      partialCount: partialSkills.length,
      missingCount: missingSkills.length,
      alignedChunks: []
    };

    drawSectionHeading(doc, 'Match Breakdown Metrics');
    drawProgressBarRow(doc, 'Keyword & Skill Coverage', `${gapData.keywordScore}%`, gapData.keywordScore, '#3B82F6');
    drawProgressBarRow(
      doc,
      'Semantic Similarity (RAG)',
      `${match.semanticScore ?? gapData.semanticScore}%`,
      match.semanticScore ?? gapData.semanticScore,
      '#8B5CF6'
    );

    drawSectionHeading(doc, 'Skill-Gap Analysis');
    ensurePdfSpace(doc, 45);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#10B981').text(`Matched Skills (${matchedSkills.length}):`, 48);
    doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text(matchedSkills.length > 0 ? matchedSkills.join(', ') : 'None', 48, doc.y, { width: doc.page.width - 96 });
    doc.moveDown(0.5);

    ensurePdfSpace(doc, 45);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#F59E0B').text(`Partially Matched / Transferable Skills (${partialSkills.length}):`, 48);
    if (partialSkills.length === 0) {
      doc.font('Helvetica-Oblique').fontSize(9.5).fillColor('#64748B').text('None detected.', 48);
    } else {
      partialSkills.forEach((p) => {
        ensurePdfSpace(doc, 24);
        doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text(`• ${p.skill} — ${p.reason}`, 54, doc.y, { width: doc.page.width - 102 });
      });
    }
    doc.moveDown(0.5);

    ensurePdfSpace(doc, 45);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#EF4444').text(`Missing Skills (${missingSkills.length}):`, 48);
    doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text(missingSkills.length > 0 ? missingSkills.join(', ') : 'None', 48, doc.y, { width: doc.page.width - 96 });
    doc.moveDown(0.4);

    const matchedKws = (match.matchedKeywords as string[]) || [];
    const missingKws = (match.missingKeywords as string[]) || [];
    drawSectionHeading(doc, 'Keyword Coverage');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#10B981').text(`Matched Keywords (${matchedKws.length}):`, 48);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(matchedKws.length > 0 ? matchedKws.join(', ') : 'None', 48, doc.y, { width: doc.page.width - 96 });
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#EF4444').text(`Missing Keywords (${missingKws.length}):`, 48);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(missingKws.length > 0 ? missingKws.join(', ') : 'None', 48, doc.y, { width: doc.page.width - 96 });

    drawSectionHeading(doc, 'Job-Specific Recommendations');
    drawBulletList(doc, (match.suggestions as string[]) || [], 'No recommendations available.');

    finalizePdfFooters(doc);
  } catch (error) {
    next(error);
  }
};
