import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  FileText, Calendar, Trash2, ArrowLeft, RefreshCw,
  ExternalLink, BarChart3, AlertCircle, Briefcase, Sparkles, Mic, Download
} from 'lucide-react';
import api from '../lib/axios';

interface AnalysisHistoryItem {
  id: string;
  resumeId: string;
  atsScore: number;
  createdAt: string;
  resume: {
    title: string;
    originalFileName: string;
  };
}

interface JobMatchHistoryItem {
  id: string;
  resumeId: string;
  jobTitle?: string;
  matchPercentage: number;
  matchedSkills: string[];
  missingSkills: string[];
  createdAt: string;
  resume?: {
    title: string;
    originalFileName: string;
  };
}

interface AIImprovementHistoryItem {
  id: string;
  resumeId: string;
  targetJobTitle?: string;
  improvementData: any;
  createdAt: string;
  resume?: {
    title: string;
    originalFileName: string;
  };
  jobMatch?: {
    id: string;
    jobTitle?: string;
    matchPercentage?: number;
  };
}

interface InterviewHistoryItem {
  id: string;
  resumeId: string;
  targetJobTitle?: string;
  interviewType: 'TECHNICAL' | 'HR' | 'PROJECT_BASED';
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  status: 'IN_PROGRESS' | 'COMPLETED';
  overallScore?: number | null;
  totalQuestions: number;
  createdAt: string;
  resume?: {
    title: string;
    originalFileName: string;
  };
  questions?: { id: string; score?: number | null; userAnswer?: string | null }[];
}

type HistoryTab = 'ats' | 'jobMatch' | 'aiImprovement' | 'interview';

export const AnalysisHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<HistoryTab>('ats');

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; type: HistoryTab } | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const { data: analyses, isLoading: isAtsLoading, error: atsError, refetch: refetchAts } = useQuery({
    queryKey: ['analysis-history'],
    queryFn: async () => {
      const response = await api.get('/analysis/history');
      return response.data.analyses as AnalysisHistoryItem[];
    }
  });

  const { data: jobMatches, isLoading: isJmLoading, error: jmError, refetch: refetchJm } = useQuery({
    queryKey: ['job-match-history'],
    queryFn: async () => {
      const response = await api.get('/job-match/history');
      return response.data.matches as JobMatchHistoryItem[];
    }
  });

  const { data: improvements, isLoading: isAiLoading, error: aiError, refetch: refetchAi } = useQuery({
    queryKey: ['ai-improvement-history'],
    queryFn: async () => {
      const response = await api.get('/resume-improvement/history');
      return response.data.improvements as AIImprovementHistoryItem[];
    }
  });

  const { data: interviews, isLoading: isIvLoading, error: ivError, refetch: refetchIv } = useQuery({
    queryKey: ['interview-history'],
    queryFn: async () => {
      const response = await api.get('/interview/history');
      return response.data.sessions as InterviewHistoryItem[];
    }
  });

  const deleteAtsMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/analysis/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analysis-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('ATS analysis report deleted');
      setShowDeleteModal(false);
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to delete report')
  });

  const deleteJmMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/job-match/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['job-match-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Job match report deleted');
      setShowDeleteModal(false);
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to delete job match report')
  });

  const deleteAiMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/resume-improvement/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-improvement-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('AI Improvement report deleted');
      setShowDeleteModal(false);
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to delete improvement report')
  });

  const deleteIvMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/interview/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Mock interview session deleted');
      setShowDeleteModal(false);
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to delete interview session')
  });

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'ats') deleteAtsMutation.mutate(deleteTarget.id);
    else if (deleteTarget.type === 'jobMatch') deleteJmMutation.mutate(deleteTarget.id);
    else if (deleteTarget.type === 'aiImprovement') deleteAiMutation.mutate(deleteTarget.id);
    else deleteIvMutation.mutate(deleteTarget.id);
  };

  const openDeleteModal = (id: string, type: HistoryTab) => {
    setDeleteTarget({ id, type });
    setShowDeleteModal(true);
  };

  const handleDownloadPdf = async (url: string, filename: string) => {
    const toastId = toast.loading('Generating PDF report...');
    try {
      const res = await api.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('PDF downloaded!', { id: toastId });
    } catch {
      toast.error('Failed to export PDF.', { id: toastId });
    }
  };

  return (
    <div className="p-6 sm:p-10 max-w-6xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between border-b border-slate-900 pb-5 gap-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/my-resumes')}
            className="p-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:text-white rounded-xl text-slate-400 transition-all flex items-center justify-center cursor-pointer"
            title="Back to resumes"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">Analysis & Interview History</h1>
            <p className="text-sm text-slate-400 mt-1">
              View, export PDF reports, and manage past ATS analyses, job matches, AI improvements, and mock interviews.
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex flex-wrap p-1 bg-slate-900/70 border border-slate-800 rounded-2xl gap-1">
          <button
            onClick={() => setActiveTab('ats')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'ats' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>ATS</span>
            {analyses && (
              <span className={`px-1.5 rounded-md text-[10px] ${activeTab === 'ats' ? 'bg-blue-700' : 'bg-slate-800'}`}>
                {analyses.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('jobMatch')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'jobMatch' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Job Matches</span>
            {jobMatches && (
              <span className={`px-1.5 rounded-md text-[10px] ${activeTab === 'jobMatch' ? 'bg-emerald-700' : 'bg-slate-800'}`}>
                {jobMatches.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('aiImprovement')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'aiImprovement' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Improvements</span>
            {improvements && (
              <span className={`px-1.5 rounded-md text-[10px] ${activeTab === 'aiImprovement' ? 'bg-purple-700' : 'bg-slate-800'}`}>
                {improvements.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('interview')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'interview' ? 'bg-pink-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>Mock Interviews</span>
            {interviews && (
              <span className={`px-1.5 rounded-md text-[10px] ${activeTab === 'interview' ? 'bg-pink-700' : 'bg-slate-800'}`}>
                {interviews.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: ATS History */}
      {activeTab === 'ats' && (
        <>
          {isAtsLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <RefreshCw className="h-8 w-8 text-blue-500 animate-spin" />
              <p className="text-sm text-slate-400">Loading ATS analysis history...</p>
            </div>
          ) : atsError ? (
            <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-10 text-center space-y-4">
              <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
              <p className="text-xs text-slate-400">Could not fetch ATS history.</p>
              <button onClick={() => refetchAts()} className="px-4 py-2 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-lg">
                Retry
              </button>
            </div>
          ) : !analyses || analyses.length === 0 ? (
            <div className="border border-dashed border-slate-800 rounded-3xl p-16 text-center space-y-4 bg-slate-950/10">
              <BarChart3 className="h-8 w-8 text-slate-500 mx-auto" />
              <h3 className="text-lg font-bold text-slate-200">No ATS reports archived</h3>
              <button
                onClick={() => navigate('/my-resumes')}
                className="px-5 py-2.5 rounded-xl bg-blue-600/10 border border-blue-500/20 text-blue-400 text-sm font-semibold cursor-pointer"
              >
                Go to My Resumes
              </button>
            </div>
          ) : (
            <div className="border border-slate-900/80 rounded-3xl overflow-hidden bg-slate-950/20">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-900 text-[10px] text-slate-500 font-bold uppercase tracking-wider bg-slate-950/40">
                      <th className="py-4 px-6">Resume Name</th>
                      <th className="py-4 px-6 text-center">ATS Score</th>
                      <th className="py-4 px-6">Analysis Date</th>
                      <th className="py-4 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/60 text-slate-300 text-xs font-semibold">
                    {analyses.map((item) => {
                      const score = item.atsScore;
                      let scorePillColor = 'bg-rose-500/10 text-rose-400 border-rose-500/20';
                      if (score >= 85) scorePillColor = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
                      else if (score >= 70) scorePillColor = 'bg-blue-500/10 text-blue-400 border-blue-500/20';
                      else if (score >= 50) scorePillColor = 'bg-amber-500/10 text-amber-400 border-amber-500/20';

                      return (
                        <tr key={item.id} className="hover:bg-slate-950/30 transition-all">
                          <td className="py-4 px-6">
                            <div className="flex items-center space-x-3">
                              <div className="h-9 w-9 rounded-lg bg-blue-500/5 border border-blue-500/10 flex items-center justify-center text-blue-400 shrink-0">
                                <FileText className="h-4.5 w-4.5" />
                              </div>
                              <span className="truncate max-w-xs text-slate-200">
                                {item.resume?.title || 'Resume Document'}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className={`inline-block px-2.5 py-0.5 border rounded-full text-xs font-extrabold ${scorePillColor}`}>
                              {score}/100
                            </span>
                          </td>
                          <td className="py-4 px-6 text-slate-400">
                            <div className="flex items-center space-x-2">
                              <Calendar className="h-4 w-4 text-slate-600" />
                              <span>{new Date(item.createdAt).toLocaleString()}</span>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              <button
                                onClick={() => navigate(`/resume-analysis/${item.id}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-800 bg-slate-900/60 hover:bg-slate-900 rounded-lg text-slate-300 hover:text-white cursor-pointer"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>View</span>
                              </button>
                              <button
                                onClick={() =>
                                  handleDownloadPdf(
                                    `/analysis/${item.id}/export`,
                                    `ATS_Report_${(item.resume?.title || 'Resume').replace(/\.pdf$/i, '')}.pdf`
                                  )
                                }
                                className="inline-flex items-center justify-center p-1.5 border border-slate-800 bg-slate-900/60 hover:bg-slate-900 rounded-lg text-blue-400 hover:text-blue-300 cursor-pointer"
                                title="Download PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => openDeleteModal(item.id, 'ats')}
                                className="inline-flex items-center justify-center p-1.5 border border-slate-800 hover:border-rose-500/30 bg-slate-900/60 hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                                title="Delete Report"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: Job Match History */}
      {activeTab === 'jobMatch' && (
        <>
          {isJmLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <RefreshCw className="h-8 w-8 text-emerald-500 animate-spin" />
              <p className="text-sm text-slate-400">Loading job match history...</p>
            </div>
          ) : jmError ? (
            <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-10 text-center space-y-4">
              <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
              <button onClick={() => refetchJm()} className="px-4 py-2 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-lg">
                Retry
              </button>
            </div>
          ) : !jobMatches || jobMatches.length === 0 ? (
            <div className="border border-dashed border-slate-800 rounded-3xl p-16 text-center space-y-4 bg-slate-950/10">
              <Briefcase className="h-8 w-8 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-bold text-slate-200">No Job Matches Yet</h3>
              <button
                onClick={() => navigate('/job-match')}
                className="px-5 py-2.5 rounded-xl bg-emerald-600/10 border border-emerald-500/20 text-emerald-400 text-sm font-semibold cursor-pointer"
              >
                Run Job Match
              </button>
            </div>
          ) : (
            <div className="border border-slate-900/80 rounded-3xl overflow-hidden bg-slate-950/20">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-900 text-[10px] text-slate-500 font-bold uppercase tracking-wider bg-slate-950/40">
                      <th className="py-4 px-6">Resume Name</th>
                      <th className="py-4 px-6">Target Role</th>
                      <th className="py-4 px-6 text-center">Match %</th>
                      <th className="py-4 px-6">Date</th>
                      <th className="py-4 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/60 text-slate-300 text-xs font-semibold">
                    {jobMatches.map((item) => {
                      const score = item.matchPercentage;
                      let scorePill = 'bg-rose-500/10 text-rose-400 border-rose-500/20';
                      if (score >= 80) scorePill = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
                      else if (score >= 65) scorePill = 'bg-blue-500/10 text-blue-400 border-blue-500/20';
                      else if (score >= 50) scorePill = 'bg-amber-500/10 text-amber-400 border-amber-500/20';

                      return (
                        <tr key={item.id} className="hover:bg-slate-950/30 transition-all">
                          <td className="py-4 px-6 text-slate-200">{item.resume?.title || 'Resume Document'}</td>
                          <td className="py-4 px-6 text-slate-300">{item.jobTitle || 'Target Position'}</td>
                          <td className="py-4 px-6 text-center">
                            <span className={`inline-block px-2.5 py-0.5 border rounded-full text-xs font-extrabold ${scorePill}`}>
                              {score}%
                            </span>
                          </td>
                          <td className="py-4 px-6 text-slate-400">{new Date(item.createdAt).toLocaleDateString()}</td>
                          <td className="py-4 px-6 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              <button
                                onClick={() => navigate(`/job-match?historyId=${item.id}`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-800 bg-slate-900/60 hover:bg-slate-900 rounded-lg text-slate-300 hover:text-white cursor-pointer"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>View</span>
                              </button>
                              <button
                                onClick={() =>
                                  handleDownloadPdf(
                                    `/job-match/${item.id}/export`,
                                    `Job_Match_${(item.jobTitle || 'Report').replace(/[^a-z0-9_-]/gi, '_')}.pdf`
                                  )
                                }
                                className="inline-flex items-center justify-center p-1.5 border border-slate-800 bg-slate-900/60 hover:bg-slate-900 rounded-lg text-emerald-400 cursor-pointer"
                                title="Download PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => openDeleteModal(item.id, 'jobMatch')}
                                className="inline-flex items-center justify-center p-1.5 border border-slate-800 hover:border-rose-500/30 bg-slate-900/60 hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                                title="Delete Record"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 3: AI Improvements */}
      {activeTab === 'aiImprovement' && (
        <>
          {isAiLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <RefreshCw className="h-8 w-8 text-purple-500 animate-spin" />
              <p className="text-sm text-slate-400">Loading AI resume improvements...</p>
            </div>
          ) : aiError ? (
            <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-10 text-center space-y-4">
              <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
              <button onClick={() => refetchAi()} className="px-4 py-2 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-lg">
                Retry
              </button>
            </div>
          ) : !improvements || improvements.length === 0 ? (
            <div className="border border-dashed border-slate-800 rounded-3xl p-16 text-center space-y-4 bg-slate-950/10">
              <Sparkles className="h-8 w-8 text-purple-400 mx-auto" />
              <h3 className="text-lg font-bold text-slate-200">No AI Improvements archived</h3>
              <button
                onClick={() => navigate('/resume-improvement')}
                className="px-5 py-2.5 rounded-xl bg-purple-600/20 border border-purple-500/30 text-purple-300 text-sm font-semibold cursor-pointer"
              >
                Go to AI Resume Improvement
              </button>
            </div>
          ) : (
            <div className="border border-slate-900/80 rounded-3xl overflow-hidden bg-slate-950/20">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-900 bg-slate-900/40 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-6">Document Profile</th>
                      <th className="py-3.5 px-6">Target Role</th>
                      <th className="py-3.5 px-6">Generated Date</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/60 text-xs">
                    {improvements.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-900/20 transition-colors">
                        <td className="py-4 px-6 font-semibold text-slate-200">
                          {item.resume?.title || 'Resume Profile'}
                        </td>
                        <td className="py-4 px-6 text-slate-300">
                          {item.targetJobTitle || 'General Position'}
                        </td>
                        <td className="py-4 px-6 text-slate-400">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={() => navigate(`/resume-improvement?resumeId=${item.resumeId}&improvementId=${item.id}`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-purple-500/30 bg-purple-950/20 hover:bg-purple-900/30 rounded-lg text-purple-300 hover:text-white cursor-pointer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>View & Copy</span>
                            </button>
                            <button
                              onClick={() =>
                                handleDownloadPdf(
                                  `/resume-improvement/${item.id}/export`,
                                  `Resume_Improvements_${(item.resume?.title || 'Resume').replace(/\.pdf$/i, '')}.pdf`
                                )
                              }
                              className="inline-flex items-center justify-center p-1.5 border border-slate-800 bg-slate-900/60 hover:bg-slate-900 rounded-lg text-purple-400 cursor-pointer"
                              title="Download PDF"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => openDeleteModal(item.id, 'aiImprovement')}
                              className="inline-flex items-center justify-center p-1.5 border border-slate-800 hover:border-rose-500/30 bg-slate-900/60 hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Delete Record"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 4: Mock Interviews */}
      {activeTab === 'interview' && (
        <>
          {isIvLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <RefreshCw className="h-8 w-8 text-pink-500 animate-spin" />
              <p className="text-sm text-slate-400">Loading mock interview history...</p>
            </div>
          ) : ivError ? (
            <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-10 text-center space-y-4">
              <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
              <button onClick={() => refetchIv()} className="px-4 py-2 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-lg">
                Retry
              </button>
            </div>
          ) : !interviews || interviews.length === 0 ? (
            <div className="border border-dashed border-slate-800 rounded-3xl p-16 text-center space-y-4 bg-slate-950/10">
              <Mic className="h-8 w-8 text-pink-400 mx-auto" />
              <h3 className="text-lg font-bold text-slate-200">No Mock Interviews Recorded</h3>
              <button
                onClick={() => navigate('/mock-interview')}
                className="px-5 py-2.5 rounded-xl bg-pink-600/20 border border-pink-500/30 text-pink-300 text-sm font-semibold cursor-pointer"
              >
                Start Mock Interview
              </button>
            </div>
          ) : (
            <div className="border border-slate-900/80 rounded-3xl overflow-hidden bg-slate-950/20">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-900 bg-slate-900/40 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-6">Target Role & Resume</th>
                      <th className="py-3.5 px-6">Type & Difficulty</th>
                      <th className="py-3.5 px-6 text-center">Score</th>
                      <th className="py-3.5 px-6">Date</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/60 text-xs">
                    {interviews.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-900/20 transition-colors">
                        <td className="py-4 px-6">
                          <p className="font-semibold text-slate-200">{item.targetJobTitle || 'Software Role'}</p>
                          <p className="text-[10px] text-slate-500">{item.resume?.title}</p>
                        </td>
                        <td className="py-4 px-6">
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-semibold mr-1.5">
                            {item.interviewType}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                            {item.difficulty}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 border rounded-full text-xs font-extrabold ${
                              item.status === 'COMPLETED'
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                            }`}
                          >
                            {item.status === 'COMPLETED' ? `${item.overallScore ?? 0}/100` : 'In Progress'}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={() => navigate(`/mock-interview?sessionId=${item.id}`)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-pink-500/30 bg-pink-950/20 hover:bg-pink-900/30 rounded-lg text-pink-300 hover:text-white cursor-pointer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>{item.status === 'COMPLETED' ? 'View Report' : 'Continue'}</span>
                            </button>
                            <button
                              onClick={() =>
                                handleDownloadPdf(
                                  `/interview/${item.id}/export`,
                                  `Interview_Report_${(item.targetJobTitle || 'Session').replace(/[^a-z0-9_-]/gi, '_')}.pdf`
                                )
                              }
                              className="inline-flex items-center justify-center p-1.5 border border-slate-800 bg-slate-900/60 hover:bg-slate-900 rounded-lg text-pink-400 cursor-pointer"
                              title="Download PDF"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => openDeleteModal(item.id, 'interview')}
                              className="inline-flex items-center justify-center p-1.5 border border-slate-800 hover:border-rose-500/30 bg-slate-900/60 hover:bg-rose-500/10 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Delete Session"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-[#0B0F19] border border-slate-900 w-full max-w-sm rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start space-x-3.5 text-slate-200">
              <div className="h-10 w-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">
                  Delete {deleteTarget.type === 'ats' ? 'ATS Report' : deleteTarget.type === 'jobMatch' ? 'Job Match' : deleteTarget.type === 'aiImprovement' ? 'AI Improvement' : 'Mock Interview'}?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This permanently removes this record from PostgreSQL. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-900/60">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2.5 bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={
                  deleteAtsMutation.isPending ||
                  deleteJmMutation.isPending ||
                  deleteAiMutation.isPending ||
                  deleteIvMutation.isPending
                }
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer"
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalysisHistoryPage;
