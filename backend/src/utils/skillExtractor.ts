// Skill & Keyword Extraction Utility

export const SKILL_DICTIONARY: string[] = [
  // Programming Languages
  'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C#', 'Go', 'Golang', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'SQL', 'HTML', 'CSS', 'R', 'MATLAB', 'Scala', 'Bash', 'Shell', 'Perl',
  // Frontend
  'React', 'Angular', 'Vue', 'Next.js', 'Nuxt.js', 'Svelte', 'Tailwind', 'Bootstrap', 'Redux', 'Webpack', 'Vite', 'Gatsby', 'Astro', 'Remix', 'jQuery', 'Sass', 'Less', 'Material UI', 'Chakra UI',
  // Backend
  'Node.js', 'Express', 'Django', 'Flask', 'FastAPI', 'Spring Boot', 'Laravel', 'ASP.NET', 'NestJS', 'Ruby on Rails', 'Koa', 'Fastify',
  // Databases
  'PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'Cassandra', 'DynamoDB', 'Firebase', 'Supabase', 'Oracle', 'Elasticsearch', 'Neo4j',
  // DevOps & Cloud
  'Git', 'GitHub', 'GitLab', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Google Cloud', 'Jenkins', 'Terraform', 'Ansible', 'Linux', 'Nginx', 'Apache', 'CI/CD', 'Helm',
  // AI/ML & Data
  'TensorFlow', 'PyTorch', 'Keras', 'Scikit-Learn', 'Pandas', 'NumPy', 'OpenCV', 'NLP', 'Deep Learning', 'Machine Learning', 'Tableau', 'PowerBI', 'Spark', 'Hadoop', 'LLM', 'LangChain', 'RAG',
  // Methodologies & APIs
  'REST API', 'GraphQL', 'WebSockets', 'gRPC', 'Microservices', 'Agile', 'Scrum', 'JWT', 'OAuth', 'Unit Testing', 'Jest', 'Cypress', 'TDD', 'System Design'
];

export const TECHNICAL_KEYWORDS: string[] = [
  'Data Analysis', 'Data Preprocessing', 'System Architecture', 'API Development',
  'Object-Oriented Programming', 'Data Structures', 'Algorithms', 'Cloud Computing',
  'Continuous Integration', 'Continuous Deployment', 'Version Control', 'Database Management',
  'Performance Optimization', 'Security', 'Authentication', 'Authorization', 'Cross-Browser Compatibility',
  'Responsive Design', 'Code Review', 'Debugging', 'Troubleshooting', 'Scalability',
  'Distributed Systems', 'Model Training', 'Model Evaluation', 'Feature Engineering',
  'Automated Testing', 'Integration Testing', 'ETL Pipelines', 'State Management'
];

/**
 * Normalizes input text for resilient comparison
 */
export function normalizeText(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Checks if a specific skill exists in text using boundaries
 */
export function containsTerm(text: string, term: string): boolean {
  if (!text || !term) return false;
  
  // Handle special characters like C++, C#, Next.js, Node.js
  const escaped = term.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  let pattern: RegExp;

  if (term.includes('+') || term.includes('#') || term.includes('.')) {
    pattern = new RegExp(`(?:^|[\\s,\\.;:(){}\\[\\]\\-_/])(${escaped})(?:$|[\\s,\\.;:(){}\\[\\]\\-_/])`, 'i');
  } else {
    pattern = new RegExp(`\\b${escaped}\\b`, 'i');
  }

  return pattern.test(text);
}

/**
 * Extracts all matching skills from raw text
 */
export function extractSkills(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];

  for (const skill of SKILL_DICTIONARY) {
    if (containsTerm(text, skill)) {
      found.push(skill);
    }
  }

  return Array.from(new Set(found));
}

/**
 * Extracts technical and domain keywords from text
 */
export function extractKeywords(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];

  for (const kw of TECHNICAL_KEYWORDS) {
    if (containsTerm(text, kw)) {
      found.push(kw);
    }
  }

  // Also include any major skill detected as an important keyword
  const skills = extractSkills(text);
  for (const skill of skills) {
    if (!found.includes(skill)) {
      found.push(skill);
    }
  }

  return Array.from(new Set(found));
}

export interface PartiallyMatchedSkill {
  skill: string;
  matchedWith: string;
  similarity: number;
  reason: string;
}

export interface SkillGapData {
  keywordScore: number;
  semanticScore: number;
  matchedCount: number;
  partialCount: number;
  missingCount: number;
  alignedChunks: {
    jdSnippet: string;
    resumeSnippet: string;
    section: string;
    similarity: number;
  }[];
  ragEngine?: string;
}

export interface JobMatchResult {
  matchPercentage: number;
  semanticScore: number;
  matchedSkills: string[];
  partiallyMatchedSkills: PartiallyMatchedSkill[];
  missingSkills: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  skillGapData: SkillGapData;
  suggestions: string[];
}

export const RELATED_SKILL_GROUPS: string[][] = [
  ['React', 'Next.js', 'Vue', 'Angular', 'Svelte', 'Redux', 'TypeScript', 'JavaScript'],
  ['JavaScript', 'TypeScript', 'Node.js'],
  ['Node.js', 'Express', 'NestJS', 'Fastify', 'Koa'],
  ['Python', 'Django', 'Flask', 'FastAPI'],
  ['PostgreSQL', 'MySQL', 'SQLite', 'SQL', 'Oracle'],
  ['MongoDB', 'Firebase', 'Supabase', 'DynamoDB', 'Cassandra'],
  ['AWS', 'Azure', 'GCP', 'Google Cloud'],
  ['Docker', 'Kubernetes', 'Helm', 'CI/CD', 'Jenkins', 'Terraform'],
  ['REST API', 'GraphQL', 'gRPC', 'WebSockets', 'Microservices'],
  ['TensorFlow', 'PyTorch', 'Keras', 'Scikit-Learn', 'Machine Learning', 'Deep Learning', 'NLP', 'LLM', 'LangChain', 'RAG'],
  ['Pandas', 'NumPy', 'Data Analysis', 'PowerBI', 'Tableau', 'Spark'],
  ['Jest', 'Cypress', 'Unit Testing', 'TDD', 'Automated Testing', 'Integration Testing']
];

function findRelatedResumeSkill(targetSkill: string, resumeSkills: string[]): string | null {
  const lowerTarget = targetSkill.toLowerCase();
  for (const group of RELATED_SKILL_GROUPS) {
    const inGroup = group.some((g) => g.toLowerCase() === lowerTarget);
    if (!inGroup) continue;
    for (const rSkill of resumeSkills) {
      if (group.some((g) => g.toLowerCase() === rSkill.toLowerCase()) && rSkill.toLowerCase() !== lowerTarget) {
        return rSkill;
      }
    }
  }
  return null;
}

/**
 * Performs deep matching between resume text and job description,
 * integrating optional semantic similarity scores from Sentence Transformers / ChromaDB.
 */
export function matchResumeWithJobDescription(
  resumeText: string,
  jobDescription: string,
  semanticInput?: {
    semanticScore: number;
    skillAnalyses: { skill: string; matchedWith: string | null; similarity: number }[];
    alignedChunks: { jdSnippet: string; resumeSnippet: string; section: string; similarity: number }[];
    engine: string;
  }
): JobMatchResult {
  const normResume = normalizeText(resumeText);
  const normJd = normalizeText(jobDescription);

  // 1. Extract requirements from JD & Resume
  const jdSkills = extractSkills(jobDescription);
  const jdKeywords = extractKeywords(jobDescription);
  const resumeSkills = extractSkills(resumeText);

  // 2. Partition skills into Matched, Partially Matched, and Missing
  const matchedSkills: string[] = [];
  const partiallyMatchedSkills: PartiallyMatchedSkill[] = [];
  const missingSkills: string[] = [];

  const semanticMap = new Map<string, { matchedWith: string | null; similarity: number }>();
  if (semanticInput?.skillAnalyses) {
    for (const item of semanticInput.skillAnalyses) {
      semanticMap.set(item.skill.toLowerCase(), {
        matchedWith: item.matchedWith,
        similarity: item.similarity
      });
    }
  }

  for (const skill of jdSkills) {
    if (containsTerm(resumeText, skill)) {
      matchedSkills.push(skill);
    } else {
      const semInfo = semanticMap.get(skill.toLowerCase());
      const relatedSkill = findRelatedResumeSkill(skill, resumeSkills);

      if (semInfo && semInfo.similarity >= 0.52 && semInfo.matchedWith) {
        partiallyMatchedSkills.push({
          skill,
          matchedWith: semInfo.matchedWith,
          similarity: Math.round(semInfo.similarity * 100),
          reason: `Semantic overlap with "${semInfo.matchedWith}" (${Math.round(semInfo.similarity * 100)}% similarity)`
        });
      } else if (relatedSkill) {
        partiallyMatchedSkills.push({
          skill,
          matchedWith: relatedSkill,
          similarity: semInfo ? Math.max(55, Math.round(semInfo.similarity * 100)) : 62,
          reason: `Transferable experience detected via "${relatedSkill}"`
        });
      } else {
        missingSkills.push(skill);
      }
    }
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const kw of jdKeywords) {
    if (containsTerm(resumeText, kw)) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  // 3. Calculate Keyword & Overall Match Percentage
  let keywordScore = 0;

  if (jdSkills.length > 0 || jdKeywords.length > 0) {
    const skillWeight = 0.65;
    const keywordWeight = 0.35;

    const effectiveMatchedSkillCredit = matchedSkills.length + partiallyMatchedSkills.length * 0.5;
    const skillScore = jdSkills.length > 0
      ? (effectiveMatchedSkillCredit / jdSkills.length) * 100
      : 70;

    const kwScore = jdKeywords.length > 0
      ? (matchedKeywords.length / jdKeywords.length) * 100
      : skillScore;

    keywordScore = Math.round(Math.min(Math.max((skillScore * skillWeight) + (kwScore * keywordWeight), 0), 100));
  } else {
    const jdWords = normJd.split(/\s+/).filter((w) => w.length > 4);
    const resumeWords = new Set(normResume.split(/\s+/));
    const matchingWords = jdWords.filter((w) => resumeWords.has(w));
    const overlapRate = jdWords.length > 0 ? (matchingWords.length / jdWords.length) * 100 : 50;
    keywordScore = Math.round(Math.min(Math.max(overlapRate, 20), 85));
  }

  const semanticScore = semanticInput ? semanticInput.semanticScore : keywordScore;
  const matchPercentage = semanticInput
    ? Math.round(Math.min(100, Math.max(0, keywordScore * 0.6 + semanticScore * 0.4)))
    : keywordScore;

  // 4. Generate grounded suggestions
  const suggestions: string[] = [];

  if (missingSkills.length > 0) {
    const topMissing = missingSkills.slice(0, 4).join(', ');
    suggestions.push(
      `Address critical skill gaps: The job posting emphasizes ${topMissing}. If you have hands-on exposure to any of these, add concrete project or work bullets demonstrating them.`
    );
  }

  if (partiallyMatchedSkills.length > 0) {
    const topPartial = partiallyMatchedSkills
      .slice(0, 3)
      .map((p) => `${p.skill} (via ${p.matchedWith})`)
      .join(', ');
    suggestions.push(
      `Bridge transferable skills: You already have adjacent experience for ${topPartial}. Highlight architectural similarities or build a small bridge module if needed.`
    );
  }

  if (missingKeywords.length > 0) {
    const topMissingKw = missingKeywords.slice(0, 3).join(', ');
    suggestions.push(
      `Target job-specific terminology: Naturally incorporate domain terms such as ${topMissingKw} where supported by your actual work.`
    );
  }

  if (matchedSkills.length > 0) {
    const topMatched = matchedSkills.slice(0, 3).join(', ');
    suggestions.push(
      `Lead with matched strengths: Your experience with ${topMatched} directly matches this role—quantify scale, latency, or business impact in those bullets.`
    );
  }

  if (matchPercentage >= 80) {
    suggestions.push('Strong Profile Alignment: Tailor your Professional Summary to mirror the target role title and primary engineering outcomes.');
  } else if (matchPercentage >= 50) {
    suggestions.push('Moderate Alignment: Highlight relevant coursework, system design choices, or transferable projects to close the gap.');
  } else {
    suggestions.push('Significant Skill Gap: Prioritize building or documenting hands-on work in the missing core technologies before applying.');
  }

  return {
    matchPercentage,
    semanticScore,
    matchedSkills,
    partiallyMatchedSkills,
    missingSkills,
    matchedKeywords,
    missingKeywords,
    skillGapData: {
      keywordScore,
      semanticScore,
      matchedCount: matchedSkills.length,
      partialCount: partiallyMatchedSkills.length,
      missingCount: missingSkills.length,
      alignedChunks: semanticInput?.alignedChunks || [],
      ragEngine: semanticInput?.engine || 'keyword-only'
    },
    suggestions
  };
}
