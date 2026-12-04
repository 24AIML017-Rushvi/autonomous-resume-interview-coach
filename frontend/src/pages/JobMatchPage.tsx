import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Briefcase, Sparkles, Check, X, ArrowLeft, RefreshCw,
  FileText, BarChart3, Download, GitCompare, Layers, Clock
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

interface Resume {
  id: string;
  title: string;
  originalFileName: string;
}

interface PartiallyMatchedSkill {
  skill: string;
  matchedWith: string;
  similarity: number;
  reason: string;
}

interface SkillGapData {
  keywordScore: number;
  semanticScore: number;
  matchedCount: number;
  partialCount: number;
  missingCount: number;
  alignedChunks?: {
    jdSnippet: string;
    resumeSnippet: string;
    section: string;
    similarity: number;
  }[];
  ragEngine?: string;
}

interface JobMatchData {
  id: string;
  userId: string;
  resumeId: string;
  jobTitle?: string;
  jobDescription: string;
  matchPercentage: number;
  semanticScore?: number;
  matchedSkills: string[];
  partiallyMatchedSkills?: PartiallyMatchedSkill[];
  missingSkills: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  skillGapData?: SkillGapData;
  suggestions: string[];
  createdAt: string;
  resume?: {
    title: string;
    originalFileName: string;
  };
}

export const JobMatchPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialResumeId = searchParams.get('resumeId') || '';
  const historyId = searchParams.get('historyId') || '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedResumeId, setSelectedResumeId] = useState<string>(initialResumeId);
  const [jobTitle, setJobTitle] = useState<string>('');
  const [jobDescription, setJobDescription] = useState<string>('');
  const [matchResult, setMatchResult] = useState<JobMatchData | null>(null);

  const { data: resumes, isLoading: resumesLoading } = useQuery({
    queryKey: ['resumes'],
    queryFn: async () => {
      const res = await api.get('/resume');
      return res.data.resumes as Resume[];
    }
  });

  const { data: recentMatches = [] } = useQuery({
    queryKey: ['job-match-history'],
    queryFn: async () => {
      const res = await api.get('/job-match/history');
      return (res.data.matches || []) as JobMatchData[];
    }
  });

  React.useEffect(() => {
    if (!selectedResumeId && resumes && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  useQuery({
    queryKey: ['job-match-detail', historyId],
    queryFn: async () => {
      const res = await api.get(`/job-match/${historyId}`);
      const match = res.data.match as JobMatchData;
      setMatchResult(match);
      if (match.jobTitle) setJobTitle(match.jobTitle);
      if (match.jobDescription) setJobDescription(match.jobDescription);
      if (match.resumeId) setSelectedResumeId(match.resumeId);
      return match;
    },
    enabled: !!historyId
  });

  const matchMutation = useMutation({
    mutationFn: async (payload: { resumeId: string; jobDescription: string; jobTitle?: string }) => {
      const res = await api.post('/job-match', payload);
      return res.data.match as JobMatchData;
    },
    onSuccess: (data) => {
      setMatchResult(data);
      queryClient.invalidateQueries({ queryKey: ['job-match-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Semantic Job Match Analysis complete!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Job match analysis failed.');
    }
  });

  const handleAnalyze = () => {
    if (!selectedResumeId) {
      toast.error('Please select a resume to compare.');
      return;
    }
    if (!jobDescription.trim()) {
      toast.error('Please paste a job description.');
      return;
    }

    matchMutation.mutate({
      resumeId: selectedResumeId,
      jobDescription: jobDescription.trim(),
      jobTitle: jobTitle.trim() || undefined
    });
  };

  const handleClear = () => {
    setJobDescription('');
    setJobTitle('');
    setMatchResult(null);
  };

  const handleLoadSavedMatch = (m: JobMatchData) => {
    setMatchResult(m);
    setSelectedResumeId(m.resumeId);
    setJobTitle(m.jobTitle || '');
    setJobDescription(m.jobDescription || '');
    toast.info(`Loaded match for "${m.jobTitle || 'Target Position'}"`);
  };

  const handleExportPDF = async () => {
    if (!matchResult?.id) return;
    const toastId = toast.loading('Generating Job Match PDF report...');
    try {
      const response = await api.get(`/job-match/${matchResult.id}/export`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeName = (matchResult.jobTitle || 'Job_Match').replace(/[^a-z0-9_-]/gi, '_');
      link.setAttribute('download', `Job_Match_Report_${safeName}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('Job Match PDF downloaded!', { id: toastId });
    } catch {
      toast.error('Failed to export PDF report.', { id: toastId });
    }
  };

  const selectedResume = resumes?.find((r) => r.id === selectedResumeId);

  const score = matchResult ? matchResult.matchPercentage : 0;
  let gradeText = 'Low Match';
  let gradeColor = 'text-rose-400';
  let gradeBg = 'bg-rose-500/10 border-rose-500/20';
  let strokeColor = '#F43F5E';

  if (score >= 80) {
    gradeText = 'Excellent Match';
    gradeColor = 'text-emerald-400';
    gradeBg = 'bg-emerald-500/10 border-emerald-500/20';
    strokeColor = '#10B981';
  } else if (score >= 65) {
    gradeText = 'Good Match';
    gradeColor = 'text-blue-400';
    gradeBg = 'bg-blue-500/10 border-blue-500/20';
    strokeColor = '#3B82F6';
  } else if (score >= 50) {
    gradeText = 'Moderate Match';
    gradeColor = 'text-amber-400';
    gradeBg = 'bg-amber-500/10 border-amber-500/20';
    strokeColor = '#F59E0B';
  }

  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const partialSkills = matchResult?.partiallyMatchedSkills || [];
  const semanticScore = matchResult?.semanticScore ?? matchResult?.skillGapData?.semanticScore ?? score;
  const keywordScore = matchResult?.skillGapData?.keywordScore ?? score;

  return (
    <div className="p-6 sm:p-10 max-w-6xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-900 pb-5 gap-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:text-white rounded-xl text-slate-400 transition-all flex items-center justify-center cursor-pointer"
            title="Go back"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">Job Description Matching</h1>
            <p className="text-sm text-slate-400 mt-1">
              Semantic & keyword matching via Sentence Transformers to uncover exact matches, transferable skills, and gaps.
            </p>
          </div>
        </div>

        <button
          onClick={() => navigate('/analysis-history')}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-300 hover:text-white text-xs font-semibold border border-slate-800 px-4 py-2.5 transition-all shadow-md cursor-pointer self-start sm:self-auto"
        >
          <BarChart3 className="h-4 w-4 text-indigo-400" />
          <span>Full History</span>
        </button>
      </div>

      {/* Main Form + Recent Saved Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-400" />
              <span>1. Select Resume</span>
            </label>
            {resumesLoading ? (
              <div className="h-10 w-full bg-slate-900 animate-pulse rounded-xl" />
            ) : !resumes || resumes.length === 0 ? (
              <div className="p-4 border border-slate-900 bg-slate-900/30 rounded-xl text-xs text-slate-400 flex items-center justify-between">
                <span>No uploaded resumes found.</span>
                <button
                  onClick={() => navigate('/upload-resume')}
                  className="text-blue-400 font-semibold hover:underline"
                >
                  Upload a Resume
                </button>
              </div>
            ) : (
              <select
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.originalFileName})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-emerald-400" />
                <span>2. Target Role / Job Title (Optional)</span>
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Senior Fullstack Engineer, Data Scientist, Backend Lead"
                className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-blue-500 placeholder:text-slate-600"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  3. Paste Job Description
                </label>
                {jobDescription && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="text-xs text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                  >
                    Clear Text
                  </button>
                )}
              </div>
              <textarea
                rows={7}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the complete job description text here... (Responsibilities, requirements, tech stack, qualifications)"
                className="w-full px-4 py-3.5 bg-slate-900 border border-slate-800 rounded-2xl text-sm text-slate-200 focus:outline-none focus:border-emerald-500 placeholder:text-slate-600 leading-relaxed font-sans"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 flex-wrap gap-4">
            <span className="text-xs text-slate-500">
              {jobDescription.trim().length} characters entered
            </span>
            <div className="flex items-center gap-3">
              {jobDescription && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-slate-200 border border-slate-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={matchMutation.isPending || !jobDescription.trim() || !selectedResumeId}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-6 py-3 text-xs font-bold text-white shadow-lg hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 transition-all cursor-pointer ring-1 ring-emerald-400/30"
              >
                {matchMutation.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Running Semantic Match...</span>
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

        {/* Recent Saved Job Matches */}
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-4 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-900 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span>Saved Matches</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500">{recentMatches.length}</span>
          </div>
          {recentMatches.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 space-y-2">
              <Briefcase className="h-7 w-7 text-slate-700" />
              <p className="text-xs text-slate-500">No saved job matches yet.</p>
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-[380px] pr-1">
              {recentMatches.slice(0, 8).map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleLoadSavedMatch(m)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    matchResult?.id === m.id
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-slate-900/40 border-slate-900 hover:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200 truncate">
                      {m.jobTitle || 'Target Position'}
                    </span>
                    <span className="text-xs font-extrabold text-emerald-400 shrink-0">
                      {m.matchPercentage}%
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1 truncate">
                    {m.resume?.title || 'Resume'} • {new Date(m.createdAt).toLocaleDateString()}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Results Section */}
      {matchResult && (
        <div className="space-y-8 animate-fade-in">
          {/* Match Overview Banner */}
          <div className="glass-card border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/45 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-3 text-center md:text-left">
              <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-widest">
                Semantic & Keyword Match Results
              </span>
              <h2 className="text-xl font-bold text-slate-100">
                {matchResult.jobTitle || 'Target Position'}
              </h2>
              <p className="text-xs text-slate-400">
                Compared against: <span className="text-slate-200 font-semibold">{selectedResume?.title || matchResult.resume?.title || 'Selected Resume'}</span>
              </p>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${gradeBg} ${gradeColor}`}>
                  {gradeText}
                </span>
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/10 border border-purple-500/20 text-purple-300">
                  Semantic Score: {semanticScore}%
                </span>
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/10 border border-blue-500/20 text-blue-300">
                  Keyword Score: {keywordScore}%
                </span>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="relative w-28 h-28">
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="56" cy="56" r={radius} className="stroke-slate-900 fill-none" strokeWidth="8" />
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    className="fill-none transition-all duration-1000 ease-out"
                    stroke={strokeColor}
                    strokeWidth="8"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-white">{score}%</span>
                  <span className="text-[8px] uppercase font-bold text-slate-500 tracking-wider">Overall</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={handleExportPDF}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 px-4 py-2.5 text-xs font-bold text-white shadow-md transition-all cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Export PDF Report</span>
                </button>
                <button
                  onClick={() => navigate(`/mock-interview?resumeId=${matchResult.resumeId}&jobMatchId=${matchResult.id}`)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-all cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-purple-400" />
                  <span>Practice Interview</span>
                </button>
              </div>
            </div>
          </div>

          {/* Skill-Gap Visualization Charts (Recharts) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Skill-Gap Distribution</h3>
                <span className="text-[10px] font-bold text-slate-500 uppercase">Recharts Visualization</span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Matched', value: matchResult.matchedSkills.length },
                        { name: 'Partial Match', value: partialSkills.length },
                        { name: 'Missing', value: matchResult.missingSkills.length }
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      <Cell fill="#10B981" />
                      <Cell fill="#F59E0B" />
                      <Cell fill="#F43F5E" />
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-center gap-5 text-xs">
                <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Matched ({matchResult.matchedSkills.length})
                </span>
                <span className="flex items-center gap-1.5 text-amber-400 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Partial ({partialSkills.length})
                </span>
                <span className="flex items-center gap-1.5 text-rose-400 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Missing ({matchResult.missingSkills.length})
                </span>
              </div>
            </div>

            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Matching Dimensions</h3>
                <span className="text-[10px] font-bold text-purple-400 uppercase">Semantic + Keyword</span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: 'Overall Match', score: score },
                      { name: 'Semantic Match', score: semanticScore },
                      { name: 'Keyword Match', score: keywordScore }
                    ]}
                    margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="name" stroke="#94A3B8" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                      formatter={(val: any) => [`${val}%`, 'Score']}
                    />
                    <Bar dataKey="score" radius={[8, 8, 0, 0]} barSize={42}>
                      <Cell fill="#10B981" />
                      <Cell fill="#8B5CF6" />
                      <Cell fill="#3B82F6" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Skills Breakdown Grid (Matched, Partially Matched, Missing) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Matched Skills */}
            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <div className="flex items-center space-x-2">
                  <div className="h-6 w-6 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Matched Skills</h3>
                </div>
                <span className="text-xs font-bold text-emerald-400">{matchResult.matchedSkills.length}</span>
              </div>

              {matchResult.matchedSkills.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">No direct skill matches found.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {matchResult.matchedSkills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold rounded-xl flex items-center gap-1.5"
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                      <span>{skill}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Partially Matched Skills */}
            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <div className="flex items-center space-x-2">
                  <div className="h-6 w-6 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                    <GitCompare className="h-3.5 w-3.5" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Partially Matched</h3>
                </div>
                <span className="text-xs font-bold text-amber-400">{partialSkills.length}</span>
              </div>

              {partialSkills.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">No partial/adjacent skill overlaps detected.</p>
              ) : (
                <div className="space-y-2.5">
                  {partialSkills.map((p, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                        <span>{p.skill}</span>
                        <span className="text-[10px] font-mono">{p.similarity}%</span>
                      </div>
                      <p className="text-[11px] text-slate-400">{p.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Missing Skills */}
            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <div className="flex items-center space-x-2">
                  <div className="h-6 w-6 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                    <X className="h-3.5 w-3.5 stroke-[3]" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Missing Skills</h3>
                </div>
                <span className="text-xs font-bold text-rose-400">{matchResult.missingSkills.length}</span>
              </div>

              {matchResult.missingSkills.length === 0 ? (
                <p className="text-xs text-emerald-400 font-medium py-2">No missing skills detected!</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {matchResult.missingSkills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold rounded-xl flex items-center gap-1.5"
                    >
                      <X className="h-3 w-3 stroke-[3]" />
                      <span>{skill}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Semantic Resume-JD Context Alignments (RAG) */}
          {matchResult.skillGapData?.alignedChunks && matchResult.skillGapData.alignedChunks.length > 0 && (
            <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <div className="flex items-center space-x-2">
                  <Layers className="h-5 w-5 text-purple-400" />
                  <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
                    Semantic Resume-to-JD Alignment (RAG)
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {matchResult.skillGapData.ragEngine || 'semantic'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {matchResult.skillGapData.alignedChunks.map((chunk, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-900/40 border border-slate-850 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                      <span className="text-purple-400">Section: {chunk.section}</span>
                      <span className="text-emerald-400">{chunk.similarity}% Semantic Overlap</span>
                    </div>
                    <p className="text-[11px] text-slate-400"><strong className="text-slate-300">JD Focus:</strong> {chunk.jdSnippet}</p>
                    <p className="text-[11px] text-slate-300"><strong className="text-blue-400">Resume Evidence:</strong> {chunk.resumeSnippet}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Keywords Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Matched Keywords</h3>
                <span className="text-xs font-bold text-emerald-400">{matchResult.matchedKeywords.length}</span>
              </div>
              {matchResult.matchedKeywords.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">No matching technical keywords found.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {matchResult.matchedKeywords.map((kw, idx) => (
                    <span key={idx} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold rounded-lg">
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Missing Keywords</h3>
                <span className="text-xs font-bold text-rose-400">{matchResult.missingKeywords.length}</span>
              </div>
              {matchResult.missingKeywords.length === 0 ? (
                <p className="text-xs text-emerald-400 font-medium py-2">Great keyword coverage!</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {matchResult.missingKeywords.map((kw, idx) => (
                    <span key={idx} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-slate-400 text-xs font-semibold rounded-lg">
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Suggestions Card */}
          <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/30 space-y-4">
            <div className="flex items-center space-x-2 border-b border-slate-900/60 pb-3">
              <Sparkles className="h-5 w-5 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
                Job-Specific Optimization Recommendations
              </h3>
            </div>
            <ul className="space-y-3 pt-2">
              {matchResult.suggestions.map((s, idx) => (
                <li
                  key={idx}
                  className="flex items-start space-x-3 text-slate-300 text-xs font-medium leading-relaxed p-3.5 bg-slate-950/20 border border-slate-900/40 rounded-2xl"
                >
                  <span className="h-5 w-5 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0 text-amber-400 mt-0.5 text-[10px] font-extrabold">
                    {idx + 1}
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default JobMatchPage;
