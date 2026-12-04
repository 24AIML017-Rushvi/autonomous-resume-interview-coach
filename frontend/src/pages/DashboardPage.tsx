import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  FileUp, FileText, CheckCircle2, Clock, Trash2, Edit3,
  AlertCircle, Calendar, HardDrive, Download, Eye, RefreshCw,
  BarChart3, Briefcase, Sparkles, Mic, TrendingUp, AlertTriangle, ArrowRight
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import api from '../lib/axios';

interface Resume {
  id: string;
  title: string;
  originalFileName: string;
  storedFileName: string;
  fileSize: number;
  mimeType: string;
  status: string;
  createdAt: string;
}

interface DashboardSummary {
  stats: {
    totalResumes: number;
    totalAnalyses: number;
    latestAtsScore: number | null;
    latestAtsClassification: string | null;
    totalJobMatches: number;
    latestJobMatchPercentage: number | null;
    latestJobTitle: string | null;
    totalImprovements: number;
    totalInterviews: number;
    completedInterviews: number;
    averageInterviewScore: number | null;
    latestInterviewScore: number | null;
  };
  activeResume: Resume | null;
  missingSkills: { skill: string; frequency: number }[];
  charts: {
    atsTrend: { label: string; atsScore: number; keywordCoverage: number; title: string }[];
    jobMatchTrend: { label: string; matchPercentage: number; semanticScore: number; role: string }[];
    interviewTrend: { label: string; score: number; type: string; role: string }[];
  };
  recentActivities: {
    id: string;
    type: 'resume' | 'ats' | 'jobMatch' | 'improvement' | 'interview';
    title: string;
    description: string;
    link: string;
    timestamp: string;
  }[];
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isRenaming, setIsRenaming] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const { data: dashboard, isLoading, error } = useQuery<DashboardSummary>({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      const response = await api.get('/dashboard/summary');
      return response.data as DashboardSummary;
    }
  });

  const activeResume = dashboard?.activeResume || null;
  const stats = dashboard?.stats;

  const renameMutation = useMutation({
    mutationFn: async ({ id, title }: { id: string; title: string }) => {
      const response = await api.put(`/resume/${id}`, { title });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Resume renamed successfully');
      setIsRenaming(false);
      setRenameTitle('');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to rename resume');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/resume/${id}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Resume deleted successfully');
      setShowDeleteModal(false);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to delete resume');
    }
  });

  const handleDownload = async () => {
    if (!activeResume) return;
    try {
      toast.loading('Downloading file...', { id: 'download-toast' });
      const response = await api.get(`/resume/${activeResume.id}/file`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', activeResume.originalFileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('Download complete', { id: 'download-toast' });
    } catch {
      toast.error('Download failure', { id: 'download-toast' });
    }
  };

  const executeRename = () => {
    if (!activeResume || !renameTitle.trim()) return;
    renameMutation.mutate({ id: activeResume.id, title: renameTitle });
  };

  const currentDate = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const quickActions = [
    {
      title: 'Upload Resume',
      desc: 'Add & parse PDF',
      icon: FileUp,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10 border-blue-500/20',
      onClick: () => navigate('/upload-resume')
    },
    {
      title: 'ATS Analysis',
      desc: activeResume ? 'Score latest resume' : 'View resumes',
      icon: BarChart3,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10 border-indigo-500/20',
      onClick: () => (activeResume ? navigate(`/resume-analysis/${activeResume.id}`) : navigate('/my-resumes'))
    },
    {
      title: 'Job Match',
      desc: 'Semantic JD check',
      icon: Briefcase,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20',
      onClick: () => navigate('/job-match')
    },
    {
      title: 'AI Resume Improve',
      desc: 'Refine bullets & summary',
      icon: Sparkles,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10 border-purple-500/20',
      onClick: () => navigate('/resume-improvement')
    },
    {
      title: 'Mock Interview',
      desc: 'Practice with AI coach',
      icon: Mic,
      color: 'text-pink-400',
      bg: 'bg-pink-500/10 border-pink-500/20',
      onClick: () => navigate('/mock-interview')
    }
  ];

  return (
    <div className="p-6 sm:p-10 max-w-6xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-900 pb-5 gap-3">
        <div>
          <div className="flex items-center space-x-2 text-xs font-medium text-slate-500">
            <span>Workspace</span>
            <span>/</span>
            <span className="text-slate-300">Dashboard</span>
          </div>
          <h1 className="text-2xl font-bold mt-1 text-slate-100">
            Welcome back, {user?.fullName || 'User'}
          </h1>
        </div>
        <div className="flex items-center space-x-2 text-xs text-slate-400 font-medium">
          <Calendar className="h-4 w-4 text-slate-500" />
          <span>{currentDate}</span>
        </div>
      </div>

      {/* Real Database-Driven KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-slate-900 bg-slate-950/50 p-5 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Analyses</span>
            <div className="h-8 w-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <BarChart3 className="h-4 w-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-white">
            {isLoading ? '—' : stats?.totalAnalyses ?? 0}
          </p>
          <p className="text-[11px] text-slate-500">
            Across {stats?.totalResumes ?? 0} uploaded resume(s)
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-3xl border border-slate-900 bg-slate-950/50 p-5 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Latest ATS Score</span>
            <div className="h-8 w-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-indigo-400">
            {isLoading ? '—' : stats?.latestAtsScore !== null && stats?.latestAtsScore !== undefined ? `${stats.latestAtsScore}/100` : 'N/A'}
          </p>
          <p className="text-[11px] text-slate-500">
            {stats?.latestAtsClassification || 'Run an ATS analysis to score'}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-3xl border border-slate-900 bg-slate-950/50 p-5 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Job Match %</span>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-emerald-400">
            {isLoading ? '—' : stats?.latestJobMatchPercentage !== null && stats?.latestJobMatchPercentage !== undefined ? `${stats.latestJobMatchPercentage}%` : 'N/A'}
          </p>
          <p className="text-[11px] text-slate-500 truncate">
            {stats?.latestJobTitle ? `${stats.latestJobTitle} (${stats.totalJobMatches} matches)` : 'Compare resume vs. JD'}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-3xl border border-slate-900 bg-slate-950/50 p-5 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Interview Avg</span>
            <div className="h-8 w-8 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400">
              <Mic className="h-4 w-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-pink-400">
            {isLoading ? '—' : stats?.averageInterviewScore !== null && stats?.averageInterviewScore !== undefined ? `${stats.averageInterviewScore}/100` : 'N/A'}
          </p>
          <p className="text-[11px] text-slate-500">
            {stats?.completedInterviews ?? 0} completed ({stats?.totalInterviews ?? 0} total)
          </p>
        </motion.div>
      </div>

      {/* Quick Actions */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-widest px-1">Quick Actions</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((act, idx) => {
            const Icon = act.icon;
            return (
              <button
                key={idx}
                onClick={act.onClick}
                className="p-4 rounded-2xl border border-slate-900 bg-slate-950/40 hover:bg-slate-900/70 hover:border-slate-800 text-left space-y-2.5 transition-all cursor-pointer group"
              >
                <div className={`h-9 w-9 rounded-xl border flex items-center justify-center ${act.bg}`}>
                  <Icon className={`h-4.5 w-4.5 ${act.color}`} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-200 group-hover:text-white flex items-center justify-between">
                    <span>{act.title}</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{act.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Progress Charts (Recharts) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">ATS Score Progress</h3>
            <span className="text-[10px] font-bold text-blue-400 uppercase">Database History</span>
          </div>
          {!dashboard?.charts?.atsTrend?.length ? (
            <div className="h-52 flex flex-col items-center justify-center text-center space-y-2">
              <BarChart3 className="h-7 w-7 text-slate-700" />
              <p className="text-xs text-slate-500">Run ATS analyses on your resumes to visualize progress over time.</p>
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboard.charts.atsTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="atsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748B" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                  />
                  <Area type="monotone" dataKey="atsScore" name="ATS Score" stroke="#3B82F6" strokeWidth={2.5} fill="url(#atsGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Mock Interview Performance</h3>
            <span className="text-[10px] font-bold text-pink-400 uppercase">Session Scores</span>
          </div>
          {!dashboard?.charts?.interviewTrend?.length ? (
            <div className="h-52 flex flex-col items-center justify-center text-center space-y-2">
              <Mic className="h-7 w-7 text-slate-700" />
              <p className="text-xs text-slate-500">Complete a mock interview session to track your performance.</p>
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard.charts.interviewTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748B" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                  />
                  <Bar dataKey="score" name="Interview Score" fill="#EC4899" radius={[6, 6, 0, 0]} barSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Missing Skills + Active Resume + DB Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Missing Skills Widget */}
          <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-900/60 pb-3">
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <span>Priority Missing Skills</span>
              </h3>
              <button
                onClick={() => navigate('/job-match')}
                className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
              >
                Analyze Job Match
              </button>
            </div>
            {!dashboard?.missingSkills?.length ? (
              <p className="text-xs text-slate-500">
                No missing skills logged yet. Run a Job Description Match or ATS Analysis to identify skill gaps.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {dashboard.missingSkills.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-semibold"
                  >
                    {item.skill}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Active Uploaded Resume Card */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-widest px-1">Latest Uploaded Resume</h3>
            {isLoading ? (
              <div className="border border-slate-900 rounded-3xl p-10 bg-slate-950/20 flex flex-col items-center justify-center min-h-[200px] space-y-3">
                <RefreshCw className="h-6 w-6 text-blue-500 animate-spin" />
                <p className="text-xs text-slate-500">Retrieving active profile...</p>
              </div>
            ) : error ? (
              <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-8 text-center min-h-[200px] flex flex-col items-center justify-center space-y-4">
                <AlertCircle className="h-8 w-8 text-red-500" />
                <p className="text-xs text-slate-400">Failed to load dashboard data from server.</p>
              </div>
            ) : !activeResume ? (
              <div className="border border-dashed border-slate-800 rounded-3xl p-8 bg-slate-950/20 text-center space-y-4 flex flex-col items-center justify-center min-h-[200px]">
                <div className="h-12 w-12 rounded-2xl bg-slate-900 flex items-center justify-center text-slate-600">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-300">No Resume Uploaded Yet</h4>
                  <p className="text-xs text-slate-500 mt-1">Upload a PDF resume to unlock ATS scoring, Job Matching, and Mock Interviews.</p>
                </div>
                <button
                  onClick={() => navigate('/upload-resume')}
                  className="text-xs font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1.5 cursor-pointer"
                >
                  Go to uploader <FileUp className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-900/60 pb-4">
                  <div className="flex items-center space-x-4 min-w-0">
                    <div className="h-12 w-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0 text-emerald-400">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-slate-200 truncate pr-4">{activeResume.title}</h4>
                      <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold mt-0.5 flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        {activeResume.status}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs text-slate-400 font-medium">
                  <div className="flex items-center space-x-2">
                    <Calendar className="h-4 w-4 text-slate-500" />
                    <span>{new Date(activeResume.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <HardDrive className="h-4 w-4 text-slate-500" />
                    <span>{(activeResume.fileSize / (1024 * 1024)).toFixed(2)} MB</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <button
                    onClick={() => navigate(`/resume/${activeResume.id}`)}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 rounded-xl text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Eye className="h-4 w-4 text-blue-400" />
                    <span>Preview</span>
                  </button>
                  <button
                    onClick={handleDownload}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 rounded-xl text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-emerald-400" />
                    <span>Download</span>
                  </button>
                  <button
                    onClick={() => {
                      setRenameTitle(activeResume.title);
                      setIsRenaming(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 rounded-xl text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Edit3 className="h-4 w-4 text-purple-400" />
                    <span>Rename</span>
                  </button>
                  <button
                    onClick={() => setShowDeleteModal(true)}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-slate-900/50 hover:bg-red-500/5 border border-slate-850 hover:border-red-500/20 rounded-xl text-xs font-semibold text-slate-300 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                    <span>Delete</span>
                  </button>
                </div>

                {isRenaming && (
                  <div className="flex items-center gap-2 p-3 bg-slate-950/30 border border-slate-850 rounded-xl mt-2">
                    <input
                      type="text"
                      value={renameTitle}
                      onChange={(e) => setRenameTitle(e.target.value)}
                      placeholder="Enter name"
                      className="flex-1 px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg focus:outline-none focus:border-blue-500 text-slate-200"
                    />
                    <button
                      onClick={executeRename}
                      disabled={renameMutation.isPending}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setIsRenaming(false)}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-lg text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: Real DB-Driven Recent Activities */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-widest px-1">Recent Activities</h3>
          <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-900/60">
              <h4 className="text-sm font-bold text-slate-200">Workspace Timeline</h4>
              <button
                onClick={() => navigate('/analysis-history')}
                className="text-[11px] font-semibold text-blue-400 hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>

            {!dashboard?.recentActivities?.length ? (
              <div className="text-center py-8 space-y-3">
                <Clock className="h-8 w-8 text-slate-700 mx-auto" />
                <p className="text-xs font-bold text-slate-400">No recorded activities yet.</p>
                <p className="text-[11px] text-slate-500">Upload a resume or run an analysis to see real activity here.</p>
              </div>
            ) : (
              <ul className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {dashboard.recentActivities.map((act) => (
                  <li key={act.id}>
                    <button
                      onClick={() => navigate(act.link)}
                      className="w-full text-left flex items-start space-x-3 text-xs p-2.5 rounded-xl hover:bg-slate-900/60 transition-colors cursor-pointer"
                    >
                      <div className="h-7 w-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="h-3.5 w-3.5 text-blue-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-slate-200 truncate">{act.title}</p>
                          <span className="text-[9px] text-slate-500 font-mono shrink-0">
                            {new Date(act.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">{act.description}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && activeResume && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-[#0B0F19] border border-slate-900 w-full max-w-sm rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start space-x-3.5 text-slate-200">
              <div className="h-10 w-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Delete Resume Profile?</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  This permanently removes "{activeResume.title}" and all linked analyses from your workspace.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-900/60">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2.5 bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(activeResume.id)}
                disabled={deleteMutation.isPending}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
