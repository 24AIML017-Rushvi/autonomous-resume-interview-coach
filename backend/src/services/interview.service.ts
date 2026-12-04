import { parseResumeSections } from '../utils/resumeSectionParser';
import { extractSkills } from '../utils/skillExtractor';
import { retrieveRelevantContext } from './rag.service';
import { generateStructuredJSON } from './llm.service';

export type InterviewTypeParam = 'TECHNICAL' | 'HR' | 'PROJECT_BASED';
export type InterviewDifficultyParam = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export interface GeneratedQuestionItem {
  questionOrder: number;
  questionText: string;
  category: string;
  contextSnippet: string;
}

export interface AnswerEvaluationResult {
  score: number;
  strengths: string[];
  weaknesses: string[];
  improvementSuggestions: string[];
  aiFeedback: string;
  providerUsed: string;
}

export interface FinalInterviewSummary {
  overallScore: number;
  readinessLevel: string;
  answeredCount: number;
  totalQuestions: number;
  categoryScores: { category: string; score: number }[];
  topStrengths: string[];
  keyWeaknesses: string[];
  recommendations: string[];
  overallFeedback: string;
}

function buildFallbackQuestions(params: {
  resumeText: string;
  jobDescription?: string;
  targetJobTitle?: string;
  interviewType: InterviewTypeParam;
  difficulty: InterviewDifficultyParam;
  totalQuestions: number;
  ragChunks: { text: string; section: string }[];
}): GeneratedQuestionItem[] {
  const parsed = parseResumeSections(params.resumeText);
  const resumeSkills = extractSkills(params.resumeText);
  const jdSkills = params.jobDescription ? extractSkills(params.jobDescription) : [];
  const roleLabel = params.targetJobTitle || 'this role';

  const primarySkill = resumeSkills[0] || 'your primary programming language';
  const secondarySkill = resumeSkills[1] || resumeSkills[0] || 'backend and database systems';
  const thirdSkill = resumeSkills[2] || jdSkills[0] || 'system architecture';
  const projectSnippet =
    parsed.projects[0]?.slice(0, 140) ||
    params.ragChunks.find((c) => c.section === 'projects')?.text.slice(0, 140) ||
    'your recent technical project';
  const expSnippet =
    parsed.experience[0]?.slice(0, 140) ||
    params.ragChunks.find((c) => c.section === 'experience')?.text.slice(0, 140) ||
    'your recent work or academic collaboration';

  const pool: Record<InterviewTypeParam, Record<InterviewDifficultyParam, Omit<GeneratedQuestionItem, 'questionOrder'>[]>> = {
    TECHNICAL: {
      BEGINNER: [
        {
          questionText: `Your resume lists ${primarySkill}. Can you explain its core fundamentals and walk through a simple feature you built using it?`,
          category: 'Core Fundamentals',
          contextSnippet: `Verified resume skill: ${primarySkill}`
        },
        {
          questionText: `In working with ${secondarySkill}, how do you debug common runtime or syntax issues before deploying code?`,
          category: 'Debugging & Testing',
          contextSnippet: `Verified resume skill: ${secondarySkill}`
        },
        {
          questionText: `How do you structure data and state when building an application for ${roleLabel} using ${primarySkill} and ${secondarySkill}?`,
          category: 'Application Structure',
          contextSnippet: `Target role: ${roleLabel}`
        },
        {
          questionText: `What is the difference between synchronous and asynchronous execution in ${primarySkill}, and when would you use each?`,
          category: 'Language Concepts',
          contextSnippet: `Verified resume skill: ${primarySkill}`
        },
        {
          questionText: `How do you use version control (like Git) and code reviews to keep your work clean when collaborating on ${thirdSkill}?`,
          category: 'Engineering Workflow',
          contextSnippet: `Verified resume skill: ${thirdSkill}`
        }
      ],
      INTERMEDIATE: [
        {
          questionText: `Based on your experience with ${primarySkill} and ${secondarySkill}, how would you design a RESTful or event-driven workflow that handles validation, authentication, and error recovery cleanly?`,
          category: 'Backend & API Design',
          contextSnippet: `Skills: ${primarySkill}, ${secondarySkill}`
        },
        {
          questionText: `Looking at your project background ("${projectSnippet}"), what performance bottlenecks did you encounter or anticipate, and how would you optimize them?`,
          category: 'Performance Optimization',
          contextSnippet: projectSnippet
        },
        {
          questionText: `How do you choose between different data storage patterns or indexing strategies when working with ${thirdSkill} for ${roleLabel}?`,
          category: 'Data & Storage',
          contextSnippet: `Context: ${thirdSkill} / ${roleLabel}`
        },
        {
          questionText: `Describe how you write automated tests and handle edge cases for critical business logic in ${primarySkill}.`,
          category: 'Testing & Reliability',
          contextSnippet: `Verified resume skill: ${primarySkill}`
        },
        {
          questionText: `When integrating third-party APIs or external services alongside ${secondarySkill}, how do you handle timeouts, retries, and security?`,
          category: 'Integration & Security',
          contextSnippet: `Verified resume skill: ${secondarySkill}`
        }
      ],
      ADVANCED: [
        {
          questionText: `If your work involving ${primarySkill} and ${secondarySkill} had to scale to 100x concurrent traffic for ${roleLabel}, what architectural bottlenecks would break first and how would you redesign them?`,
          category: 'Scalable System Design',
          contextSnippet: `Skills: ${primarySkill}, ${secondarySkill}`
        },
        {
          questionText: `In the context of "${projectSnippet}", compare two competing architectural trade-offs (e.g., consistency vs. availability or monolith vs. decoupled services) and defend your choice.`,
          category: 'Architecture Trade-offs',
          contextSnippet: projectSnippet
        },
        {
          questionText: `How would you design observability, zero-downtime deployments, and rollback safety for a production system built with ${thirdSkill}?`,
          category: 'Production Reliability',
          contextSnippet: `Context: ${thirdSkill}`
        },
        {
          questionText: `Walk through how you prevent security vulnerabilities (injection, broken access control, token leakage) across an end-to-end ${primarySkill} + ${secondarySkill} stack.`,
          category: 'Security Architecture',
          contextSnippet: `Stack: ${primarySkill}, ${secondarySkill}`
        },
        {
          questionText: `Suppose latency spikes unexpectedly in a pipeline using ${thirdSkill}. Walk through your systematic root-cause diagnosis from metrics down to code profiling.`,
          category: 'Deep Troubleshooting',
          contextSnippet: `Context: ${thirdSkill}`
        }
      ]
    },
    PROJECT_BASED: {
      BEGINNER: [
        {
          questionText: `Walk me through your project ("${projectSnippet}"). What problem did it solve and what was your exact role in building it?`,
          category: 'Project Overview',
          contextSnippet: projectSnippet
        },
        {
          questionText: `Why did you choose ${primarySkill} and ${secondarySkill} for this project over simpler alternatives?`,
          category: 'Tech Stack Choice',
          contextSnippet: `Skills: ${primarySkill}, ${secondarySkill}`
        },
        {
          questionText: `What was the hardest bug or technical obstacle you solved while implementing "${projectSnippet}"?`,
          category: 'Problem Solving',
          contextSnippet: projectSnippet
        },
        {
          questionText: `How did you test that your project worked properly across different inputs or user flows?`,
          category: 'Validation & Testing',
          contextSnippet: projectSnippet
        },
        {
          questionText: `If you had two more weeks to improve this project for ${roleLabel}, what feature or refactor would you prioritize first?`,
          category: 'Iteration & Growth',
          contextSnippet: `Target role: ${roleLabel}`
        }
      ],
      INTERMEDIATE: [
        {
          questionText: `Dive deep into the architecture of "${projectSnippet}". How do the frontend, backend, database, or AI components communicate end to end?`,
          category: 'System Walkthrough',
          contextSnippet: projectSnippet
        },
        {
          questionText: `In "${expSnippet}", how did you ensure code quality, modularity, and clean data contracts across modules?`,
          category: 'Engineering Execution',
          contextSnippet: expSnippet
        },
        {
          questionText: `Tell me about a design decision in your project using ${primarySkill} that you later had to revise. What triggered the change?`,
          category: 'Design Evolution',
          contextSnippet: `Skill: ${primarySkill}`
        },
        {
          questionText: `How did you measure or verify the effectiveness, accuracy, or performance of your implementation in "${projectSnippet}"?`,
          category: 'Metrics & Outcomes',
          contextSnippet: projectSnippet
        },
        {
          questionText: `How do the technical lessons from "${projectSnippet}" transfer directly to the responsibilities of ${roleLabel}?`,
          category: 'Role Alignment',
          contextSnippet: `Target role: ${roleLabel}`
        }
      ],
      ADVANCED: [
        {
          questionText: `Critique the production readiness of "${projectSnippet}": what single points of failure, security gaps, or scaling limits exist today, and how would you harden them?`,
          category: 'Production Hardening',
          contextSnippet: projectSnippet
        },
        {
          questionText: `Reflecting on "${expSnippet}", describe a complex technical disagreement or constraint where you balanced delivery speed against long-term maintainability.`,
          category: 'Technical Leadership',
          contextSnippet: expSnippet
        },
        {
          questionText: `How would you re-architect "${projectSnippet}" to support multi-tenancy, asynchronous job queues, and strict SLA monitoring?`,
          category: 'Advanced Architecture',
          contextSnippet: projectSnippet
        },
        {
          questionText: `Walk through the most subtle concurrency, data consistency, or edge-case failure mode possible in your ${primarySkill} / ${secondarySkill} implementation.`,
          category: 'Failure Mode Analysis',
          contextSnippet: `Stack: ${primarySkill}, ${secondarySkill}`
        },
        {
          questionText: `If a new senior engineer joined your team on "${projectSnippet}", what architectural invariants and documentation would they need on day one?`,
          category: 'System Ownership',
          contextSnippet: projectSnippet
        }
      ]
    },
    HR: {
      BEGINNER: [
        {
          questionText: `Tell me about yourself and how your background with ${primarySkill} and ${secondarySkill} led you to pursue ${roleLabel}.`,
          category: 'Introduction & Motivation',
          contextSnippet: `Target role: ${roleLabel}`
        },
        {
          questionText: `What motivates you about ${roleLabel}, and which part of your resume ("${projectSnippet}") are you most proud of?`,
          category: 'Career Alignment',
          contextSnippet: projectSnippet
        },
        {
          questionText: `Describe a time you had to learn a new tool or concept quickly to finish a project or task. How did you approach it?`,
          category: 'Adaptability',
          contextSnippet: 'Learning agility'
        },
        {
          questionText: `Tell me about a situation where you received constructive feedback on your work. How did you respond?`,
          category: 'Coachability',
          contextSnippet: 'Collaboration'
        },
        {
          questionText: `How do you prioritize tasks and manage deadlines when multiple deliverables overlap?`,
          category: 'Time Management',
          contextSnippet: 'Work habits'
        }
      ],
      INTERMEDIATE: [
        {
          questionText: `Using the STAR method, describe a challenging collaboration or cross-functional situation related to "${expSnippet}" and the outcome you achieved.`,
          category: 'Team Collaboration',
          contextSnippet: expSnippet
        },
        {
          questionText: `Tell me about a time you made a mistake or missed an edge case in a project. How did you communicate it and prevent recurrence?`,
          category: 'Accountability',
          contextSnippet: 'Ownership'
        },
        {
          questionText: `Describe a situation where teammates disagreed on a technical or product approach. How did you help reach alignment?`,
          category: 'Conflict Resolution',
          contextSnippet: 'Communication'
        },
        {
          questionText: `What kind of engineering culture and management style helps you do your best work as a ${roleLabel}?`,
          category: 'Culture Fit',
          contextSnippet: `Target role: ${roleLabel}`
        },
        {
          questionText: `Tell me about a time you stepped outside your defined responsibilities to unblock a teammate or improve a process.`,
          category: 'Initiative',
          contextSnippet: 'Proactivity'
        }
      ],
      ADVANCED: [
        {
          questionText: `Describe a high-stakes ambiguity you faced during "${expSnippet}" where requirements were unclear. How did you drive clarity and align stakeholders?`,
          category: 'Navigating Ambiguity',
          contextSnippet: expSnippet
        },
        {
          questionText: `Tell me about a time you had to push back on a stakeholder or deadline to protect engineering quality or user trust.`,
          category: 'Stakeholder Management',
          contextSnippet: 'Leadership'
        },
        {
          questionText: `How have you mentored peers, elevated team standards, or influenced architectural direction in your work with ${primarySkill}?`,
          category: 'Mentorship & Influence',
          contextSnippet: `Skill: ${primarySkill}`
        },
        {
          questionText: `Share an example of a difficult post-mortem or failure where you led the recovery and changed team practices afterward.`,
          category: 'Executive Ownership',
          contextSnippet: 'Resilience'
        },
        {
          questionText: `Where do you want your technical and leadership impact to grow over the next 2–3 years in ${roleLabel}?`,
          category: 'Strategic Vision',
          contextSnippet: `Target role: ${roleLabel}`
        }
      ]
    }
  };

  const selected = pool[params.interviewType][params.difficulty];
  const count = Math.min(Math.max(1, params.totalQuestions), selected.length);
  return selected.slice(0, count).map((q, idx) => ({
    questionOrder: idx + 1,
    ...q
  }));
}

export async function generateInterviewQuestions(params: {
  userId: string;
  resumeId: string;
  resumeText: string;
  targetJobTitle?: string;
  jobDescription?: string;
  interviewType: InterviewTypeParam;
  difficulty: InterviewDifficultyParam;
  totalQuestions: number;
}): Promise<{ questions: GeneratedQuestionItem[]; providerUsed: string }> {
  const query = `${params.interviewType} ${params.difficulty} interview questions for ${params.targetJobTitle || 'Software Role'} ${params.jobDescription?.slice(0, 400) || ''}`;

  const rag = await retrieveRelevantContext({
    resumeId: params.resumeId,
    userId: params.userId,
    query,
    topK: 6,
    resumeTextFallback: params.resumeText,
    jobDescription: params.jobDescription
  });

  const resumeSkills = extractSkills(params.resumeText);
  const parsed = parseResumeSections(params.resumeText);

  const prompt = `
You are an expert technical & behavioral interviewer conducting a ${params.difficulty} ${params.interviewType} mock interview.
Generate exactly ${params.totalQuestions} personalized interview questions strictly grounded in the candidate's ACTUAL resume and optional job description.

STRICT RULES:
1. Reference the candidate's real skills, projects, or experience from the retrieved RAG context below — NEVER invent projects, companies, or skills they don't have.
2. Interview Type guidance:
   - TECHNICAL: Assess depth in the candidate's real stack, system design, debugging, and JD-relevant engineering concepts at ${params.difficulty} level.
   - PROJECT_BASED: Deep-dive into architecture, trade-offs, challenges, and execution of the candidate's actual projects/experience.
   - HR: Assess behavioral competencies, STAR stories, ownership, teamwork, and motivation tailored to their background and target role.
3. Difficulty calibration:
   - BEGINNER: Fundamentals, conceptual clarity, walkthroughs.
   - INTERMEDIATE: Practical architecture, debugging, optimization, STAR specifics.
   - ADVANCED: Scale, trade-offs, failure modes, leadership, ambiguity.

CANDIDATE CONTEXT:
- Target Role: ${params.targetJobTitle || 'Software Professional'}
- Verified Skills: ${JSON.stringify(resumeSkills)}
- Parsed Projects: ${JSON.stringify(parsed.projects.slice(0, 4))}
- Parsed Experience: ${JSON.stringify(parsed.experience.slice(0, 4))}
- Retrieved Resume Chunks (RAG): ${JSON.stringify(rag.chunks.map((c) => c.text))}
- Retrieved JD Focus (RAG): ${JSON.stringify(rag.jdChunks.map((c) => c.text))}

Return strictly valid JSON:
{
  "questions": [
    {
      "questionOrder": 1,
      "questionText": "...",
      "category": "Short 2-3 word topic label",
      "contextSnippet": "Exact resume/JD detail this question tests"
    }
  ]
}
`;

  const llmRes = await generateStructuredJSON<{ questions?: GeneratedQuestionItem[] }>({
    systemPrompt: 'You are an expert interviewer. Always ground questions in real candidate resume data and respond strictly in JSON.',
    prompt,
    temperature: 0.35,
    timeoutMs: 25000
  });

  if (llmRes?.data?.questions && Array.isArray(llmRes.data.questions) && llmRes.data.questions.length > 0) {
    const normalized = llmRes.data.questions.slice(0, params.totalQuestions).map((q, idx) => ({
      questionOrder: idx + 1,
      questionText: String(q.questionText || '').trim(),
      category: String(q.category || params.interviewType).trim(),
      contextSnippet: String(q.contextSnippet || 'Resume & JD context').trim()
    })).filter((q) => q.questionText.length > 10);

    if (normalized.length > 0) {
      return { questions: normalized, providerUsed: llmRes.provider };
    }
  }

  return {
    questions: buildFallbackQuestions({
      resumeText: params.resumeText,
      jobDescription: params.jobDescription,
      targetJobTitle: params.targetJobTitle,
      interviewType: params.interviewType,
      difficulty: params.difficulty,
      totalQuestions: params.totalQuestions,
      ragChunks: rag.chunks
    }),
    providerUsed: 'rag-nlp-engine'
  };
}

function evaluateFallbackAnswer(params: {
  questionText: string;
  userAnswer: string;
  interviewType: InterviewTypeParam;
  difficulty: InterviewDifficultyParam;
  resumeSkills: string[];
}): AnswerEvaluationResult {
  const answer = params.userAnswer.trim();
  const words = answer.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lowerAns = answer.toLowerCase();

  let score = 35;
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const improvementSuggestions: string[] = [];

  // Depth & length scoring
  if (wordCount >= 80) {
    score += 22;
    strengths.push('Provided a well-developed response with sufficient explanatory detail.');
  } else if (wordCount >= 40) {
    score += 14;
    strengths.push('Covered core points concisely.');
  } else if (wordCount >= 18) {
    score += 7;
    weaknesses.push('Answer is brief and lacks concrete technical or situational depth.');
    improvementSuggestions.push('Expand your response to 4–6 sentences covering context, technical actions, and measurable outcome.');
  } else {
    weaknesses.push('Response is too short to adequately demonstrate competence.');
    improvementSuggestions.push('Avoid one-line answers; walk through your reasoning step by step with concrete examples.');
  }

  // Technical & concrete terminology check
  const answerSkills = extractSkills(answer);
  const questionSkills = extractSkills(params.questionText);
  const matchedTerms = Array.from(new Set([...answerSkills, ...questionSkills.filter((s) => lowerAns.includes(s.toLowerCase()))]));

  if (matchedTerms.length >= 2) {
    score += 18;
    strengths.push(`Effectively referenced relevant technologies (${matchedTerms.slice(0, 4).join(', ')}).`);
  } else if (matchedTerms.length === 1) {
    score += 10;
    strengths.push(`Mentioned ${matchedTerms[0]} in context.`);
  } else if (params.interviewType !== 'HR') {
    weaknesses.push('Did not explicitly reference concrete tools, architectures, or implementation specifics.');
    improvementSuggestions.push('Name the exact technologies, patterns, or APIs you used and explain why they fit.');
  }

  // Reasoning / STAR / Trade-off markers
  const hasReasoning = /\b(because|therefore|trade-off|tradeoff|latency|scalability|security|index|cache|async|error|test|metric|reduced|improved|result|outcome|situation|challenge|implemented|designed)\b/i.test(answer);
  if (hasReasoning) {
    score += 15;
    strengths.push('Demonstrated clear cause-and-effect reasoning or outcome focus.');
  } else {
    weaknesses.push('Missing explicit rationale, trade-offs, or measurable outcome.');
    improvementSuggestions.push('Explain *why* you chose your approach, what alternatives/trade-offs existed, and the resulting impact.');
  }

  // Quantification / concrete example check
  const hasConcreteExample = /\b(when|during|in my|project|built|deployed|%|ms|seconds|users|requests|team)\b/i.test(answer);
  if (hasConcreteExample) {
    score += 10;
    strengths.push('Grounded the explanation in practical experience or concrete scenarios.');
  } else {
    improvementSuggestions.push('Anchor your answer with a real example from your projects or past work.');
  }

  // Difficulty strictness adjustment
  if (params.difficulty === 'ADVANCED' && wordCount < 55) {
    score -= 8;
    weaknesses.push('For an Advanced-level prompt, interviewers expect deeper architectural trade-offs and edge-case analysis.');
  }

  score = Math.min(98, Math.max(15, score));

  if (strengths.length === 0) {
    strengths.push('Attempted the question directly.');
  }
  if (weaknesses.length === 0) {
    weaknesses.push('Minor opportunity to quantify performance metrics or edge-case handling even further.');
  }
  if (improvementSuggestions.length === 0) {
    improvementSuggestions.push('Keep structuring answers cleanly: Context → Technical Decision → Trade-off → Measurable Result.');
  }

  const aiFeedback =
    score >= 80
      ? 'Strong, structured answer with clear technical grounding and reasoning.'
      : score >= 60
        ? 'Solid foundational response, though adding deeper architectural rationale and concrete outcomes would raise your score.'
        : 'Needs more depth and concrete detail. Use a structured walkthrough (Context, Action, Trade-offs, Outcome) grounded in your real projects.';

  return {
    score,
    strengths,
    weaknesses,
    improvementSuggestions,
    aiFeedback,
    providerUsed: 'rag-nlp-evaluator'
  };
}

export async function evaluateInterviewAnswer(params: {
  userId: string;
  resumeId: string;
  resumeText: string;
  jobDescription?: string;
  targetJobTitle?: string;
  interviewType: InterviewTypeParam;
  difficulty: InterviewDifficultyParam;
  questionText: string;
  userAnswer: string;
}): Promise<AnswerEvaluationResult> {
  const rag = await retrieveRelevantContext({
    resumeId: params.resumeId,
    userId: params.userId,
    query: `${params.questionText} ${params.userAnswer.slice(0, 300)}`,
    topK: 4,
    resumeTextFallback: params.resumeText,
    jobDescription: params.jobDescription
  });

  const resumeSkills = extractSkills(params.resumeText);

  const prompt = `
You are an expert technical/HR interviewer evaluating a candidate's mock interview answer.
Evaluate fairly and constructively based on the question, difficulty (${params.difficulty}), interview type (${params.interviewType}), and the candidate's real resume context retrieved via RAG.

INPUT:
- Target Role: ${params.targetJobTitle || 'Software Professional'}
- Interview Type: ${params.interviewType}
- Difficulty: ${params.difficulty}
- Question: "${params.questionText}"
- Candidate Answer: "${params.userAnswer}"
- Candidate Verified Resume Context (RAG): ${JSON.stringify(rag.chunks.map((c) => c.text))}

Return strictly valid JSON:
{
  "score": 0-100 integer,
  "strengths": ["specific strength 1", "specific strength 2"],
  "weaknesses": ["specific gap or weakness 1"],
  "improvementSuggestions": ["concrete actionable suggestion 1", "suggestion 2"],
  "aiFeedback": "2-3 sentence overall evaluation summary"
}
`;

  const llmRes = await generateStructuredJSON<Omit<AnswerEvaluationResult, 'providerUsed'>>({
    systemPrompt: 'You are an objective, supportive interview evaluator. Respond strictly in valid JSON.',
    prompt,
    temperature: 0.2,
    timeoutMs: 20000
  });

  if (llmRes?.data && typeof llmRes.data.score === 'number') {
    return {
      score: Math.min(100, Math.max(0, Math.round(llmRes.data.score))),
      strengths: Array.isArray(llmRes.data.strengths) ? llmRes.data.strengths : [],
      weaknesses: Array.isArray(llmRes.data.weaknesses) ? llmRes.data.weaknesses : [],
      improvementSuggestions: Array.isArray(llmRes.data.improvementSuggestions)
        ? llmRes.data.improvementSuggestions
        : [],
      aiFeedback: String(llmRes.data.aiFeedback || ''),
      providerUsed: llmRes.provider
    };
  }

  return evaluateFallbackAnswer({
    questionText: params.questionText,
    userAnswer: params.userAnswer,
    interviewType: params.interviewType,
    difficulty: params.difficulty,
    resumeSkills
  });
}

export function buildFinalInterviewReport(questions: {
  category: string | null;
  score: number | null;
  strengths: unknown;
  weaknesses: unknown;
  improvementSuggestions: unknown;
  userAnswer: string | null;
}[]): FinalInterviewSummary {
  const answered = questions.filter((q) => q.userAnswer && q.score !== null);
  const overallScore =
    answered.length > 0
      ? Math.round(answered.reduce((sum, q) => sum + (q.score || 0), 0) / answered.length)
      : 0;

  let readinessLevel = 'Needs Practice';
  if (overallScore >= 85) readinessLevel = 'Interview Ready';
  else if (overallScore >= 70) readinessLevel = 'Strong Contender';
  else if (overallScore >= 55) readinessLevel = 'Developing';

  const catMap = new Map<string, number[]>();
  answered.forEach((q) => {
    const cat = q.category || 'General';
    if (!catMap.has(cat)) catMap.set(cat, []);
    catMap.get(cat)!.push(q.score || 0);
  });

  const categoryScores = Array.from(catMap.entries()).map(([category, scores]) => ({
    category,
    score: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
  }));

  const topStrengths = Array.from(
    new Set(answered.flatMap((q) => (Array.isArray(q.strengths) ? (q.strengths as string[]) : [])))
  ).slice(0, 5);

  const keyWeaknesses = Array.from(
    new Set(answered.flatMap((q) => (Array.isArray(q.weaknesses) ? (q.weaknesses as string[]) : [])))
  ).slice(0, 5);

  const recommendations = Array.from(
    new Set(answered.flatMap((q) => (Array.isArray(q.improvementSuggestions) ? (q.improvementSuggestions as string[]) : [])))
  ).slice(0, 5);

  const overallFeedback =
    answered.length === 0
      ? 'No questions were answered in this session.'
      : `Completed ${answered.length} of ${questions.length} questions with an average score of ${overallScore}/100 (${readinessLevel}). Focus on tightening structured trade-offs and measurable outcomes in your weakest categories.`;

  return {
    overallScore,
    readinessLevel,
    answeredCount: answered.length,
    totalQuestions: questions.length,
    categoryScores,
    topStrengths,
    keyWeaknesses,
    recommendations,
    overallFeedback
  };
}
