import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import prisma from '../utils/prisma';

export const getDashboardSummary = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const userId = req.user.id;

    const [resumes, analyses, jobMatches, improvements, interviews] = await Promise.all([
      prisma.resume.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          originalFileName: true,
          storedFileName: true,
          fileSize: true,
          mimeType: true,
          status: true,
          createdAt: true,
          updatedAt: true
        }
      }),
      prisma.resumeAnalysis.findMany({
        where: { resume: { userId } },
        orderBy: { createdAt: 'desc' },
        include: {
          resume: { select: { id: true, title: true } }
        }
      }),
      prisma.jobMatch.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          resume: { select: { id: true, title: true } }
        }
      }),
      prisma.resumeImprovement.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          resume: { select: { id: true, title: true } }
        }
      }),
      prisma.interviewSession.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          resume: { select: { id: true, title: true } }
        }
      })
    ]);

    const completedInterviews = interviews.filter((i) => i.status === 'COMPLETED' && i.overallScore !== null);
    const averageInterviewScore =
      completedInterviews.length > 0
        ? Math.round(
            completedInterviews.reduce((sum, item) => sum + (item.overallScore || 0), 0) /
              completedInterviews.length
          )
        : null;

    const latestAnalysis = analyses[0] || null;
    const latestJobMatch = jobMatches[0] || null;
    const latestCompletedInterview = completedInterviews[0] || null;

    // Missing skills aggregated from recent job matches and latest ATS missing keywords
    const missingSkillCounts = new Map<string, number>();
    jobMatches.slice(0, 5).forEach((jm) => {
      const missing = Array.isArray(jm.missingSkills) ? (jm.missingSkills as string[]) : [];
      missing.forEach((s) => {
        missingSkillCounts.set(s, (missingSkillCounts.get(s) || 0) + 1);
      });
    });

    if (missingSkillCounts.size === 0 && latestAnalysis) {
      const atsMissing = Array.isArray(latestAnalysis.missingKeywords)
        ? (latestAnalysis.missingKeywords as string[])
        : [];
      atsMissing.forEach((s) => {
        missingSkillCounts.set(s, 1);
      });
    }

    const missingSkills = Array.from(missingSkillCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([skill, count]) => ({ skill, frequency: count }));

    // Build chronological progress chart series
    const atsTrend = [...analyses]
      .reverse()
      .slice(-8)
      .map((a, idx) => ({
        label: `#${idx + 1} (${new Date(a.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
        atsScore: a.atsScore,
        keywordCoverage: a.keywordCoverage ?? 0,
        title: a.resume.title
      }));

    const interviewTrend = [...completedInterviews]
      .reverse()
      .slice(-8)
      .map((s, idx) => ({
        label: `#${idx + 1} (${new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
        score: s.overallScore ?? 0,
        type: s.interviewType,
        role: s.targetJobTitle || 'Role'
      }));

    const jobMatchTrend = [...jobMatches]
      .reverse()
      .slice(-8)
      .map((m, idx) => ({
        label: `#${idx + 1} (${new Date(m.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
        matchPercentage: m.matchPercentage,
        semanticScore: m.semanticScore ?? m.matchPercentage,
        role: m.jobTitle || 'Target Role'
      }));

    // Build DB-driven recent activities timeline
    const rawActivities: {
      id: string;
      type: 'resume' | 'ats' | 'jobMatch' | 'improvement' | 'interview';
      title: string;
      description: string;
      link: string;
      timestamp: string;
      sortTime: number;
    }[] = [];

    resumes.slice(0, 6).forEach((r) => {
      rawActivities.push({
        id: `res-${r.id}`,
        type: 'resume',
        title: 'Resume Uploaded',
        description: `${r.title} (${r.status})`,
        link: `/resume/${r.id}`,
        timestamp: r.createdAt.toISOString(),
        sortTime: r.createdAt.getTime()
      });
    });

    analyses.slice(0, 6).forEach((a) => {
      rawActivities.push({
        id: `ats-${a.id}`,
        type: 'ats',
        title: `ATS Analysis (${a.atsScore}/100)`,
        description: `${a.resume.title} • ${a.classification || 'Analyzed'}`,
        link: `/resume-analysis/${a.id}`,
        timestamp: a.createdAt.toISOString(),
        sortTime: a.createdAt.getTime()
      });
    });

    jobMatches.slice(0, 6).forEach((jm) => {
      rawActivities.push({
        id: `jm-${jm.id}`,
        type: 'jobMatch',
        title: `Job Match (${jm.matchPercentage}%)`,
        description: `${jm.jobTitle || 'Target Position'} vs. ${jm.resume.title}`,
        link: `/job-match?historyId=${jm.id}`,
        timestamp: jm.createdAt.toISOString(),
        sortTime: jm.createdAt.getTime()
      });
    });

    improvements.slice(0, 6).forEach((imp) => {
      rawActivities.push({
        id: `imp-${imp.id}`,
        type: 'improvement',
        title: 'AI Resume Improvement',
        description: `${imp.resume.title} • ${imp.targetJobTitle || 'General Role'}`,
        link: `/resume-improvement?improvementId=${imp.id}`,
        timestamp: imp.createdAt.toISOString(),
        sortTime: imp.createdAt.getTime()
      });
    });

    interviews.slice(0, 6).forEach((iv) => {
      rawActivities.push({
        id: `iv-${iv.id}`,
        type: 'interview',
        title:
          iv.status === 'COMPLETED'
            ? `Mock Interview (${iv.overallScore ?? 0}/100)`
            : 'Mock Interview Started',
        description: `${iv.interviewType} (${iv.difficulty}) • ${iv.targetJobTitle || iv.resume.title}`,
        link: `/mock-interview?sessionId=${iv.id}`,
        timestamp: iv.createdAt.toISOString(),
        sortTime: iv.createdAt.getTime()
      });
    });

    rawActivities.sort((a, b) => b.sortTime - a.sortTime);

    res.status(200).json({
      success: true,
      stats: {
        totalResumes: resumes.length,
        totalAnalyses: analyses.length,
        latestAtsScore: latestAnalysis ? latestAnalysis.atsScore : null,
        latestAtsClassification: latestAnalysis ? latestAnalysis.classification : null,
        totalJobMatches: jobMatches.length,
        latestJobMatchPercentage: latestJobMatch ? latestJobMatch.matchPercentage : null,
        latestJobTitle: latestJobMatch ? latestJobMatch.jobTitle : null,
        totalImprovements: improvements.length,
        totalInterviews: interviews.length,
        completedInterviews: completedInterviews.length,
        averageInterviewScore,
        latestInterviewScore: latestCompletedInterview ? latestCompletedInterview.overallScore : null
      },
      activeResume: resumes[0] || null,
      missingSkills,
      charts: {
        atsTrend,
        jobMatchTrend,
        interviewTrend
      },
      recentActivities: rawActivities.slice(0, 12)
    });
  } catch (error) {
    next(error);
  }
};
