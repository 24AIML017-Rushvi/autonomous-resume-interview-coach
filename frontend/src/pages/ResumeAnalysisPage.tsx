import React, { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  ArrowLeft, Download, FileText, CheckCircle, AlertTriangle, 
  Check, X, Calendar, Activity, BarChart3, ShieldAlert, Code,
  Briefcase, Sparkles, RefreshCw, Eye
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import api from '../lib/axios';

interface SectionAnalysisItem {
  section: string;
  detected: boolean;
  score: number;
  maxScore: number;
  status: 'Strong' | 'Needs Improvement' | 'Missing';
  itemCount: number;
  feedback: string;
  recommendations: string[];
}

interface AnalysisData {
  id: string;
  resumeId: string;
  atsScore: number;
  skills: string[];
  keywords: string[];
  missingKeywords: string[];
  keywordCoverage?: number;
  detectedSections?: string[];
  sectionAnalysis?: SectionAnalysisItem[];
  breakdown?: {
    [key: string]: {
      score: number;
      max: number;
      percentage: number;
      status: string;
    };
  };
  wordCount: number;
  pageCount: number;
  suggestions: string[];
  createdAt: string;
}

interface ResumeDetails {
  id?: string;
  title: string;
  createdAt: string;
  resumeText?: string;
  fileUrl?: string;
  status?: string;
}

interface JobMatchResult {
  id: string;
  matchPercentage: number;
  semanticScore?: number;
  matchedSkills: string[];
  partiallyMatchedSkills?: {
    skill: string;
    matchedWith: string;
    similarity: number;
    reason: string;
  }[];
  missingSkills: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestions: string[];
  jobTitle?: string;
}

export const ResumeAnalysisPage: React.FC = () => {
  const { id: resumeId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reportRef = useRef<HTMLDivElement>(null);
  const jobMatchRef = useRef<HTMLDivElement>(null);

  // Job Match Form State
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [jobMatchResult, setJobMatchResult] = useState<JobMatchResult | null>(null);

  // Inline PDF Preview Modal State
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        window.URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  // Fetch analysis data query
  const { data, isLoading, error } = useQuery({
    queryKey: ['resume-analysis', resumeId],
    queryFn: async () => {
      const response = await api.get(`/analysis/report/${resumeId}`);
      return {
        analysis: response.data.analysis as AnalysisData,
        resume: response.data.resume as ResumeDetails
      };
    },
    enabled: !!resumeId,
    retry: 1
  });

  // Job Match Mutation
  const jobMatchMutation = useMutation({
    mutationFn: async () => {
      if (!data?.analysis?.resumeId) throw new Error('Resume ID not available');
      const response = await api.post('/job-match', {
        resumeId: data.analysis.resumeId,
        jobDescription: jobDescription.trim(),
        jobTitle: jobTitle.trim() || undefined
      });
      return response.data.match as JobMatchResult;
    },
    onSuccess: (match) => {
      setJobMatchResult(match);
      queryClient.invalidateQueries({ queryKey: ['job-match-history'] });
      toast.success('Job Match Analysis completed successfully!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Job match analysis failed. Please try again.');
    }
  });

  const handleExportPDF = async () => {
    if (!data?.analysis) return;
    const toastId = toast.loading('Generating PDF report...');
    try {
      const response = await api.get(`/analysis/${data.analysis.id}/export`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `ATS_Report_${data.resume.title.replace(/\.pdf$/i, '')}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('Report exported successfully', { id: toastId });
    } catch (err) {
      toast.error('Failed to export report. Please try again.', { id: toastId });
    }
  };

  const handleRunJobMatch = () => {
    if (!jobDescription.trim()) {
      toast.error('Please paste a job description.');
      return;
    }
    jobMatchMutation.mutate();
  };

  const handleClearJobMatch = () => {
    setJobDescription('');
    setJobTitle('');
    setJobMatchResult(null);
  };

  const handleOpenInlinePreview = async () => {
    if (!data?.analysis?.resumeId) return;
    setShowPdfPreview(true);
    if (previewBlobUrl) return;
    setPreviewLoading(true);
    try {
      let response;
      try {
        response = await api.get(`/resume/${data.analysis.resumeId}/preview`, { responseType: 'blob' });
      } catch {
        response = await api.get(`/resume/${data.analysis.resumeId}/file`, { responseType: 'blob' });
      }
      const blob = new Blob([response.data], { type: 'application/pdf' });
      if (previewUrlRef.current) window.URL.revokeObjectURL(previewUrlRef.current);
      const url = window.URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreviewBlobUrl(url);
    } catch {
      toast.error('Could not load PDF preview stream.');
    } finally {
      setPreviewLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4 text-white bg-[#080B11]">
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 rounded-full border-4 border-blue-500/20 animate-pulse"></div>
          <div className="absolute inset-0 rounded-full border-4 border-t-blue-500 animate-spin"></div>
        </div>
        <p className="text-sm text-slate-400 tracking-wide font-medium">Fetching ATS metrics database...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 border border-red-950/20 bg-red-950/5 rounded-3xl text-center space-y-5 text-white">
        <ShieldAlert className="h-12 w-12 text-red-500 mx-auto" />
        <div>
          <h3 className="text-lg font-bold text-slate-200">Analysis Not Found</h3>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            We couldn't retrieve the ATS report. Please go back to My Resumes and run the analysis.
          </p>
        </div>
        <button
          onClick={() => navigate('/my-resumes')}
          className="px-5 py-2.5 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-xl text-slate-300 hover:text-white transition-all cursor-pointer"
        >
          Back to Resumes
        </button>
      </div>
    );
  }

  const { analysis, resume } = data;

  // Extract score details
  const score = analysis.atsScore;
  let scoreGrade = 'Poor';
  let scoreColor = 'text-rose-400';
  let scoreBg = 'bg-rose-500/10 border-rose-500/20';
  let strokeColor = '#EF4444';

  if (score >= 85) {
    scoreGrade = 'Excellent';
    scoreColor = 'text-emerald-400';
    scoreBg = 'bg-emerald-500/10 border-emerald-500/20';
    strokeColor = '#10B981';
  } else if (score >= 70) {
    scoreGrade = 'Good';
    scoreColor = 'text-blue-400';
    scoreBg = 'bg-blue-500/10 border-blue-500/20';
    strokeColor = '#3B82F6';
  } else if (score >= 50) {
    scoreGrade = 'Average';
    scoreColor = 'text-amber-400';
    scoreBg = 'bg-amber-500/10 border-amber-500/20';
    strokeColor = '#F59E0B';
  }

  const totalKeywordsCount = analysis.keywords.length + analysis.missingKeywords.length;
  const coveragePercentage = analysis.keywordCoverage !== undefined && analysis.keywordCoverage !== null
    ? analysis.keywordCoverage
    : totalKeywordsCount > 0 
      ? Math.round((analysis.keywords.length / totalKeywordsCount) * 100) 
      : 0;

  const formattedDate = new Date(analysis.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  // Circle path logic
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  // Setup breakdown dictionary with safe fallback
  const breakdownObj = analysis.breakdown || {
    contactInfo: { score: 7, max: 10, percentage: 70, status: 'Average' },
    summary: { score: 10, max: 10, percentage: 100, status: 'Passed' },
    skills: { score: Math.min(20, Math.round(analysis.skills.length * 1.5)), max: 20, percentage: Math.min(100, Math.round(analysis.skills.length * 7.5)), status: 'Good' },
    education: { score: 10, max: 10, percentage: 100, status: 'Passed' },
    experience: { score: 14, max: 20, percentage: 70, status: 'Good' },
    projects: { score: 12, max: 15, percentage: 80, status: 'Passed' },
    keywords: { score: Math.round((coveragePercentage / 100) * 15), max: 15, percentage: coveragePercentage, status: coveragePercentage >= 60 ? 'Good' : 'Average' },
    structure: { score: 8, max: 10, percentage: 80, status: 'Excellent' }
  };

  const categoriesList = [
    { key: 'contactInfo', label: 'Contact Information', max: 10 },
    { key: 'summary', label: 'Summary', max: 10 },
    { key: 'skills', label: 'Skills', max: 20 },
    { key: 'education', label: 'Education', max: 10 },
    { key: 'experience', label: 'Experience', max: 20 },
    { key: 'projects', label: 'Projects', max: 15 },
    { key: 'keywords', label: 'Keywords', max: 15 },
    { key: 'structure', label: 'Resume Structure', max: 10 }
  ];

  const resumeText = resume.resumeText || '';

  // Education matches
  const degreeRegex = /\b(bachelor|master|ph\.?d|b\.s|b\.a|b\.tech|m\.s|m\.b\.a|degree|diploma|university|college|school)\b/gi;
  const educationMatches = resumeText.match(degreeRegex) || [];
  const educationCount = Math.max(1, Math.min(3, Math.floor(educationMatches.length / 2)));

  // Experience matches
  const jobTitleRegex = /\b(engineer|developer|analyst|manager|consultant|architect|specialist|intern|designer|lead|coordinator|officer)\b/gi;
  const experienceMatches = resumeText.match(jobTitleRegex) || [];
  const dateRangeRegex = /\b(19|20)\d{2}\s*[-–—]\s*(Present|\b(19|20)\d{2}\b)/gi;
  const dateRangeMatches = resumeText.match(dateRangeRegex) || [];
  const experienceCount = dateRangeMatches.length > 0 
    ? dateRangeMatches.length 
    : Math.max(1, Math.min(5, Math.floor(experienceMatches.length / 3)));

  // Projects matches
  const projectKeywords = /\b(project|github\.com|gitlab\.com|portfolio|deployed|built a|implemented a|developed a|created a)\b/gi;
  const projectMatches = resumeText.match(projectKeywords) || [];
  const projectsCount = Math.max(1, Math.min(6, Math.floor(projectMatches.length / 2)));

  const detectedSections = analysis.detectedSections || [];
  const sectionsList = [
    'Contact', 'Summary', 'Education', 'Experience', 'Projects', 'Skills', 'Certificates', 'Achievements'
  ];

  // Job Match calculation metrics
  const jmScore = jobMatchResult ? jobMatchResult.matchPercentage : 0;
  let jmGrade = 'Low Match';
  let jmColor = 'text-rose-400';
  let jmBg = 'bg-rose-500/10 border-rose-500/20';
  let jmStroke = '#F43F5E';
  if (jmScore >= 80) {
    jmGrade = 'Excellent Match';
    jmColor = 'text-emerald-400';
    jmBg = 'bg-emerald-500/10 border-emerald-500/20';
    jmStroke = '#10B981';
  } else if (jmScore >= 65) {
    jmGrade = 'Good Match';
    jmColor = 'text-blue-400';
    jmBg = 'bg-blue-500/10 border-blue-500/20';
    jmStroke = '#3B82F6';
  } else if (jmScore >= 50) {
    jmGrade = 'Moderate Match';
    jmColor = 'text-amber-400';
    jmBg = 'bg-amber-500/10 border-amber-500/20';
    jmStroke = '#F59E0B';
  }

  const jmRadius = 45;
  const jmCircumference = 2 * Math.PI * jmRadius;
  const jmStrokeOffset = jmCircumference - (jmScore / 100) * jmCircumference;

  return (
    <div className="p-6 sm:p-10 max-w-5xl mx-auto w-full space-y-8 bg-[#080B11] text-white" ref={reportRef}>
      
      {/* Header controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-900 pb-5 gap-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/my-resumes')}
            className="p-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:text-white rounded-xl text-slate-400 transition-all flex items-center justify-center cursor-pointer"
            title="Back to resumes list"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-100">ATS Resume Analysis</h1>
            <p className="text-xs text-slate-400 mt-1">Review the ATS compatibility score, keywords list, and job match alignment.</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* AI Resume Improvement Header Button */}
          <button
            onClick={() => navigate(`/resume-improvement?resumeId=${analysis.resumeId}`)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:via-indigo-500 hover:to-blue-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition-all cursor-pointer ring-1 ring-purple-400/30"
          >
            <Sparkles className="h-4 w-4 text-purple-200" />
            <span>AI Resume Improvement</span>
          </button>

          {/* Job Description Match Header Button */}
          <button
            onClick={() => {
              jobMatchRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:from-emerald-600 hover:to-teal-700 transition-all cursor-pointer ring-1 ring-emerald-400/30"
          >
            <Briefcase className="h-4 w-4" />
            <span>Job Description Match</span>
          </button>

          <button
            onClick={handleOpenInlinePreview}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-white transition-all shadow-md cursor-pointer"
          >
            <Eye className="h-4 w-4 text-cyan-400" />
            <span>Quick Preview</span>
          </button>

          <button
            onClick={() => navigate(`/resume/${analysis.resumeId}`)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-white transition-all shadow-md cursor-pointer"
          >
            <FileText className="h-4 w-4 text-blue-400" />
            <span>Full Viewer</span>
          </button>

          <button
            onClick={handleExportPDF}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-650 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:from-blue-600 hover:to-indigo-750 transition-all cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* Overview Block */}
      <div className="glass-card border border-slate-900 rounded-3xl p-6 bg-slate-950/45 flex flex-col md:flex-row gap-8 items-center justify-between">
        <div className="space-y-4 text-center md:text-left">
          <div>
            <span className="text-[10px] uppercase font-bold text-blue-400 tracking-widest">Document Target</span>
            <h2 className="text-lg font-bold text-slate-200 mt-0.5">{resume.title}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium text-slate-400">
            <div className="flex items-center gap-2 justify-center md:justify-start">
              <Calendar className="h-4 w-4 text-slate-600" />
              <span>Analysis Date: {formattedDate}</span>
            </div>
            <div className="flex items-center gap-2 justify-center md:justify-start">
              <Activity className="h-4 w-4 text-slate-600" />
              <span>Classification: {scoreGrade} Match</span>
            </div>
          </div>
        </div>

        {/* Circular Gauge */}
        <div className="flex flex-col items-center justify-center space-y-2 shrink-0">
          <div className="relative w-32 h-32">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="64"
                cy="64"
                r={radius}
                className="stroke-slate-900 fill-none"
                strokeWidth="10"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                className="fill-none transition-all duration-1000 ease-out"
                stroke={strokeColor}
                strokeWidth="10"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-extrabold text-white tracking-tight">{score}</span>
              <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">ATS Score</span>
            </div>
          </div>
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${scoreBg} ${scoreColor}`}>
            {scoreGrade}
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* AI RESUME IMPROVEMENT CARD (DIRECTLY ON ANALYSIS PAGE) */}
      {/* ========================================================================= */}
      <div className="border-2 border-purple-500/30 rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-purple-950/20 via-slate-950/70 to-slate-950/40 space-y-5 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-900/80 pb-4 gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="h-10 w-10 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">AI Resume Improvement</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Improve your resume content with AI-powered suggestions based on your ATS score ({analysis.atsScore}/100) and target job profile.
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate(`/resume-improvement?resumeId=${analysis.resumeId}`)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:via-indigo-500 hover:to-blue-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg transition-all cursor-pointer ring-1 ring-purple-400/30 shrink-0"
          >
            <Sparkles className="h-4 w-4 text-purple-200" />
            <span>Open AI Resume Improvement</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-purple-400 block">Summary & Impact</span>
            <p className="text-xs text-slate-300">Transforms weak introductions into punchy, recruiter-targeted executive summaries.</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-indigo-400 block">Experience & Bullets</span>
            <p className="text-xs text-slate-300">Upgrades passive verbs to strong action verbs following the Action-Context-Outcome framework.</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-850 space-y-1">
            <span className="text-[10px] uppercase font-bold text-teal-400 block">ATS Keyword Injections</span>
            <p className="text-xs text-slate-300">Contextually weaves missing competencies ({analysis.missingKeywords?.slice(0, 3).join(', ') || 'key skills'}) into projects safely.</p>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* JOB DESCRIPTION MATCHING CARD (DIRECTLY ON ANALYSIS PAGE) */}
      {/* ========================================================================= */}
      <div 
        ref={jobMatchRef}
        className="border-2 border-emerald-500/30 rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-emerald-950/10 via-slate-950/60 to-slate-950/40 space-y-6 shadow-2xl relative overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-900/80 pb-4 gap-3">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-100">Job Description Matching</h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Paste any job posting to analyze compatibility against "{resume.title}".
              </p>
            </div>
          </div>
        </div>

        {/* Input Controls */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Target Job Title / Role (Optional)
            </label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Senior Full Stack Engineer, Machine Learning Specialist, Backend Developer"
              className="w-full px-4 py-2.5 bg-slate-900/80 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 placeholder:text-slate-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Paste Job Description
              </label>
              {jobDescription && (
                <button
                  type="button"
                  onClick={handleClearJobMatch}
                  className="text-xs text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                >
                  Clear Text
                </button>
              )}
            </div>
            <textarea
              rows={6}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the target job description requirements, responsibilities, and qualifications here..."
              className="w-full px-4 py-3 bg-slate-900/80 border border-slate-800 rounded-2xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 placeholder:text-slate-600 leading-relaxed font-sans"
            />
          </div>

          <div className="flex items-center justify-between pt-1 flex-wrap gap-3">
            <span className="text-[11px] text-slate-500">
              {jobDescription.trim().length} characters entered
            </span>
            <div className="flex items-center gap-2">
              {jobDescription && (
                <button
                  type="button"
                  onClick={handleClearJobMatch}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-slate-200 border border-slate-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={handleRunJobMatch}
                disabled={jobMatchMutation.isPending || !jobDescription.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 transition-all cursor-pointer ring-1 ring-emerald-400/30"
              >
                {jobMatchMutation.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Analyzing Job Match...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Analyze Job Match</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Real Job Match Analysis Results */}
        {jobMatchResult && (
          <div className="pt-6 border-t border-slate-900/80 space-y-6">
            
            {/* Top result banner */}
            <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center sm:text-left">
                <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-widest">
                  Job Match Results
                </span>
                <h4 className="text-base font-bold text-slate-100">
                  {jobMatchResult.jobTitle || 'Target Position Match'}
                </h4>
                <p className="text-xs text-slate-400">
                  Evaluated directly against current resume competencies.
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${jmBg} ${jmColor}`}>
                    {jmGrade}
                  </span>
                  {jobMatchResult.semanticScore !== undefined && (
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 border border-purple-500/20 text-purple-300">
                      Semantic: {jobMatchResult.semanticScore}%
                    </span>
                  )}
                  <button
                    onClick={() => navigate(`/job-match?historyId=${jobMatchResult.id}`)}
                    className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  >
                    Open Full Skill-Gap View
                  </button>
                </div>
              </div>

              {/* Circular Gauge */}
              <div className="flex flex-col items-center justify-center shrink-0">
                <div className="relative w-24 h-24">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle
                      cx="48"
                      cy="48"
                      r={jmRadius}
                      className="stroke-slate-900 fill-none"
                      strokeWidth="7"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={jmRadius}
                      className="fill-none transition-all duration-1000 ease-out"
                      stroke={jmStroke}
                      strokeWidth="7"
                      strokeDasharray={jmCircumference}
                      strokeDashoffset={jmStrokeOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-extrabold text-white">{jmScore}%</span>
                    <span className="text-[7px] uppercase font-bold text-slate-500 tracking-wider">Match</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Matched vs Missing Skills */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Matched Skills */}
              <div className="border border-slate-900 rounded-2xl p-5 bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-900/60 pb-2">
                  <div className="flex items-center space-x-2">
                    <Check className="h-4 w-4 text-emerald-400 stroke-[3]" />
                    <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Matched Skills</h5>
                  </div>
                  <span className="text-xs font-bold text-emerald-400">{jobMatchResult.matchedSkills.length}</span>
                </div>
                {jobMatchResult.matchedSkills.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-1">No direct skill matches found.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {jobMatchResult.matchedSkills.map((s, i) => (
                      <span key={i} className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold rounded-lg flex items-center gap-1">
                        <Check className="h-3 w-3 stroke-[3]" />
                        <span>{s}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Missing Skills */}
              <div className="border border-slate-900 rounded-2xl p-5 bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-900/60 pb-2">
                  <div className="flex items-center space-x-2">
                    <X className="h-4 w-4 text-rose-400 stroke-[3]" />
                    <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Missing Skills</h5>
                  </div>
                  <span className="text-xs font-bold text-rose-400">{jobMatchResult.missingSkills.length}</span>
                </div>
                {jobMatchResult.missingSkills.length === 0 ? (
                  <p className="text-xs text-emerald-400 font-medium py-1">No missing skills detected!</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {jobMatchResult.missingSkills.map((s, i) => (
                      <span key={i} className="px-2.5 py-1 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold rounded-lg flex items-center gap-1">
                        <X className="h-3 w-3 stroke-[3]" />
                        <span>{s}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Matched vs Missing Keywords */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Matched Keywords */}
              <div className="border border-slate-900 rounded-2xl p-5 bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-900/60 pb-2">
                  <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Matched Keywords</h5>
                  <span className="text-xs font-bold text-emerald-400">{jobMatchResult.matchedKeywords.length}</span>
                </div>
                {jobMatchResult.matchedKeywords.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-1">No keyword matches found.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {jobMatchResult.matchedKeywords.map((kw, i) => (
                      <span key={i} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-slate-300 text-xs font-medium rounded-lg">
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Missing Keywords */}
              <div className="border border-slate-900 rounded-2xl p-5 bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-900/60 pb-2">
                  <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Missing Keywords</h5>
                  <span className="text-xs font-bold text-rose-400">{jobMatchResult.missingKeywords.length}</span>
                </div>
                {jobMatchResult.missingKeywords.length === 0 ? (
                  <p className="text-xs text-emerald-400 font-medium py-1">All essential keywords matched!</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {jobMatchResult.missingKeywords.map((kw, i) => (
                      <span key={i} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-slate-400 text-xs font-medium rounded-lg">
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Suggestions */}
            <div className="border border-slate-900 rounded-2xl p-5 bg-slate-950/40 space-y-3">
              <div className="flex items-center space-x-2 border-b border-slate-900/60 pb-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  Role-Specific Improvement Suggestions
                </h5>
              </div>
              <ul className="space-y-2.5 pt-1">
                {jobMatchResult.suggestions.map((s, i) => (
                  <li key={i} className="flex items-start space-x-3 text-slate-300 text-xs font-medium leading-relaxed p-2.5 bg-slate-900/40 border border-slate-850 rounded-xl">
                    <span className="h-4 w-4 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0 text-amber-400 mt-0.5 text-[9px] font-bold">
                      {i + 1}
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

          </div>
        )}
      </div>

      {/* Grid: ATS Score Breakdown and Chart */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* ATS Score Breakdown Table */}
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-900/60 pb-3">
            <BarChart3 className="h-5 w-5 text-blue-400" />
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">ATS Score Breakdown</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-900/60 text-slate-500 uppercase tracking-wider font-semibold">
                  <th className="py-2.5 px-2">Category</th>
                  <th className="py-2.5 px-2 text-center">Score</th>
                  <th className="py-2.5 px-2 text-center">Max Score</th>
                  <th className="py-2.5 px-2 text-center">Percentage</th>
                  <th className="py-2.5 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/40 text-slate-300 font-medium">
                {categoriesList.map((cat, idx) => {
                  const val = breakdownObj[cat.key] || { score: 0, max: cat.max, percentage: 0, status: 'N/A' };
                  return (
                    <tr key={idx} className="hover:bg-slate-900/10">
                      <td className="py-3 px-2 font-semibold text-slate-200">{cat.label}</td>
                      <td className="py-3 px-2 text-center text-slate-100 font-mono font-bold">{val.score}</td>
                      <td className="py-3 px-2 text-center text-slate-400 font-mono">{cat.max}</td>
                      <td className="py-3 px-2 text-center font-mono">{val.percentage}%</td>
                      <td className="py-3 px-2 text-right">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          val.status === 'Passed' || val.status === 'Excellent'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : val.status === 'Average' || val.status === 'Good'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {val.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recharts Category Score Breakdown Chart */}
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-5 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
            <div className="flex items-center space-x-2">
              <BarChart3 className="h-5 w-5 text-indigo-400" />
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">ATS Category Score Chart</h3>
            </div>
            <span className="text-[10px] font-bold text-slate-500 uppercase">Recharts Analytics</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoriesList.map((cat) => {
                  const val = breakdownObj[cat.key] || { score: 0, max: cat.max, percentage: 0 };
                  return {
                    name: cat.label.replace('Information', 'Info').replace('Resume ', ''),
                    percentage: val.percentage ?? Math.round((val.score / cat.max) * 100),
                    score: val.score,
                    max: cat.max
                  };
                })}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 10 }} unit="%" />
                <YAxis type="category" dataKey="name" width={92} stroke="#94A3B8" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                  formatter={(value: any, _name: any, props: any) => [
                    `${props.payload.score}/${props.payload.max} (${value}%)`,
                    'Score'
                  ]}
                />
                <Bar dataKey="percentage" radius={[0, 6, 6, 0]} barSize={16}>
                  {categoriesList.map((cat, idx) => {
                    const val = breakdownObj[cat.key] || { percentage: 0 };
                    const pct = val.percentage || 0;
                    const fill = pct >= 80 ? '#10B981' : pct >= 50 ? '#F59E0B' : '#EF4444';
                    return <Cell key={`cell-${idx}`} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Keyword Coverage & Section Score Visual Charts (Recharts) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">Keyword Distribution</h3>
            <span className="text-xs font-bold text-emerald-400">{coveragePercentage}% Covered</span>
          </div>
          <div className="h-52 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'Matched Keywords', value: Math.max(0, analysis.keywords.length) },
                    { name: 'Missing Keywords', value: Math.max(0, analysis.missingKeywords.length) }
                  ]}
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={4}
                  dataKey="value"
                >
                  <Cell fill="#10B981" />
                  <Cell fill="#F43F5E" />
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-6 text-xs">
            <span className="flex items-center gap-2 text-emerald-400 font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Matched ({analysis.keywords.length})
            </span>
            <span className="flex items-center gap-2 text-rose-400 font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Missing ({analysis.missingKeywords.length})
            </span>
          </div>
        </div>

        {/* Section-Wise Analysis Summary Card */}
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">Section-Wise Score Overview</h3>
            <span className="text-xs text-slate-400">{detectedSections.length} / 8 Sections</span>
          </div>
          <div className="space-y-3 max-h-[240px] overflow-y-auto pr-1">
            {(analysis.sectionAnalysis || []).map((sec, idx) => {
              const badgeClass =
                sec.status === 'Strong'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : sec.status === 'Needs Improvement'
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                    : 'bg-rose-500/10 text-rose-400 border-rose-500/20';
              return (
                <div key={idx} className="p-3 rounded-2xl bg-slate-900/40 border border-slate-850 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">{sec.section}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-400">{sec.score}/{sec.maxScore}</span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badgeClass}`}>
                        {sec.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{sec.feedback}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Resume Statistics Cards */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest px-1">Resume Statistics</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          <div className="border border-slate-900 rounded-2xl p-4 bg-slate-950/20 text-center space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">Word Count</span>
            <p className="text-xl font-extrabold text-slate-100">{analysis.wordCount}</p>
          </div>
          <div className="border border-slate-900 rounded-2xl p-4 bg-slate-950/20 text-center space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">Page Count</span>
            <p className="text-xl font-extrabold text-slate-100">{analysis.pageCount}</p>
          </div>
          <div className="border border-slate-900 rounded-2xl p-4 bg-slate-950/20 text-center space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">Skills Found</span>
            <p className="text-xl font-extrabold text-slate-100">{analysis.skills.length}</p>
          </div>
          <div className="border border-slate-900 rounded-2xl p-4 bg-slate-950/20 text-center space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">Projects Found</span>
            <p className="text-xl font-extrabold text-slate-100">{projectsCount}</p>
          </div>
          <div className="border border-slate-900 rounded-2xl p-4 bg-slate-950/20 text-center space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">Experience Items</span>
            <p className="text-xl font-extrabold text-slate-100">{experienceCount}</p>
          </div>
          <div className="border border-slate-900 rounded-2xl p-4 bg-slate-950/20 text-center space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-semibold">Education Items</span>
            <p className="text-xl font-extrabold text-slate-100">{educationCount}</p>
          </div>
        </div>
      </div>

      {/* Grid: Skills and Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Extracted Technical Skills */}
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-900/60 pb-3">
            <Code className="h-5 w-5 text-blue-400" />
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">Extracted Skills</h3>
          </div>
          {analysis.skills.length === 0 ? (
            <p className="text-xs text-slate-500 italic">No technical skills detected. Try adding clear technology terms.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {analysis.skills.map((skill, index) => (
                <span 
                  key={index}
                  className="px-3 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-xl text-xs font-bold text-blue-400 transition-all hover:bg-blue-500/20"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Section Checklist */}
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-900/60 pb-3">
            <CheckCircle className="h-5 w-5 text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">Resume Section Status</h3>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {sectionsList.map((sec, index) => {
              const detected = detectedSections.includes(sec);
              return (
                <div key={index} className="flex items-center justify-between p-2.5 bg-slate-950/20 border border-slate-900/50 rounded-xl">
                  <span className="text-xs text-slate-300 font-semibold">{sec}</span>
                  {detected ? (
                    <span className="h-5 w-5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="h-5 w-5 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400" title="Missing Section">
                      <X className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Keyword Analysis */}
      <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-900/60 pb-3 flex-wrap gap-4">
          <div className="flex items-center space-x-2">
            <CheckCircle className="h-5 w-5 text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">ATS Keyword Coverage</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold">Matched Coverage:</span>
            <span className="text-sm font-extrabold text-emerald-400">{coveragePercentage}%</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden">
          <div 
            className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-1000"
            style={{ width: `${coveragePercentage}%` }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Matched Keywords */}
          <div className="space-y-3">
            <h4 className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 stroke-[3]" />
              <span>Matched Keywords ({analysis.keywords.length})</span>
            </h4>
            {analysis.keywords.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No industry-specific keyword matches detected.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {analysis.keywords.map((kw, idx) => (
                  <span 
                    key={idx}
                    className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold rounded-lg"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Missing Keywords */}
          <div className="space-y-3">
            <h4 className="text-[10px] font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
              <X className="h-3.5 w-3.5 stroke-[3]" />
              <span>Missing Keywords ({analysis.missingKeywords.length})</span>
            </h4>
            {analysis.missingKeywords.length === 0 ? (
              <p className="text-xs text-emerald-400 font-medium italic">No missing keywords detected. Fantastic coverage!</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {analysis.missingKeywords.map((kw, idx) => (
                  <span 
                    key={idx}
                    className="px-2.5 py-1 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold rounded-lg"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Actionable Improvement Suggestions */}
      <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-5">
        <div className="flex items-center space-x-2 border-b border-slate-900/60 pb-3">
          <AlertTriangle className="h-5 w-5 text-amber-500" />
          <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">ATS Improvement Suggestions</h3>
        </div>
        <ul className="space-y-3.5">
          {analysis.suggestions.map((suggestion, index) => (
            <li 
              key={index}
              className="flex items-start space-x-3 text-slate-300 text-xs font-medium leading-relaxed p-3.5 bg-slate-950/20 border border-slate-900/40 rounded-2xl transition-all hover:bg-slate-950/40"
            >
              <span className="h-5 w-5 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0 text-amber-400 mt-0.5 text-[10px] font-extrabold">
                {index + 1}
              </span>
              <span>{suggestion}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Quick PDF Preview Modal */}
      {showPdfPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#0B0F19] border border-slate-800 rounded-3xl w-full max-w-4xl h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-4.5 w-4.5 text-cyan-400 shrink-0" />
                <h3 className="text-sm font-bold text-slate-100 truncate">{resume.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigate(`/resume/${analysis.resumeId}`)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Open Full Viewer
                </button>
                <button
                  onClick={() => setShowPdfPreview(false)}
                  className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-950 relative">
              {previewLoading ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center space-y-3">
                  <RefreshCw className="h-7 w-7 text-cyan-400 animate-spin" />
                  <p className="text-xs text-slate-400">Loading PDF stream...</p>
                </div>
              ) : previewBlobUrl ? (
                <object
                  data={`${previewBlobUrl}#toolbar=1&view=FitH`}
                  type="application/pdf"
                  className="w-full h-full"
                >
                  <iframe
                    src={previewBlobUrl}
                    className="w-full h-full border-none"
                    title="Resume Quick PDF Preview"
                  />
                </object>
              ) : (
                <div className="h-full overflow-y-auto p-6">
                  <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                    {resume.resumeText || 'PDF preview unavailable.'}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ResumeAnalysisPage;
