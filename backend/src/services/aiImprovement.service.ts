import { parseResumeSections, ParsedResumeSections } from '../utils/resumeSectionParser';
import { retrieveRelevantContext } from './rag.service';
import { generateStructuredJSON } from './llm.service';

export interface AIImprovementContext {
  userId: string;
  resumeId: string;
  resumeTitle: string;
  resumeText: string;
  atsScore?: number;
  extractedSkills?: string[];
  matchedKeywords?: string[];
  missingKeywords?: string[];
  atsSuggestions?: string[];
  jobTitle?: string;
  jobDescription?: string;
  jobMatchPercentage?: number;
  jobMatchedSkills?: string[];
  jobMissingSkills?: string[];
  jobMissingKeywords?: string[];
  regenerateHint?: string;
}

export interface SectionComparison {
  current: string;
  improved: string;
}

export interface BulletComparison {
  current: string;
  improved: string;
}

export interface SkillsImprovementResult {
  current: string[];
  suggestions: string[];
  recommendedCategories?: {
    category: string;
    skills: string[];
  }[];
  improvedPresentation?: string;
}

export interface StructuredImprovementResult {
  summary: SectionComparison;
  experience: BulletComparison[];
  projects: BulletComparison[];
  skills: SkillsImprovementResult;
  achievements: BulletComparison[];
  certifications?: BulletComparison[];
  overallSuggestions: string[];
  providerUsed: string; // 'gemini' | 'openai' | 'rag-nlp-engine'
  ragChunksUsed?: number;
}

const WEAK_VERB_MAP: Record<string, string[]> = {
  'worked on': ['Engineered', 'Developed', 'Implemented', 'Delivered'],
  'helped': ['Collaborated with cross-functional teams to deliver', 'Supported delivery of', 'Partnered with engineers to build'],
  'assisted': ['Co-engineered', 'Partnered on implementing', 'Supported development of'],
  'responsible for': ['Led', 'Managed end-to-end execution of', 'Directed'],
  'participated in': ['Collaborated in designing and delivering', 'Contributed core components to'],
  'handled': ['Managed', 'Streamlined', 'Resolved'],
  'did': ['Executed', 'Delivered', 'Implemented'],
  'fixed bugs': ['Diagnosed and resolved software defects', 'Identified and patched critical issues'],
  'fixed': ['Resolved', 'Diagnosed and rectified', 'Refactored and fixed'],
  'made': ['Built', 'Engineered', 'Created'],
  'built': ['Architected and built', 'Engineered', 'Developed'],
  'developed': ['Designed and implemented', 'Engineered and deployed', 'Developed'],
  'managed': ['Directed', 'Coordinated', 'Led'],
  'used': ['Leveraged', 'Utilized', 'Applied'],
  'created': ['Designed and launched', 'Implemented', 'Established']
};

function enhanceBulletPoint(bullet: string, variantSeed = 0): string {
  let improved = bullet.trim();
  improved = improved.replace(/^[•\-\*▪▫‣–—\d\.\)]\s*/, '').trim();
  if (!improved) return '';

  let verbReplaced = false;
  for (const [weakPhrase, strongAlternatives] of Object.entries(WEAK_VERB_MAP)) {
    const regex = new RegExp(`^(${weakPhrase})\\b`, 'i');
    if (regex.test(improved)) {
      const idx = variantSeed % strongAlternatives.length;
      improved = improved.replace(regex, strongAlternatives[idx]);
      verbReplaced = true;
      break;
    }
  }

  if (!verbReplaced && /^(i\s+|we\s+)/i.test(improved)) {
    improved = improved.replace(/^(i\s+|we\s+)/i, '');
  }

  improved = improved.charAt(0).toUpperCase() + improved.slice(1);
  if (!/[.!?]$/.test(improved)) {
    improved += '.';
  }

  improved = improved
    .replace(/\b(good|nice|okay)\b/gi, 'effective')
    .replace(/\b(a lot of|lots of)\b/gi, 'multiple')
    .replace(/\b(stuff|things)\b/gi, 'components')
    .replace(/\b(fast|quick)\b/gi, 'high-performance');

  return improved;
}

function categorizeSkills(skills: string[]): { category: string; skills: string[] }[] {
  const categories = [
    {
      category: 'Programming Languages',
      skills: skills.filter((s) => /^(python|javascript|typescript|java|c\+\+|c#|go|golang|rust|ruby|php|swift|kotlin|sql|html|css|r|matlab|scala|bash|shell)$/i.test(s))
    },
    {
      category: 'Frontend & UI',
      skills: skills.filter((s) => /^(react|angular|vue|next\.js|nuxt\.js|svelte|tailwind|bootstrap|redux|webpack|vite|gatsby|astro|remix|jquery|sass|less|material ui|chakra ui)$/i.test(s))
    },
    {
      category: 'Backend & APIs',
      skills: skills.filter((s) => /^(node\.js|express|django|flask|fastapi|spring boot|laravel|asp\.net|nestjs|ruby on rails|koa|fastify|rest api|graphql|websockets|grpc|microservices|jwt|oauth)$/i.test(s))
    },
    {
      category: 'Databases & Caching',
      skills: skills.filter((s) => /^(postgresql|mysql|sqlite|mongodb|redis|cassandra|dynamodb|firebase|supabase|oracle|elasticsearch|neo4j)$/i.test(s))
    },
    {
      category: 'Cloud, DevOps & Testing',
      skills: skills.filter((s) => /^(git|github|gitlab|docker|kubernetes|aws|azure|gcp|google cloud|jenkins|terraform|ansible|linux|nginx|apache|ci\/cd|helm|jest|cypress|unit testing|tdd)$/i.test(s))
    },
    {
      category: 'AI / ML & Data',
      skills: skills.filter((s) => /^(tensorflow|pytorch|keras|scikit-learn|pandas|numpy|opencv|nlp|deep learning|machine learning|tableau|powerbi|spark|hadoop|llm|langchain|rag)$/i.test(s))
    }
  ].filter((c) => c.skills.length > 0);

  const categorizedSet = new Set(categories.flatMap((c) => c.skills.map((s) => s.toLowerCase())));
  const other = skills.filter((s) => !categorizedSet.has(s.toLowerCase()));
  if (other.length > 0) {
    categories.push({ category: 'Additional Technical Competencies', skills: other });
  }
  return categories;
}

/**
 * Grounded NLP enhancement engine (never fabricates fake companies, metrics, or skills).
 */
function generateGroundedNLPImprovements(
  parsed: ParsedResumeSections,
  context: AIImprovementContext,
  ragChunksCount: number
): StructuredImprovementResult {
  const variantSeed = context.regenerateHint ? context.regenerateHint.length : 0;

  const missingKws = [
    ...(context.jobMissingSkills || []),
    ...(context.jobMissingKeywords || []),
    ...(context.missingKeywords || [])
  ].filter((v, i, a) => a.indexOf(v) === i);

  const verifiedSkills = Array.from(
    new Set([
      ...(context.extractedSkills || []),
      ...parsed.skills
    ])
  ).filter(Boolean);

  // 1. Summary (strictly grounded in actual resume summary & verified skills)
  const currentSummary = parsed.summary || '';
  const targetRole = context.jobTitle || 'Software Professional';
  const topSkillsStr = verifiedSkills.slice(0, 6).join(', ');

  let improvedSummary = '';
  if (currentSummary && topSkillsStr) {
    improvedSummary = `${targetRole} specializing in ${topSkillsStr}. ${enhanceBulletPoint(currentSummary, variantSeed)} Focused on building reliable, maintainable software systems aligned with ${targetRole} requirements.`;
  } else if (topSkillsStr) {
    improvedSummary = `${targetRole} with demonstrated hands-on experience in ${topSkillsStr}. Proven ability to deliver clean, maintainable implementations across the projects and roles documented in this resume.`;
  } else if (currentSummary) {
    improvedSummary = enhanceBulletPoint(currentSummary, variantSeed);
  } else {
    improvedSummary = `Motivated ${targetRole} ready to contribute verified engineering and problem-solving skills. (Add a concise 2–3 sentence summary highlighting your core stack and domain focus.)`;
  }

  // 2. Experience bullets (never fabricate fake experience if none exists)
  const experienceImprovements: BulletComparison[] = parsed.experience
    .filter((b) => b.trim().length > 10)
    .slice(0, 10)
    .map((bullet, i) => ({
      current: bullet.trim(),
      improved: enhanceBulletPoint(bullet, variantSeed + i)
    }));

  // 3. Project bullets (never fabricate fake projects if none exist)
  const projectImprovements: BulletComparison[] = parsed.projects
    .filter((b) => b.trim().length > 10)
    .slice(0, 10)
    .map((bullet, i) => ({
      current: bullet.trim(),
      improved: enhanceBulletPoint(bullet, variantSeed + i)
    }));

  // 4. Skills presentation
  const recommendedCategories = categorizeSkills(verifiedSkills);
  const improvedPresentation = recommendedCategories
    .map((cat) => `${cat.category}: ${cat.skills.join(', ')}`)
    .join('\n');

  const skillSuggestions: string[] = [
    'Group technical skills into clear ATS-friendly categories (Languages, Frontend, Backend, Databases, Cloud/DevOps) instead of an unorganized comma list.'
  ];
  if (missingKws.length > 0) {
    skillSuggestions.push(
      `Target role keyword gaps: ${missingKws.slice(0, 5).join(', ')}. Add these ONLY if you genuinely have practical experience with them.`
    );
  }
  skillSuggestions.push('Place your strongest role-relevant skills at the start of each category line for faster recruiter scanning.');

  // 5. Achievements
  const achievementImprovements: BulletComparison[] = parsed.achievements
    .filter((a) => a.trim().length > 8)
    .slice(0, 6)
    .map((ach, i) => ({
      current: ach.trim(),
      improved: enhanceBulletPoint(ach, variantSeed + i)
    }));

  // 6. Overall strategic suggestions
  const overallSuggestions: string[] = [];
  if (context.atsScore !== undefined && context.atsScore < 75) {
    overallSuggestions.push(
      `Your current ATS score is ${context.atsScore}/100. Standardize section titles (Professional Summary, Experience, Projects, Technical Skills, Education) to improve parser accuracy.`
    );
  }
  if (experienceImprovements.length === 0) {
    overallSuggestions.push(
      'No explicit Experience bullets were detected under a standard Experience heading. If you have internships, freelance work, or relevant roles, place them under "Experience" with clear bullet points.'
    );
  }
  if (projectImprovements.length === 0) {
    overallSuggestions.push(
      'No explicit Project bullets were detected under a "Projects" heading. Add 2–3 concrete projects detailing your exact tech stack and engineering contribution.'
    );
  }
  if (context.jobTitle) {
    overallSuggestions.push(
      `Align your Professional Summary and top project descriptions with "${context.jobTitle}" terminology while keeping every claim strictly factual.`
    );
  }
  if (missingKws.length > 0) {
    overallSuggestions.push(
      `Consider highlighting verified exposure to [${missingKws.slice(0, 5).join(', ')}] in relevant bullets if applicable to your background.`
    );
  }
  overallSuggestions.push(
    'Keep formatting consistent: use uniform bullet characters, standard Month YYYY dates, and avoid multi-column tables that confuse ATS parsers.'
  );

  return {
    summary: {
      current: currentSummary || 'No summary section detected in original resume.',
      improved: improvedSummary
    },
    experience: experienceImprovements,
    projects: projectImprovements,
    skills: {
      current: verifiedSkills,
      suggestions: skillSuggestions,
      recommendedCategories,
      improvedPresentation
    },
    achievements: achievementImprovements,
    overallSuggestions,
    providerUsed: 'rag-nlp-engine',
    ragChunksUsed: ragChunksCount
  };
}

/**
 * Main Service Function: Retrieves RAG context from ChromaDB and generates
 * factual, grounded resume improvements via Gemini/OpenAI or RAG-NLP fallback.
 */
export async function generateResumeImprovements(
  context: AIImprovementContext
): Promise<StructuredImprovementResult> {
  const parsedSections = parseResumeSections(context.resumeText);

  // Retrieve relevant chunks from ChromaDB via Sentence Transformers RAG
  const ragQuery = context.jobDescription
    ? `${context.jobTitle || ''} ${context.jobDescription.slice(0, 500)}`
    : `${context.jobTitle || 'Software Engineering'} summary experience projects technical skills`;

  const ragContext = await retrieveRelevantContext({
    resumeId: context.resumeId,
    userId: context.userId,
    query: ragQuery,
    topK: 6,
    resumeTextFallback: context.resumeText,
    jobDescription: context.jobDescription
  });

  const verifiedSkills = Array.from(
    new Set([...(context.extractedSkills || []), ...parsedSections.skills])
  ).filter(Boolean);

  const prompt = `
You are an expert AI Resume Coach and ATS Specialist.
Analyze the candidate's ACTUAL resume content and retrieved RAG context, and provide factual, section-wise improvements.

STRICT FACTUALITY RULES:
1. NEVER invent fake companies, job titles, dates, metrics, percentages, certifications, or skills not present in the resume.
2. Only rewrite and strengthen wording, clarity, action verbs, and structure for facts that exist in the resume.
3. If Experience, Projects, or Achievements arrays in ACTUAL RESUME SECTIONS are empty, return an empty array [] for that section — do NOT invent placeholder items.
4. For technical skills, organize the candidate's ACTUAL verified skills into clean ATS-friendly categories.
${context.regenerateHint ? `5. Regeneration request: Produce a fresh phrasing variation (${context.regenerateHint}) while keeping all facts 100% accurate.` : ''}

INPUT CONTEXT:
- Resume Title: "${context.resumeTitle}"
- Target Job Title: "${context.jobTitle || 'Software Professional'}"
- ATS Score: ${context.atsScore ?? 'N/A'}/100
- Verified Skills in Resume: ${JSON.stringify(verifiedSkills)}
- Missing Keywords from ATS/Job Match: ${JSON.stringify(context.jobMissingKeywords || context.missingKeywords || [])}
- Retrieved Resume Chunks (RAG): ${JSON.stringify(ragContext.chunks.map((c) => c.text))}
- Retrieved Job Description Focus (RAG): ${JSON.stringify(ragContext.jdChunks.map((c) => c.text))}

ACTUAL RESUME SECTIONS:
- Summary: ${parsedSections.summary || 'None detected'}
- Experience Bullets: ${JSON.stringify(parsedSections.experience.slice(0, 10))}
- Projects Bullets: ${JSON.stringify(parsedSections.projects.slice(0, 10))}
- Skills Raw: ${JSON.stringify(parsedSections.skills)}
- Achievements: ${JSON.stringify(parsedSections.achievements.slice(0, 6))}

REQUIRED OUTPUT FORMAT (Return strictly valid JSON):
{
  "summary": {
    "current": "original summary or 'No summary section detected in original resume.'",
    "improved": "improved factual summary"
  },
  "experience": [
    { "current": "exact original bullet", "improved": "improved factual bullet" }
  ],
  "projects": [
    { "current": "exact original bullet", "improved": "improved factual bullet" }
  ],
  "skills": {
    "current": ["verified skill 1", "verified skill 2"],
    "suggestions": ["actionable organization tip 1", "actionable tip 2"],
    "recommendedCategories": [
      { "category": "Category Name", "skills": ["skill1", "skill2"] }
    ],
    "improvedPresentation": "Category Name: skill1, skill2\\n..."
  },
  "achievements": [
    { "current": "exact original achievement", "improved": "improved factual achievement" }
  ],
  "overallSuggestions": [
    "strategic suggestion 1"
  ]
}
`;

  const llmRes = await generateStructuredJSON<StructuredImprovementResult>({
    systemPrompt:
      'You are a strict factual ATS resume editor. Never fabricate skills, experience, or numbers. Respond only in valid JSON.',
    prompt,
    temperature: context.regenerateHint ? 0.45 : 0.2,
    timeoutMs: 25000
  });

  if (llmRes?.data?.summary && llmRes.data.skills) {
    const data = llmRes.data;
    const recommendedCategories =
      data.skills.recommendedCategories && data.skills.recommendedCategories.length > 0
        ? data.skills.recommendedCategories
        : categorizeSkills(data.skills.current?.length ? data.skills.current : verifiedSkills);

    const improvedPresentation =
      data.skills.improvedPresentation ||
      recommendedCategories.map((c) => `${c.category}: ${c.skills.join(', ')}`).join('\n');

    return {
      summary: data.summary,
      experience: Array.isArray(data.experience) ? data.experience : [],
      projects: Array.isArray(data.projects) ? data.projects : [],
      skills: {
        current: data.skills.current?.length ? data.skills.current : verifiedSkills,
        suggestions: Array.isArray(data.skills.suggestions) ? data.skills.suggestions : [],
        recommendedCategories,
        improvedPresentation
      },
      achievements: Array.isArray(data.achievements) ? data.achievements : [],
      overallSuggestions: Array.isArray(data.overallSuggestions) ? data.overallSuggestions : [],
      providerUsed: llmRes.provider,
      ragChunksUsed: ragContext.chunks.length
    };
  }

  return generateGroundedNLPImprovements(parsedSections, context, ragContext.chunks.length);
}
