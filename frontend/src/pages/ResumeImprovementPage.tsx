import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Sparkles, ArrowLeft, Copy, Check, RefreshCw, Briefcase,
  FileText, ShieldCheck, CheckCircle2, BarChart3,
  Lightbulb, ChevronRight, Download, RotateCcw, Layers
} from 'lucide-react';
import api from '../lib/axios';

interface ResumeItem {
  id: string;
  title: string;
  originalFileName: string;
  createdAt: string;
  resumeText?: string;
  status: string;
}

interface BulletComparison {
  current: string;
  improved: string;
}

interface SectionComparison {
  current: string;
  improved: string;
}

interface SkillsData {
  current: string[];
  suggestions: string[];
  recommendedCategories?: {
    category: string;
    skills: string[];
  }[];
  improvedPresentation?: string;
}

interface ImprovementData {
  summary: SectionComparison;
  experience: BulletComparison[];
  projects: BulletComparison[];
  skills: SkillsData;
  achievements: BulletComparison[];
  overallSuggestions: string[];
  providerUsed?: string;
  ragChunksUsed?: number;
}

interface ImprovementRecord {
  id: string;
  resumeId: string;
  jobMatchId?: string;
  targetJobTitle?: string;
  improvementData: ImprovementData;
  createdAt: string;
  resume?: {
    id: string;
    title: string;
    originalFileName: string;
  };
  jobMatch?: {
    id: string;
    jobTitle?: string;
    matchPercentage?: number;
  };
}

export const ResumeImprovementPage: React.FC = () => {
  const { id: paramResumeId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const queryResumeId = searchParams.get('resumeId');
  const queryImprovementId = searchParams.get('improvementId');
  const initialResumeId = paramResumeId || queryResumeId || '';

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedResumeId, setSelectedResumeId] = useState<string>(initialResumeId);
  const [targetJobTitle, setTargetJobTitle] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [improvementResult, setImprovementResult] = useState<ImprovementRecord | null>(null);

  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success('Copied to clipboard!');
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const { data: resumes = [], isLoading: isLoadingResumes } = useQuery<ResumeItem[]>({
    queryKey: ['my-resumes'],
    queryFn: async () => {
      const res = await api.get('/resume');
      return res.data.resumes || [];
    }
  });

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  // Load saved improvement record if improvementId query param is provided
  useQuery({
    queryKey: ['ai-improvement-detail', queryImprovementId],
    queryFn: async () => {
      const res = await api.get(`/resume-improvement/${queryImprovementId}`);
      const record = res.data.improvement as ImprovementRecord;
      setImprovementResult(record);
      setSelectedResumeId(record.resumeId);
      if (record.targetJobTitle) setTargetJobTitle(record.targetJobTitle);
      return record;
    },
    enabled: !!queryImprovementId
  });

  const { data: atsAnalysis } = useQuery({
    queryKey: ['ats-analysis', selectedResumeId],
    queryFn: async () => {
      if (!selectedResumeId) return null;
      try {
        const res = await api.get(`/analysis/report/${selectedResumeId}`);
        return res.data.analysis || null;
      } catch {
        return null;
      }
    },
    enabled: !!selectedResumeId
  });

  const { data: latestJobMatch } = useQuery({
    queryKey: ['latest-job-match', selectedResumeId],
    queryFn: async () => {
      if (!selectedResumeId) return null;
      try {
        const res = await api.get('/job-match/history');
        const matches = res.data.matches || [];
        return matches.find((m: any) => m.resumeId === selectedResumeId) || null;
      } catch {
        return null;
      }
    },
    enabled: !!selectedResumeId
  });

  useEffect(() => {
    if (latestJobMatch?.jobTitle && !targetJobTitle && !queryImprovementId) {
      setTargetJobTitle(latestJobMatch.jobTitle);
    }
  }, [latestJobMatch, queryImprovementId]);

  const improveMutation = useMutation({
    mutationFn: async (regenerateHint?: string) => {
      if (!selectedResumeId) {
        throw new Error('Please select a resume to improve.');
      }
      const payload: any = {
        resumeId: selectedResumeId
      };
      if (targetJobTitle.trim()) {
        payload.jobTitle = targetJobTitle.trim();
      }
      if (latestJobMatch?.id) {
        payload.jobMatchId = latestJobMatch.id;
      }
      if (regenerateHint) {
        payload.regenerateHint = regenerateHint;
      }

      const res = await api.post('/resume/improve', payload);
      return res.data.improvement as ImprovementRecord;
    },
    onSuccess: (data) => {
      setImprovementResult(data);
      queryClient.invalidateQueries({ queryKey: ['ai-improvement-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('AI Resume Improvement generated successfully!');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message || 'Failed to generate AI improvements.';
      toast.error(msg);
    }
  });

  const handleRegenerate = (sectionName?: string) => {
    const hint = `${sectionName || 'full'}-${Date.now()}`;
    improveMutation.mutate(hint);
  };

  const handleExportPDF = async () => {
    if (!improvementResult?.id) return;
    const toastId = toast.loading('Generating Resume Improvement PDF...');
    try {
      const res = await api.get(`/resume-improvement/${improvementResult.id}/export`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeTitle = (improvementResult.resume?.title || 'Resume').replace(/\.pdf$/i, '');
      link.setAttribute('download', `Resume_Improvements_${safeTitle}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('PDF downloaded!', { id: toastId });
    } catch {
      toast.error('Failed to export PDF report.', { id: toastId });
    }
  };

  const selectedResume = resumes.find((r) => r.id === selectedResumeId);

  const handleCopyAll = () => {
    if (!improvementResult) return;
    const data = improvementResult.improvementData;
    let fullText = `=== AI IMPROVED RESUME CONTENT ===\n\n`;

    if (data.summary?.improved) {
      fullText += `--- PROFESSIONAL SUMMARY ---\n${data.summary.improved}\n\n`;
    }

    if (data.experience?.length) {
      fullText += `--- WORK EXPERIENCE ---\n`;
      data.experience.forEach((exp) => {
        fullText += `• ${exp.improved}\n`;
      });
      fullText += `\n`;
    }

    if (data.projects?.length) {
      fullText += `--- KEY PROJECTS ---\n`;
      data.projects.forEach((proj) => {
        fullText += `• ${proj.improved}\n`;
      });
      fullText += `\n`;
    }

    if (data.skills?.improvedPresentation) {
      fullText += `--- TECHNICAL SKILLS ---\n${data.skills.improvedPresentation}\n\n`;
    } else if (data.skills?.current?.length) {
      fullText += `--- TECHNICAL SKILLS ---\n${data.skills.current.join(', ')}\n\n`;
    }

    if (data.achievements?.length) {
      fullText += `--- ACHIEVEMENTS ---\n`;
      data.achievements.forEach((ach) => {
        fullText += `• ${ach.improved}\n`;
      });
      fullText += `\n`;
    }

    handleCopy(fullText, 'copy-all');
  };

  return (
    <div className="p-6 sm:p-10 max-w-5xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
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
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-600 flex items-center justify-center text-white shadow-md">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-100">AI Resume Improvement</h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Factual, RAG-grounded improvements for your summary, experience, projects, and categorized skills.
            </p>
          </div>
        </div>

        <button
          onClick={() => navigate('/analysis-history')}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-300 hover:text-white text-xs font-semibold border border-slate-800 px-4 py-2.5 transition-all shadow-md cursor-pointer self-start sm:self-auto"
        >
          <BarChart3 className="h-4 w-4 text-indigo-400" />
          <span>Analysis History</span>
        </button>
      </div>

      {/* Resume Selection & Trigger Card */}
      <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/50 space-y-6 shadow-xl relative overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-indigo-400" />
              <span>Select Resume to Improve</span>
            </label>
            <select
              value={selectedResumeId}
              onChange={(e) => {
                setSelectedResumeId(e.target.value);
                setImprovementResult(null);
              }}
              disabled={isLoadingResumes || improveMutation.isPending}
              className="w-full px-4 py-3 bg-slate-900/90 border border-slate-800 rounded-2xl text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-all cursor-pointer disabled:opacity-50"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.originalFileName})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
              <span>Target Role / Position (Optional)</span>
            </label>
            <input
              type="text"
              value={targetJobTitle}
              onChange={(e) => setTargetJobTitle(e.target.value)}
              placeholder="e.g. Senior Full Stack Engineer, Cloud Architect"
              disabled={improveMutation.isPending}
              className="w-full px-4 py-3 bg-slate-900/90 border border-slate-800 rounded-2xl text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-all placeholder:text-slate-600 disabled:opacity-50"
            />
          </div>
        </div>

        {selectedResume && (
          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs border-t border-slate-900">
            <span className="text-slate-400">Context Loaded:</span>
            {atsAnalysis ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 rounded-full font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" />
                ATS Score: {atsAnalysis.atsScore}/100
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900 text-slate-400 rounded-full">
                ATS Analysis: Ready
              </span>
            )}

            {latestJobMatch && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-full font-medium">
                <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
                Job Match: {latestJobMatch.matchPercentage}% ({latestJobMatch.jobTitle || 'Target Role'})
              </span>
            )}

            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-900/80 border border-slate-800 text-slate-400 rounded-full ml-auto">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Strict Factual Mode (No Fabricated Skills)
            </span>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            onClick={() => improveMutation.mutate(undefined)}
            disabled={!selectedResumeId || improveMutation.isPending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:via-indigo-500 hover:to-blue-500 text-white font-bold px-8 py-3.5 shadow-xl transition-all cursor-pointer disabled:opacity-50 text-sm"
          >
            {improveMutation.isPending ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin text-white" />
                <span>Retrieving RAG context & improving...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-purple-200" />
                <span>Generate AI Resume Improvements</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Loading State */}
      {improveMutation.isPending && (
        <div className="border border-purple-500/20 rounded-3xl p-12 bg-gradient-to-br from-purple-950/20 to-slate-950 flex flex-col items-center justify-center space-y-4 text-center">
          <div className="relative">
            <div className="h-16 w-16 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="h-6 w-6 text-purple-400 animate-pulse" />
            </div>
          </div>
          <h3 className="text-lg font-bold text-slate-100">AI is refining your resume...</h3>
          <p className="text-xs text-slate-400 max-w-md">
            Querying ChromaDB vector chunks, strengthening action verbs, organizing technical skills, and preserving all factual history.
          </p>
        </div>
      )}

      {/* RESULTS DISPLAY */}
      {improvementResult && !improveMutation.isPending && (
        <div className="space-y-8 animate-in fade-in duration-300">
          {/* Top Results Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-900 pb-4 gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Check className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-100">Improved Resume Recommendations</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                  <span>Target: {improvementResult.targetJobTitle || 'Software Professional'}</span>
                  <span>•</span>
                  <span className="text-purple-400 font-semibold">
                    Engine: {improvementResult.improvementData.providerUsed || 'rag-nlp-engine'}
                  </span>
                  {improvementResult.improvementData.ragChunksUsed !== undefined && (
                    <span className="inline-flex items-center gap-1 text-cyan-400">
                      <Layers className="h-3 w-3" />
                      {improvementResult.improvementData.ragChunksUsed} RAG chunks
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleRegenerate('all')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-300 hover:text-white text-xs font-semibold border border-purple-500/30 px-3.5 py-2.5 transition-all cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Regenerate All</span>
              </button>
              <button
                onClick={handleCopyAll}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-200 hover:text-white text-xs font-semibold border border-slate-800 px-3.5 py-2.5 transition-all cursor-pointer"
              >
                {copiedKey === 'copy-all' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-400">All Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-indigo-400" />
                    <span>Copy All</span>
                  </>
                )}
              </button>
              <button
                onClick={handleExportPDF}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold px-4 py-2.5 shadow-md transition-all cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>

          {/* OVERALL STRATEGIC SUGGESTIONS */}
          {improvementResult.improvementData.overallSuggestions?.length > 0 && (
            <div className="border border-indigo-500/30 rounded-3xl p-6 bg-gradient-to-br from-indigo-950/20 via-slate-950/60 to-slate-950 space-y-4 shadow-xl">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                  <Lightbulb className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-slate-100">Overall Strategic Suggestions</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {improvementResult.improvementData.overallSuggestions.map((sugg, idx) => (
                  <div key={idx} className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-900/60 border border-slate-850">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[10px] font-bold text-indigo-300 mt-0.5">
                      {idx + 1}
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">{sugg}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 1: PROFESSIONAL SUMMARY */}
          {improvementResult.improvementData.summary && (
            <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-5 shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center text-xs font-bold">
                    01
                  </div>
                  <h3 className="text-base font-bold text-slate-100">Professional Summary</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRegenerate('summary')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Regenerate</span>
                  </button>
                  <button
                    onClick={() => handleCopy(improvementResult.improvementData.summary.improved, 'summary')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                  >
                    {copiedKey === 'summary' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy Improved</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2 p-5 rounded-2xl bg-slate-900/40 border border-slate-900">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Original Summary</span>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {improvementResult.improvementData.summary.current || 'No summary section detected in original resume.'}
                  </p>
                </div>

                <div className="space-y-2 p-5 rounded-2xl bg-gradient-to-br from-indigo-950/20 to-slate-900/80 border border-indigo-500/30">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Improved Summary
                  </span>
                  <p className="text-xs text-slate-100 leading-relaxed font-medium">
                    {improvementResult.improvementData.summary.improved}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: WORK EXPERIENCE */}
          <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-5 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-xs font-bold">
                  02
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100">Work Experience</h3>
                  <p className="text-[11px] text-slate-400">Original vs. action-verb & impact-framed rewrites</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleRegenerate('experience')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Regenerate</span>
                </button>
                {improvementResult.improvementData.experience?.length > 0 && (
                  <button
                    onClick={() => {
                      const text = improvementResult.improvementData.experience.map((e) => `• ${e.improved}`).join('\n');
                      handleCopy(text, 'exp-all');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                  >
                    {copiedKey === 'exp-all' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied All</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy All</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {!improvementResult.improvementData.experience?.length ? (
              <p className="text-xs text-slate-400 italic">
                No explicit Work Experience bullets were detected in this resume. To preserve factual accuracy, no placeholder experience was invented.
              </p>
            ) : (
              <div className="space-y-4">
                {improvementResult.improvementData.experience.map((item, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-900/40 border border-slate-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Bullet #{idx + 1}
                      </span>
                      <button
                        onClick={() => handleCopy(item.improved, `exp-${idx}`)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedKey === `exp-${idx}` ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <Check className="h-3 w-3" /> Copied
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <Copy className="h-3 w-3" /> Copy
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-900 text-xs text-slate-400">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Original:</span>
                        {item.current}
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-950/10 border border-emerald-500/20 text-xs text-slate-200 font-medium">
                        <span className="text-[10px] uppercase font-bold text-emerald-400 block mb-1 flex items-center gap-1">
                          <Sparkles className="h-3 w-3" /> Improved:
                        </span>
                        {item.improved}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION 3: KEY PROJECTS */}
          <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-5 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center text-xs font-bold">
                  03
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100">Project Descriptions</h3>
                  <p className="text-[11px] text-slate-400">Enhanced technical clarity and architecture framing</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleRegenerate('projects')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Regenerate</span>
                </button>
                {improvementResult.improvementData.projects?.length > 0 && (
                  <button
                    onClick={() => {
                      const text = improvementResult.improvementData.projects.map((p) => `• ${p.improved}`).join('\n');
                      handleCopy(text, 'proj-all');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                  >
                    {copiedKey === 'proj-all' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied All</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy All</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {!improvementResult.improvementData.projects?.length ? (
              <p className="text-xs text-slate-400 italic">
                No explicit Projects section bullets were detected in this resume. No placeholder projects were fabricated.
              </p>
            ) : (
              <div className="space-y-4">
                {improvementResult.improvementData.projects.map((item, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-900/40 border border-slate-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Project Bullet #{idx + 1}
                      </span>
                      <button
                        onClick={() => handleCopy(item.improved, `proj-${idx}`)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedKey === `proj-${idx}` ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <Check className="h-3 w-3" /> Copied
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <Copy className="h-3 w-3" /> Copy
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-900 text-xs text-slate-400">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Original:</span>
                        {item.current}
                      </div>
                      <div className="p-3 rounded-xl bg-indigo-950/10 border border-indigo-500/20 text-xs text-slate-200 font-medium">
                        <span className="text-[10px] uppercase font-bold text-indigo-400 block mb-1 flex items-center gap-1">
                          <Sparkles className="h-3 w-3" /> Improved:
                        </span>
                        {item.improved}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION 4: TECHNICAL SKILLS PRESENTATION */}
          {improvementResult.improvementData.skills && (
            <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-5 shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-teal-500/10 text-teal-400 flex items-center justify-center text-xs font-bold">
                    04
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100">Technical Skills Presentation</h3>
                    <p className="text-[11px] text-slate-400">Original extracted skills vs. ATS-categorized skills format</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRegenerate('skills')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Regenerate</span>
                  </button>
                  <button
                    onClick={() => {
                      const text =
                        improvementResult.improvementData.skills.improvedPresentation ||
                        improvementResult.improvementData.skills.current.join(', ');
                      handleCopy(text, 'skills-copy');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                  >
                    {copiedKey === 'skills-copy' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span className="text-emerald-400 font-semibold">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy Categorized Skills</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-900 space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Original Detected Skills ({improvementResult.improvementData.skills.current?.length || 0})
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {improvementResult.improvementData.skills.current?.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-xl bg-slate-950 border border-slate-800 text-xs font-medium text-slate-300"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-teal-950/10 border border-teal-500/20 space-y-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400 flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Improved Categorized Presentation
                  </span>
                  {improvementResult.improvementData.skills.recommendedCategories?.length ? (
                    <div className="space-y-2">
                      {improvementResult.improvementData.skills.recommendedCategories.map((cat, idx) => (
                        <div key={idx} className="text-xs">
                          <span className="font-bold text-slate-200">{cat.category}: </span>
                          <span className="text-slate-300">{cat.skills.join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300 whitespace-pre-line">
                      {improvementResult.improvementData.skills.improvedPresentation || 'No skills categorized.'}
                    </p>
                  )}
                </div>
              </div>

              {improvementResult.improvementData.skills.suggestions?.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-900">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400 flex items-center gap-1">
                    <Lightbulb className="h-3 w-3" /> Organization Recommendations
                  </span>
                  <div className="space-y-2 pt-1">
                    {improvementResult.improvementData.skills.suggestions.map((sug, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-300 p-2.5 rounded-xl bg-slate-900/50 border border-slate-850">
                        <ChevronRight className="h-3.5 w-3.5 text-teal-400 shrink-0 mt-0.5" />
                        <span>{sug}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: ACHIEVEMENTS */}
          {improvementResult.improvementData.achievements?.length > 0 && (
            <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-5 shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-900 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center text-xs font-bold">
                    05
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100">Achievements</h3>
                    <p className="text-[11px] text-slate-400">Reframing accomplishments with clear impact</p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    const text = improvementResult.improvementData.achievements.map((a) => `• ${a.improved}`).join('\n');
                    handleCopy(text, 'ach-all');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs border border-slate-800 transition-all cursor-pointer"
                >
                  {copiedKey === 'ach-all' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-400 font-semibold">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Achievements</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-4">
                {improvementResult.improvementData.achievements.map((item, idx) => (
                  <div key={idx} className="p-4 rounded-2xl bg-slate-900/40 border border-slate-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Achievement #{idx + 1}
                      </span>
                      <button
                        onClick={() => handleCopy(item.improved, `ach-${idx}`)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedKey === `ach-${idx}` ? (
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <Check className="h-3 w-3" /> Copied
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <Copy className="h-3 w-3" /> Copy
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-900 text-xs text-slate-400">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Original:</span>
                        {item.current}
                      </div>
                      <div className="p-3 rounded-xl bg-amber-950/10 border border-amber-500/20 text-xs text-slate-200 font-medium">
                        <span className="text-[10px] uppercase font-bold text-amber-400 block mb-1 flex items-center gap-1">
                          <Sparkles className="h-3 w-3" /> Improved:
                        </span>
                        {item.improved}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ResumeImprovementPage;
