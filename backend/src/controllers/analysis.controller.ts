import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import prisma from '../utils/prisma';
import fs from 'fs';
import { parseResumeSections } from '../utils/resumeSectionParser';
import { indexResumeInRAG } from '../services/rag.service';
import { getResumeFilePath } from '../utils/storage';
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

const { PDFParse } = require('pdf-parse');

export interface SectionAnalysisItem {
  section: string;
  detected: boolean;
  score: number;
  maxScore: number;
  status: 'Strong' | 'Needs Improvement' | 'Missing';
  itemCount: number;
  feedback: string;
  recommendations: string[];
}

function buildSectionAnalysis(
  text: string,
  detectedSections: string[],
  extractedSkills: string[],
  breakdown: Record<string, { score: number; max: number; percentage: number; status: string }>
): SectionAnalysisItem[] {
  const parsed = parseResumeSections(text);
  const hasEmail = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/.test(text);
  const hasPhone = /(\+?\d{1,4}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(text);
  const hasLinks = /linkedin\.com|github\.com/i.test(text);

  const items: SectionAnalysisItem[] = [
    {
      section: 'Contact',
      detected: detectedSections.includes('Contact'),
      score: breakdown.contactInfo?.score ?? 0,
      maxScore: 10,
      status:
        (breakdown.contactInfo?.score ?? 0) >= 8
          ? 'Strong'
          : (breakdown.contactInfo?.score ?? 0) > 0
            ? 'Needs Improvement'
            : 'Missing',
      itemCount: [hasEmail, hasPhone, hasLinks].filter(Boolean).length,
      feedback:
        hasEmail && hasPhone && hasLinks
          ? 'Complete contact details including email, phone, and professional profile links.'
          : 'Contact block is partially complete; ensure email, phone, LinkedIn, and GitHub links are clearly visible.',
      recommendations: [
        ...(!hasEmail ? ['Add a professional email address in the header.'] : []),
        ...(!hasPhone ? ['Include a reachable phone number for recruiter callbacks.'] : []),
        ...(!hasLinks ? ['Add LinkedIn and GitHub URLs to showcase technical work.'] : [])
      ]
    },
    {
      section: 'Summary',
      detected: detectedSections.includes('Summary'),
      score: breakdown.summary?.score ?? 0,
      maxScore: 10,
      status: detectedSections.includes('Summary')
        ? parsed.summary.length >= 120
          ? 'Strong'
          : 'Needs Improvement'
        : 'Missing',
      itemCount: parsed.summary ? parsed.summary.split(/\s+/).filter(Boolean).length : 0,
      feedback: detectedSections.includes('Summary')
        ? parsed.summary.length >= 120
          ? 'Dedicated Professional Summary detected with solid introductory context.'
          : 'Summary section found, but it is brief. Expand it to 3-4 lines highlighting core specialization and impact.'
        : 'No dedicated Summary or Objective header detected.',
      recommendations: detectedSections.includes('Summary')
        ? ['Tailor your summary to mirror the target role title and top 4-5 technical competencies.']
        : ['Add a concise 3-4 line Professional Summary at the top of your resume.']
    },
    {
      section: 'Skills',
      detected: detectedSections.includes('Skills'),
      score: breakdown.skills?.score ?? 0,
      maxScore: 20,
      status:
        (breakdown.skills?.score ?? 0) >= 15
          ? 'Strong'
          : (breakdown.skills?.score ?? 0) >= 8
            ? 'Needs Improvement'
            : 'Missing',
      itemCount: Math.max(extractedSkills.length, parsed.skills.length),
      feedback:
        extractedSkills.length >= 8
          ? `Detected ${extractedSkills.length} recognized technical skills.`
          : `Only ${extractedSkills.length} recognized technical skills found. Categorize tools, languages, and frameworks clearly.`,
      recommendations: [
        'Group skills into clear categories (Languages, Frameworks, Databases, Cloud/DevOps) for faster ATS parsing.'
      ]
    },
    {
      section: 'Experience',
      detected: detectedSections.includes('Experience'),
      score: breakdown.experience?.score ?? 0,
      maxScore: 20,
      status:
        (breakdown.experience?.score ?? 0) >= 15
          ? 'Strong'
          : detectedSections.includes('Experience')
            ? 'Needs Improvement'
            : 'Missing',
      itemCount: parsed.experience.length,
      feedback: detectedSections.includes('Experience')
        ? `Experience section detected with ${parsed.experience.length} bullet/entry line(s).`
        : 'No explicit Experience or Internship section header detected.',
      recommendations: [
        'Start each bullet with a strong action verb and include measurable engineering outcomes.'
      ]
    },
    {
      section: 'Projects',
      detected: detectedSections.includes('Projects'),
      score: breakdown.projects?.score ?? 0,
      maxScore: 15,
      status: detectedSections.includes('Projects')
        ? parsed.projects.length >= 2
          ? 'Strong'
          : 'Needs Improvement'
        : 'Missing',
      itemCount: parsed.projects.length,
      feedback: detectedSections.includes('Projects')
        ? `Projects section detected with ${parsed.projects.length} project line(s).`
        : 'No Projects section detected.',
      recommendations: [
        'Describe architecture, tech stack, and concrete outcomes for each key project.'
      ]
    },
    {
      section: 'Education',
      detected: detectedSections.includes('Education'),
      score: breakdown.education?.score ?? 0,
      maxScore: 10,
      status: detectedSections.includes('Education') ? 'Strong' : 'Missing',
      itemCount: parsed.education.length,
      feedback: detectedSections.includes('Education')
        ? 'Education credentials detected and properly headed.'
        : 'No Education section header detected.',
      recommendations: detectedSections.includes('Education')
        ? ['Include degree, institution, graduation year, and relevant honors/coursework if recent.']
        : ['Add an Education section listing degree, university, and graduation timeline.']
    },
    {
      section: 'Certificates',
      detected: detectedSections.includes('Certificates'),
      score: detectedSections.includes('Certificates') ? 10 : 0,
      maxScore: 10,
      status: detectedSections.includes('Certificates') ? 'Strong' : 'Missing',
      itemCount: parsed.certifications.length,
      feedback: detectedSections.includes('Certificates')
        ? `Certifications section detected (${parsed.certifications.length} item(s)).`
        : 'No dedicated Certifications section detected.',
      recommendations: [
        'List industry certifications (AWS, GCP, Azure, etc.) with issuing body and year if applicable.'
      ]
    },
    {
      section: 'Achievements',
      detected: detectedSections.includes('Achievements'),
      score: detectedSections.includes('Achievements') ? 10 : 0,
      maxScore: 10,
      status: detectedSections.includes('Achievements') ? 'Strong' : 'Missing',
      itemCount: parsed.achievements.length,
      feedback: detectedSections.includes('Achievements')
        ? `Achievements section detected (${parsed.achievements.length} item(s)).`
        : 'No dedicated Achievements or Awards section detected.',
      recommendations: [
        'Highlight hackathon wins, open-source contributions, scholarships, or performance awards.'
      ]
    }
  ];

  return items;
}

export const analyzeResume = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id: resumeId } = req.params;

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

    const text = resume.resumeText || '';
    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    const wordCount = words.length;

    // Read PDF file for page count (disk or persisted DB buffer fallback)
    let pageCount = 1;
    const filePath = getResumeFilePath(resume.storedFileName);
    const pdfBuffer = fs.existsSync(filePath)
      ? fs.readFileSync(filePath)
      : resume.fileData
        ? Buffer.from(resume.fileData)
        : null;
    if (pdfBuffer) {
      try {
        const parser = new PDFParse({ data: pdfBuffer });
        const parsedData = await parser.getText();
        pageCount = parsedData.total || parsedData.pages?.length || 1;
      } catch (err) {
        console.warn('[analyzeResume] Failed to get exact page count from PDF, defaulting to 1:', err);
      }
    }

    // 1. Skill Extraction
    const skillDictionary = [
      // Languages
      'Python', 'JavaScript', 'TypeScript', 'Java', 'C\\+\\+', 'C\\#', 'Go', 'Golang', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'SQL', 'HTML', 'CSS', 'R', 'MATLAB', 'Scala', 'Bash',
      // Frontend
      'React', 'Angular', 'Vue', 'Next\\.js', 'Nuxt\\.js', 'Svelte', 'Tailwind', 'Bootstrap', 'Redux', 'Webpack', 'Vite', 'Gatsby', 'Astro', 'Remix', 'jQuery', 'Sass',
      // Backend
      'Node\\.js', 'Express', 'Django', 'Flask', 'FastAPI', 'Spring Boot', 'Laravel', 'ASP\\.NET', 'NestJS',
      // Databases
      'PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'Cassandra', 'DynamoDB', 'Firebase', 'Oracle', 'Elasticsearch',
      // DevOps & Cloud
      'Git', 'GitHub', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Google Cloud', 'Jenkins', 'Terraform', 'Ansible', 'Linux', 'Nginx',
      // AI/ML & Data
      'TensorFlow', 'PyTorch', 'Keras', 'Scikit-Learn', 'Pandas', 'NumPy', 'OpenCV', 'NLP', 'Deep Learning', 'Machine Learning', 'Tableau', 'PowerBI', 'Spark', 'Hadoop',
      // Methodologies & APIs
      'REST API', 'GraphQL', 'WebSockets', 'Microservices', 'Agile', 'Scrum', 'JWT', 'OAuth'
    ];

    const extractedSkills: string[] = [];
    for (const skill of skillDictionary) {
      const cleanSkill = skill.replace(/\\/g, ''); // e.g. "Next.js"
      let regex: RegExp;
      if (skill.includes('+') || skill.includes('#') || skill.includes('.')) {
        regex = new RegExp(`(?:^|\\s|[\\,\\.\\;\\:\\(\\)\\{\\}\\[\\]\\-])(${skill})(?:$|\\s|[\\,\\.\\;\\:\\(\\)\\{\\}\\[\\]\\-])`, 'i');
      } else {
        regex = new RegExp(`\\b${skill}\\b`, 'i');
      }

      if (regex.test(text)) {
        extractedSkills.push(cleanSkill);
      }
    }

    // 2. Profile Detection & Keyword Analysis
    const categories = {
      frontend: ['react', 'angular', 'vue', 'frontend', 'front-end', 'html', 'css', 'tailwind', 'bootstrap', 'javascript', 'typescript', 'webpack', 'vite', 'next.js', 'redux', 'ui', 'ux'],
      backend: ['node', 'express', 'backend', 'back-end', 'django', 'flask', 'spring boot', 'postgresql', 'mongodb', 'mysql', 'sql', 'docker', 'kubernetes', 'aws', 'gcp', 'devops', 'go', 'golang', 'rust', 'api', 'graphql', 'microservices'],
      datascience: ['python', 'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'pandas', 'numpy', 'scikit-learn', 'r', 'data science', 'ai', 'artificial intelligence', 'data analyst', 'spark', 'tableau']
    };

    let frontendCount = 0;
    let backendCount = 0;
    let dsCount = 0;

    const lowerText = text.toLowerCase();
    categories.frontend.forEach(word => {
      if (lowerText.includes(word)) frontendCount++;
    });
    categories.backend.forEach(word => {
      if (lowerText.includes(word)) backendCount++;
    });
    categories.datascience.forEach(word => {
      if (lowerText.includes(word)) dsCount++;
    });

    let targetKeywords = ['JavaScript', 'TypeScript', 'Python', 'Java', 'SQL', 'Git', 'Docker', 'AWS', 'Agile', 'Scrum', 'CI/CD', 'API', 'Testing', 'Linux'];

    if (frontendCount > backendCount && frontendCount > dsCount) {
      targetKeywords = ['React', 'TypeScript', 'JavaScript', 'HTML', 'CSS', 'Tailwind', 'Redux', 'Webpack', 'Git', 'REST API', 'Vite', 'Next.js', 'Jest', 'CI/CD', 'Responsive Design'];
    } else if (backendCount > frontendCount && backendCount > dsCount) {
      targetKeywords = ['Node.js', 'Express', 'Python', 'Django', 'PostgreSQL', 'MongoDB', 'SQL', 'Docker', 'AWS', 'Redis', 'GraphQL', 'REST API', 'Git', 'CI/CD', 'Microservices'];
    } else if (dsCount > frontendCount && dsCount > backendCount) {
      targetKeywords = ['Python', 'SQL', 'TensorFlow', 'PyTorch', 'Machine Learning', 'Deep Learning', 'Pandas', 'NumPy', 'Scikit-Learn', 'Tableau', 'Data Analysis', 'Git', 'Data Pipelines', 'NLP'];
    }

    const matchedKeywords: string[] = [];
    const missingKeywords: string[] = [];

    targetKeywords.forEach(keyword => {
      let regex: RegExp;
      if (keyword.includes('.') || keyword.includes('/') || keyword.includes(' ')) {
        regex = new RegExp(keyword.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'i');
      } else {
        regex = new RegExp(`\\b${keyword}\\b`, 'i');
      }

      if (regex.test(text)) {
        matchedKeywords.push(keyword);
      } else {
        missingKeywords.push(keyword);
      }
    });

    const coveragePercentage = targetKeywords.length > 0 
      ? Math.round((matchedKeywords.length / targetKeywords.length) * 100) 
      : 0;

    // 3. Section Detection
    const sectionsToDetect = [
      { name: 'Contact', keywords: [/email/i, /phone/i, /linkedin/i, /github/i, /contact/i, /address/i] },
      { name: 'Summary', keywords: [/summary/i, /objective/i, /profile/i, /about me/i] },
      { name: 'Education', keywords: [/education/i, /academic/i, /university/i, /college/i, /degree/i] },
      { name: 'Experience', keywords: [/experience/i, /employment/i, /work history/i, /job/i, /internship/i] },
      { name: 'Projects', keywords: [/projects/i, /key projects/i, /personal projects/i] },
      { name: 'Skills', keywords: [/skills/i, /technical skills/i, /technologies/i, /expertise/i] },
      { name: 'Certificates', keywords: [/certificat/i, /licens/i, /credential/i] },
      { name: 'Achievements', keywords: [/achievement/i, /award/i, /honor/i] }
    ];

    const detectedSections: string[] = [];
    const missingSections: string[] = [];

    sectionsToDetect.forEach(sec => {
      let isFound = false;
      
      if (sec.name === 'Contact') {
        const hasEmail = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/.test(text);
        const hasPhone = /(\+?\d{1,4}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(text);
        if (hasEmail || hasPhone) {
          isFound = true;
        }
      }

      if (!isFound) {
        for (const kw of sec.keywords) {
          const lines = text.split('\n');
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.length < 30 && kw.test(trimmed)) {
              isFound = true;
              break;
            }
          }
          if (isFound) break;
        }
      }

      if (isFound) {
        detectedSections.push(sec.name);
      } else {
        missingSections.push(sec.name);
      }
    });

    // 4. ATS Score Calculation (0-100)
    let contactScore = 0;
    const hasEmail = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/.test(text);
    const hasPhone = /(\+?\d{1,4}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(text);
    const hasLinks = /linkedin\.com|github\.com/i.test(text);
    if (hasEmail) contactScore += 4;
    if (hasPhone) contactScore += 4;
    if (hasLinks) contactScore += 2;

    const summaryScore = detectedSections.includes('Summary') ? 10 : 0;

    const hasSkillsSection = detectedSections.includes('Skills') ? 10 : 0;
    const skillsCountScore = Math.min(extractedSkills.length, 10);
    const skillsScore = hasSkillsSection + skillsCountScore;

    const educationScore = detectedSections.includes('Education') ? 10 : 0;

    const hasExperienceSection = detectedSections.includes('Experience') ? 10 : 0;
    let wordCountScore = 0;
    if (wordCount >= 300 && wordCount <= 1000) {
      wordCountScore = 10;
    } else if ((wordCount >= 200 && wordCount < 300) || (wordCount > 1000 && wordCount <= 1400)) {
      wordCountScore = 6;
    } else if ((wordCount >= 100 && wordCount < 200) || (wordCount > 1400 && wordCount <= 1800)) {
      wordCountScore = 3;
    }
    const experienceScore = hasExperienceSection + wordCountScore;

    const projectsScore = detectedSections.includes('Projects') ? 15 : 0;

    const keywordsScore = Math.round((coveragePercentage / 100) * 15);

    let structureScore = 0;
    if (resume.status !== 'SCANNED_PDF' && text.length > 0) structureScore += 3;
    const hasBullets = (text.match(/[•\-\*]/g) || []).length >= 5;
    if (hasBullets) structureScore += 4;
    if (resume.fileSize < 2 * 1024 * 1024) structureScore += 3;

    const totalScore = contactScore + summaryScore + skillsScore + educationScore + experienceScore + projectsScore + keywordsScore + structureScore;
    const atsScore = Math.min(Math.max(totalScore, 0), 100);

    let scoreGrade = 'Poor Match';
    if (atsScore >= 85) {
      scoreGrade = 'Excellent Match';
    } else if (atsScore >= 70) {
      scoreGrade = 'Good Match';
    } else if (atsScore >= 50) {
      scoreGrade = 'Average Match';
    }

    const breakdown = {
      contactInfo: { score: contactScore, max: 10, percentage: Math.round((contactScore / 10) * 100), status: contactScore >= 8 ? 'Excellent' : contactScore >= 5 ? 'Average' : 'Poor' },
      summary: { score: summaryScore, max: 10, percentage: Math.round((summaryScore / 10) * 100), status: summaryScore >= 10 ? 'Passed' : 'Missing' },
      skills: { score: skillsScore, max: 20, percentage: Math.round((skillsScore / 20) * 100), status: skillsScore >= 15 ? 'Excellent' : skillsScore >= 10 ? 'Average' : 'Poor' },
      education: { score: educationScore, max: 10, percentage: Math.round((educationScore / 10) * 100), status: educationScore >= 10 ? 'Passed' : 'Missing' },
      experience: { score: experienceScore, max: 20, percentage: Math.round((experienceScore / 20) * 100), status: experienceScore >= 15 ? 'Excellent' : experienceScore >= 10 ? 'Average' : 'Poor' },
      projects: { score: projectsScore, max: 15, percentage: Math.round((projectsScore / 15) * 100), status: projectsScore >= 15 ? 'Passed' : 'Missing' },
      keywords: { score: keywordsScore, max: 15, percentage: Math.round((keywordsScore / 15) * 100), status: keywordsScore >= 10 ? 'Excellent' : keywordsScore >= 5 ? 'Average' : 'Poor' },
      structure: { score: structureScore, max: 10, percentage: Math.round((structureScore / 10) * 100), status: structureScore >= 8 ? 'Excellent' : structureScore >= 5 ? 'Average' : 'Poor' }
    };

    // 5. Improvement Suggestions
    const suggestions: string[] = [];

    if (wordCount < 300) {
      suggestions.push('Add more detail: Your resume is under 300 words. Expand your professional history and project technical details to enhance visibility.');
    } else if (wordCount > 1000) {
      suggestions.push('Trim wordiness: Your resume exceeds 1000 words. Simplify bullet points and focus strictly on metrics-driven achievements.');
    }

    if (!hasEmail) {
      suggestions.push('Provide email: An email address is missing. Ensure your primary email is clearly visible in the header.');
    }
    if (!hasPhone) {
      suggestions.push('Provide phone number: Add a contact number so recruiters can easily schedule phone screenings.');
    }
    if (!hasLinks) {
      suggestions.push('Add professional links: Link your LinkedIn profile and GitHub URL to highlight active contributions and work samples.');
    }

    if (missingSections.length > 0) {
      missingSections.forEach(sec => {
        suggestions.push(`Add "${sec}" section: A standard ATS parser expects a dedicated header for "${sec}". Create this section.`);
      });
    }

    if (coveragePercentage < 50) {
      suggestions.push('Boost keywords: The keyword match percentage is low. Integrate critical field skills like ' + targetKeywords.slice(0, 5).join(', ') + ' naturally into descriptions.');
    }

    if (!hasBullets) {
      suggestions.push('Use bullet points: Convert paragraph-style experience lists to bulleted points (•) for cleaner readability and scan compatibility.');
    }

    if (suggestions.length === 0) {
      suggestions.push('Excellent layout! Keep keywords updated for custom job descriptions.');
      suggestions.push('Showcase impact: Quantify achievements with metrics (e.g. "speed up queries by 20%") to stand out.');
    }

    const sectionAnalysis = buildSectionAnalysis(text, detectedSections, extractedSkills, breakdown);

    // Ensure resume is indexed in ChromaDB RAG store
    if (text.trim()) {
      await indexResumeInRAG(resume.id, req.user.id, text, resume.title);
    }

    const analysis = await prisma.resumeAnalysis.create({
      data: {
        resumeId,
        userId: req.user.id,
        atsScore,
        classification: scoreGrade,
        skills: extractedSkills,
        keywords: matchedKeywords,
        matchedKeywords: matchedKeywords,
        missingKeywords: missingKeywords,
        keywordCoverage: coveragePercentage,
        detectedSections: detectedSections,
        sectionAnalysis: sectionAnalysis as any,
        breakdown,
        scoreBreakdown: breakdown,
        wordCount,
        pageCount,
        suggestions
      }
    });

    res.status(201).json({
      success: true,
      message: 'ATS analysis completed successfully.',
      analysis
    });
  } catch (error) {
    next(error);
  }
};

export const getAnalysisByResumeId = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id: resumeId } = req.params;

    const resume = await prisma.resume.findUnique({
      where: { id: resumeId }
    });

    if (!resume) {
      res.status(404).json({ success: false, message: 'Resume not found.' });
      return;
    }

    if (resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const analysis = await prisma.resumeAnalysis.findFirst({
      where: { resumeId },
      orderBy: { createdAt: 'desc' }
    });

    if (!analysis) {
      res.status(404).json({ success: false, message: 'Analysis not found for this resume. Start an analysis first.' });
      return;
    }

    const sectionAnalysis =
      (analysis.sectionAnalysis as SectionAnalysisItem[] | null) ||
      buildSectionAnalysis(
        resume.resumeText || '',
        (analysis.detectedSections as string[]) || [],
        (analysis.skills as string[]) || [],
        ((analysis.breakdown || analysis.scoreBreakdown) as any) || {}
      );

    res.status(200).json({
      success: true,
      analysis: { ...analysis, sectionAnalysis },
      resume: {
        id: resume.id,
        title: resume.title,
        createdAt: resume.createdAt,
        fileUrl: resume.fileUrl,
        status: resume.status
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getAnalysisReportById = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    // First try to find by analysis ID
    let analysis = await prisma.resumeAnalysis.findUnique({
      where: { id },
      include: { resume: true }
    });

    // If not found, check if this is a resume ID and fetch latest analysis
    if (!analysis) {
      const resume = await prisma.resume.findUnique({
        where: { id }
      });
      if (resume) {
        analysis = await prisma.resumeAnalysis.findFirst({
          where: { resumeId: id },
          orderBy: { createdAt: 'desc' },
          include: { resume: true }
        }) as any;
      }
    }

    if (!analysis) {
      res.status(404).json({ success: false, message: 'Analysis not found.' });
      return;
    }

    if (analysis.resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const sectionAnalysis =
      (analysis.sectionAnalysis as SectionAnalysisItem[] | null) ||
      buildSectionAnalysis(
        analysis.resume.resumeText || '',
        (analysis.detectedSections as string[]) || [],
        (analysis.skills as string[]) || [],
        ((analysis.breakdown || analysis.scoreBreakdown) as any) || {}
      );

    res.status(200).json({
      success: true,
      analysis: { ...analysis, sectionAnalysis },
      resume: {
        id: analysis.resume.id,
        title: analysis.resume.title,
        createdAt: analysis.resume.createdAt,
        resumeText: analysis.resume.resumeText,
        fileUrl: analysis.resume.fileUrl,
        status: analysis.resume.status
      }
    });
  } catch (error) {
    next(error);
  }
};

export const exportAnalysisReport = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    const analysis = await prisma.resumeAnalysis.findUnique({
      where: { id },
      include: { resume: true }
    });

    if (!analysis) {
      res.status(404).json({ success: false, message: 'Analysis report not found.' });
      return;
    }

    if (analysis.resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }

    const safeTitle = analysis.resume.title.replace(/\.pdf$/i, '');
    const doc = createPdfResponse(res, `ATS_Report_${safeTitle}.pdf`);

    drawReportHeader(
      doc,
      'ATS Resume Analysis Report',
      'Detailed Compatibility, Section Breakdown, Keyword Coverage & Recommendations',
      [
        `Resume Document: ${analysis.resume.title}`,
        `Generated: ${new Date(analysis.createdAt).toLocaleString()}`,
        `Word Count: ${analysis.wordCount}  |  Page Count: ${analysis.pageCount}  |  Keyword Coverage: ${analysis.keywordCoverage || 0}%`
      ]
    );

    const score = analysis.atsScore;
    let scoreColor = '#EF4444';
    let scoreText = 'Poor Match';
    if (score >= 85) {
      scoreColor = '#10B981';
      scoreText = 'Excellent Match';
    } else if (score >= 70) {
      scoreColor = '#3B82F6';
      scoreText = 'Good Match';
    } else if (score >= 50) {
      scoreColor = '#F59E0B';
      scoreText = 'Average Match';
    }

    drawScoreBanner(doc, 'Overall ATS Compatibility Score', score, scoreText, scoreColor);

    drawSectionHeading(doc, 'ATS Score Breakdown');
    const b = ((analysis.breakdown || analysis.scoreBreakdown) as any) || {};
    const categoriesList = [
      { key: 'contactInfo', label: 'Contact Information', max: 10 },
      { key: 'summary', label: 'Resume Summary', max: 10 },
      { key: 'skills', label: 'Technical Skills', max: 20 },
      { key: 'education', label: 'Education', max: 10 },
      { key: 'experience', label: 'Work Experience', max: 20 },
      { key: 'projects', label: 'Projects', max: 15 },
      { key: 'keywords', label: 'Keyword Alignment', max: 15 },
      { key: 'structure', label: 'Structure & Formatting', max: 10 }
    ];

    categoriesList.forEach((cat) => {
      const catVal = b[cat.key] || { score: 0, percentage: 0 };
      const pct = catVal.percentage ?? Math.round((catVal.score / cat.max) * 100);
      const color = pct >= 80 ? '#10B981' : pct >= 50 ? '#F59E0B' : '#EF4444';
      drawProgressBarRow(doc, cat.label, `${catVal.score}/${cat.max} (${pct}%)`, pct, color);
    });

    const sectionItems: SectionAnalysisItem[] =
      (analysis.sectionAnalysis as SectionAnalysisItem[] | null) ||
      buildSectionAnalysis(
        analysis.resume.resumeText || '',
        (analysis.detectedSections as string[]) || [],
        (analysis.skills as string[]) || [],
        b
      );

    drawSectionHeading(doc, 'Section-Wise Analysis');
    sectionItems.forEach((sec) => {
      ensurePdfSpace(doc, 48);
      const statusColor = sec.status === 'Strong' ? '#10B981' : sec.status === 'Needs Improvement' ? '#F59E0B' : '#EF4444';
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A').text(`${sec.section} `, 48, doc.y, { continued: true });
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(statusColor).text(`[${sec.status} - ${sec.score}/${sec.maxScore}]`);
      doc.font('Helvetica').fontSize(9).fillColor('#334155').text(sec.feedback, 54, doc.y, { width: doc.page.width - 102 });
      doc.moveDown(0.35);
    });

    drawSectionHeading(doc, 'Extracted Skills & Keyword Analysis');
    const skillsList = (analysis.skills as string[]) || [];
    const matchedKws = (analysis.matchedKeywords as string[]) || (analysis.keywords as string[]) || [];
    const missingKws = (analysis.missingKeywords as string[]) || [];

    ensurePdfSpace(doc, 60);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#1E293B').text(`Detected Skills (${skillsList.length}):`, 48);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(skillsList.length > 0 ? skillsList.join(', ') : 'No skills detected.', 48, doc.y, { width: doc.page.width - 96 });
    doc.moveDown(0.4);

    ensurePdfSpace(doc, 50);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#10B981').text(`Matched Keywords (${matchedKws.length}):`, 48);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(matchedKws.length > 0 ? matchedKws.join(', ') : 'None', 48, doc.y, { width: doc.page.width - 96 });
    doc.moveDown(0.4);

    ensurePdfSpace(doc, 50);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#EF4444').text(`Missing Keywords (${missingKws.length}):`, 48);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(missingKws.length > 0 ? missingKws.join(', ') : 'None', 48, doc.y, { width: doc.page.width - 96 });

    drawSectionHeading(doc, 'Actionable ATS Recommendations');
    drawBulletList(doc, (analysis.suggestions as string[]) || [], 'No recommendations generated.');

    finalizePdfFooters(doc);
  } catch (error) {
    next(error);
  }
};

export const getAnalysisHistory = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const analyses = await prisma.resumeAnalysis.findMany({
      where: {
        resume: {
          userId: req.user.id
        }
      },
      include: {
        resume: {
          select: {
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
      analyses
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAnalysis = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized access.' });
      return;
    }

    const { id } = req.params;

    const analysis = await prisma.resumeAnalysis.findUnique({
      where: { id },
      include: {
        resume: true
      }
    });

    if (!analysis) {
      res.status(404).json({ success: false, message: 'Analysis report not found.' });
      return;
    }

    if (analysis.resume.userId !== req.user.id) {
      res.status(403).json({ success: false, message: 'Access denied: You do not own this report.' });
      return;
    }

    await prisma.resumeAnalysis.delete({
      where: { id }
    });

    res.status(200).json({
      success: true,
      message: 'Analysis report deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};
