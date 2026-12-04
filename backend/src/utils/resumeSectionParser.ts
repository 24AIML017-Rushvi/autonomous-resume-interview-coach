/**
 * Resume Section Parser Utility
 * Extracts sections (Summary, Experience, Projects, Skills, Education, Achievements, Certifications)
 * and individual bullet points from raw extracted resume text.
 */

export interface ParsedResumeSections {
  summary: string;
  experience: string[];
  projects: string[];
  skills: string[];
  education: string[];
  achievements: string[];
  certifications: string[];
  rawSections: { [key: string]: string };
}

const SECTION_HEADERS: { [key: string]: RegExp } = {
  summary: /^(professional\s+summary|executive\s+summary|summary|profile|about\s+me|career\s+objective|objective)/i,
  experience: /^(work\s+experience|professional\s+experience|experience|employment\s+history|work\s+history|internship\s+experience|internships)/i,
  projects: /^(key\s+projects|personal\s+projects|academic\s+projects|featured\s+projects|projects)/i,
  skills: /^(technical\s+skills|core\s+competencies|skills\s*&\s*competencies|skills\s*&\s*abilities|skills|technologies|expertise)/i,
  education: /^(education|academic\s+background|academic\s+credentials|qualifications|academic\s+history)/i,
  achievements: /^(key\s+achievements|achievements|awards\s*&\s*honors|awards|honors|accomplishments)/i,
  certifications: /^(certifications\s*&\s*licenses|certifications|certificates|licenses)/i,
};

/**
 * Splits raw text into lines and cleans whitespace
 */
export function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);
}

/**
 * Extracts bullet points from a block of text
 */
export function extractBulletPoints(text: string): string[] {
  if (!text || !text.trim()) return [];

  const lines = cleanLines(text);
  const bullets: string[] = [];
  let currentBullet = '';

  const bulletPattern = /^([•\-\*▪▫‣–—]|\d+[\.\)])\s*(.+)/;

  for (const line of lines) {
    const match = line.match(bulletPattern);
    if (match) {
      if (currentBullet.trim()) {
        bullets.push(currentBullet.trim());
      }
      currentBullet = match[2];
    } else if (currentBullet) {
      // Continuation of previous bullet
      currentBullet += ' ' + line;
    } else {
      // Standalone sentence or line
      if (line.length > 15) {
        bullets.push(line);
      }
    }
  }

  if (currentBullet.trim()) {
    bullets.push(currentBullet.trim());
  }

  return bullets.length > 0 ? bullets : lines;
}

/**
 * Parses full resume text into structured sections
 */
export function parseResumeSections(resumeText: string): ParsedResumeSections {
  const result: ParsedResumeSections = {
    summary: '',
    experience: [],
    projects: [],
    skills: [],
    education: [],
    achievements: [],
    certifications: [],
    rawSections: {}
  };

  if (!resumeText || !resumeText.trim()) {
    return result;
  }

  const lines = resumeText.split(/\r?\n/);
  let currentSection = 'header';
  const sectionContent: { [key: string]: string[] } = {
    header: [],
    summary: [],
    experience: [],
    projects: [],
    skills: [],
    education: [],
    achievements: [],
    certifications: [],
    other: []
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Check if this line looks like a section header (usually <= 40 chars, uppercase or prominent)
    let matchedSection: string | null = null;

    if (line.length <= 40 && !line.startsWith('•') && !line.startsWith('-') && !line.startsWith('*')) {
      const cleanHeader = line.replace(/[:\-_#]/g, '').trim();
      for (const [sectionKey, regex] of Object.entries(SECTION_HEADERS)) {
        if (regex.test(cleanHeader)) {
          matchedSection = sectionKey;
          break;
        }
      }
    }

    if (matchedSection) {
      currentSection = matchedSection;
    } else {
      if (!sectionContent[currentSection]) {
        sectionContent[currentSection] = [];
      }
      sectionContent[currentSection].push(line);
    }
  }

  // Populate structured sections
  result.summary = sectionContent.summary.join(' ').trim();
  result.experience = extractBulletPoints(sectionContent.experience.join('\n'));
  result.projects = extractBulletPoints(sectionContent.projects.join('\n'));
  result.achievements = extractBulletPoints(sectionContent.achievements.join('\n'));
  result.certifications = extractBulletPoints(sectionContent.certifications.join('\n'));
  result.education = extractBulletPoints(sectionContent.education.join('\n'));

  // Extract skills lines
  result.skills = sectionContent.skills
    .flatMap(line => line.split(/[,|•\/\n;]/))
    .map(s => s.trim())
    .filter(s => s.length > 1 && s.length < 35 && !/skills|proficient|knowledge/i.test(s));

  // Fallback: If summary was not detected under an explicit header, check header lines
  if (!result.summary && sectionContent.header.length > 2) {
    const candidateSummary = sectionContent.header.slice(2).join(' ').trim();
    if (candidateSummary.length > 50 && candidateSummary.length < 600) {
      result.summary = candidateSummary;
    }
  }

  // Raw sections mapping
  for (const [key, val] of Object.entries(sectionContent)) {
    result.rawSections[key] = val.join('\n');
  }

  return result;
}
