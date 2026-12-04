import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Mic, Sparkles, ArrowLeft, RefreshCw, CheckCircle2, AlertTriangle,
  Download, ChevronRight, Award, Target, BrainCircuit, Clock, FileText,
  Briefcase, Send, Check, XCircle, Lightbulb, Play, Trash2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from 'recharts';
import api from '../lib/axios';

type InterviewType = 'TECHNICAL' | 'HR' | 'PROJECT_BASED';
type InterviewDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

interface ResumeItem {
  id: string;
  title: string;
  originalFileName: string;
}

interface JobMatchItem {
  id: string;
  resumeId: string;
  jobTitle?: string;
  jobDescription: string;
  matchPercentage: number;
}

interface InterviewQuestionItem {
  id: string;
  sessionId: string;
  questionOrder: number;
  questionText: string;
  category?: string;
  contextSnippet?: string;
  userAnswer?: string | null;
  score?: number | null;
  strengths?: string[] | null;
  weaknesses?: string[] | null;
  improvementSuggestions?: string[] | null;
  aiFeedback?: string | null;
  answeredAt?: string | null;
}

interface FinalReport {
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

interface InterviewSession {
  id: string;
  resumeId: string;
  jobMatchId?: string | null;
  targetJobTitle?: string | null;
  jobDescription?: string | null;
  interviewType: InterviewType;
  difficulty: InterviewDifficulty;
  status: 'IN_PROGRESS' | 'COMPLETED';
  totalQuestions: number;
  overallScore?: number | null;
  summaryReport?: FinalReport | null;
  createdAt: string;
  completedAt?: string | null;
  resume?: { id: string; title: string; originalFileName: string };
  questions: InterviewQuestionItem[];
}

export const MockInterviewPage: React.FC = () => {
  const { id: paramSessionId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const querySessionId = searchParams.get('sessionId') || paramSessionId || '';
  const queryResumeId = searchParams.get('resumeId') || '';
  const queryJobMatchId = searchParams.get('jobMatchId') || '';

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Setup state
  const [selectedResumeId, setSelectedResumeId] = useState(queryResumeId);
  const [selectedJobMatchId, setSelectedJobMatchId] = useState(queryJobMatchId);
  const [targetJobTitle, setTargetJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [interviewType, setInterviewType] = useState<InterviewType>('TECHNICAL');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('INTERMEDIATE');
  const [totalQuestions, setTotalQuestions] = useState<number>(5);

  // Active interview state
  const [activeSession, setActiveSession] = useState<InterviewSession | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answerText, setAnswerText] = useState<string>('');
  const [latestEvaluation, setLatestEvaluation] = useState<InterviewQuestionItem | null>(null);
  const [isListening, setIsListening] = useState(false);

  const { data: resumes = [] } = useQuery<ResumeItem[]>({
    queryKey: ['resumes'],
    queryFn: async () => {
      const res = await api.get('/resume');
      return res.data.resumes || [];
    }
  });

  const { data: jobMatches = [] } = useQuery<JobMatchItem[]>({
    queryKey: ['job-match-history'],
    queryFn: async () => {
      const res = await api.get('/job-match/history');
      return res.data.matches || [];
    }
  });

  const { data: pastSessions = [] } = useQuery<InterviewSession[]>({
    queryKey: ['interview-history'],
    queryFn: async () => {
      const res = await api.get('/interview/history');
      return res.data.sessions || [];
    }
  });

  useEffect(() => {
    if (!selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  useEffect(() => {
    if (selectedJobMatchId && jobMatches.length > 0) {
      const found = jobMatches.find((m) => m.id === selectedJobMatchId);
      if (found) {
        setSelectedResumeId(found.resumeId);
        if (found.jobTitle) setTargetJobTitle(found.jobTitle);
        if (found.jobDescription) setJobDescription(found.jobDescription);
      }
    }
  }, [selectedJobMatchId, jobMatches]);

  // Load session if sessionId is provided in URL
  useQuery({
    queryKey: ['interview-session', querySessionId],
    queryFn: async () => {
      const res = await api.get(`/interview/${querySessionId}`);
      const session = res.data.session as InterviewSession;
      loadSessionIntoView(session);
      return session;
    },
    enabled: !!querySessionId
  });

  const loadSessionIntoView = (session: InterviewSession) => {
    setActiveSession(session);
    const firstUnanswered = session.questions.findIndex((q) => !q.userAnswer);
    if (session.status === 'COMPLETED' || firstUnanswered === -1) {
      setCurrentIndex(Math.max(0, session.questions.length - 1));
      setLatestEvaluation(null);
    } else {
      setCurrentIndex(firstUnanswered);
      setLatestEvaluation(null);
    }
    setAnswerText('');
  };

  const startMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/interview/start', {
        resumeId: selectedResumeId,
        jobMatchId: selectedJobMatchId || undefined,
        targetJobTitle: targetJobTitle.trim() || undefined,
        jobDescription: jobDescription.trim() || undefined,
        interviewType,
        difficulty,
        totalQuestions
      });
      return res.data.session as InterviewSession;
    },
    onSuccess: (session) => {
      loadSessionIntoView(session);
      queryClient.invalidateQueries({ queryKey: ['interview-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Personalized mock interview generated!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to start interview session.');
    }
  });

  const answerMutation = useMutation({
    mutationFn: async ({ sessionId, questionId, answer }: { sessionId: string; questionId: string; answer: string }) => {
      const res = await api.post(`/interview/${sessionId}/answer`, { questionId, answer });
      return res.data as { evaluation: { question: InterviewQuestionItem }; session: InterviewSession };
    },
    onSuccess: (data) => {
      setActiveSession(data.session);
      setLatestEvaluation(data.evaluation.question);
      queryClient.invalidateQueries({ queryKey: ['interview-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success(`Answer evaluated! Score: ${data.evaluation.question.score}/100`);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to evaluate answer.');
    }
  });

  const completeMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await api.post(`/interview/${sessionId}/complete`);
      return res.data.session as InterviewSession;
    },
    onSuccess: (session) => {
      setActiveSession(session);
      setLatestEvaluation(null);
      queryClient.invalidateQueries({ queryKey: ['interview-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Final interview report generated!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Could not finalize session.');
    }
  });

  const deleteSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await api.delete(`/interview/${sessionId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['interview-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Interview session deleted.');
    }
  });

  const handleVoiceInput = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.info('Voice dictation is not supported in this browser. Please type your answer.');
      return;
    }
    if (isListening) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    setIsListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setAnswerText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const handleExportPDF = async (sessionId: string, role?: string | null) => {
    const toastId = toast.loading('Generating Interview PDF Report...');
    try {
      const res = await api.get(`/interview/${sessionId}/export`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeName = (role || 'Mock_Interview').replace(/[^a-z0-9_-]/gi, '_');
      link.setAttribute('download', `Interview_Report_${safeName}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('Interview PDF downloaded!', { id: toastId });
    } catch {
      toast.error('Failed to export interview PDF.', { id: toastId });
    }
  };

  const currentQuestion = activeSession?.questions?.[currentIndex];
  const answeredCount = activeSession?.questions?.filter((q) => q.userAnswer !== null && q.score !== null).length || 0;

  const handleNextQuestion = () => {
    if (!activeSession) return;
    const nextIdx = currentIndex + 1;
    if (nextIdx < activeSession.questions.length) {
      setCurrentIndex(nextIdx);
      setLatestEvaluation(null);
      setAnswerText('');
    } else {
      completeMutation.mutate(activeSession.id);
    }
  };

  return (
    <div className="p-6 sm:p-10 max-w-6xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-900 pb-5 gap-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => (activeSession ? setActiveSession(null) : navigate(-1))}
            className="p-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 hover:text-white rounded-xl text-slate-400 transition-all flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-pink-500 to-purple-600 flex items-center justify-center text-white shadow-md">
                <Mic className="h-4.5 w-4.5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-100">AI Mock Interview</h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              RAG-personalized Technical, HR, and Project-Based interviews with instant AI evaluation and final report.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeSession && (
            <button
              onClick={() => {
                setActiveSession(null);
                setLatestEvaluation(null);
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              New Session
            </button>
          )}
          <button
            onClick={() => navigate('/analysis-history')}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            Interview History
          </button>
        </div>
      </div>

      {/* VIEW 1: SETUP + RECENT SESSIONS */}
      {!activeSession && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/50 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-blue-400" />
                  <span>1. Select Resume</span>
                </label>
                {resumes.length === 0 ? (
                  <button
                    onClick={() => navigate('/upload-resume')}
                    className="w-full p-3 rounded-xl border border-dashed border-slate-700 text-xs text-blue-400 hover:bg-slate-900 cursor-pointer"
                  >
                    No resumes found — Upload PDF first
                  </button>
                ) : (
                  <select
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Link Saved Job Match (Optional)</span>
                </label>
                <select
                  value={selectedJobMatchId}
                  onChange={(e) => setSelectedJobMatchId(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="">-- Custom / General Role --</option>
                  {jobMatches.map((jm) => (
                    <option key={jm.id} value={jm.id}>
                      {jm.jobTitle || 'Target Role'} ({jm.matchPercentage}% match)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Interview Type */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Interview Type</label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      { val: 'TECHNICAL', label: 'Technical' },
                      { val: 'PROJECT_BASED', label: 'Project-Based' },
                      { val: 'HR', label: 'HR & Behavioral' }
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.val}
                      type="button"
                      onClick={() => setInterviewType(t.val)}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer ${
                        interviewType === t.val
                          ? 'bg-purple-600/20 border-purple-500 text-purple-200'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Difficulty */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Difficulty</label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      { val: 'BEGINNER', label: 'Beginner' },
                      { val: 'INTERMEDIATE', label: 'Intermediate' },
                      { val: 'ADVANCED', label: 'Advanced' }
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.val}
                      type="button"
                      onClick={() => setDifficulty(d.val)}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer ${
                        difficulty === d.val
                          ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question Count & Target Title */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Questions</label>
                  <select
                    value={totalQuestions}
                    onChange={(e) => setTotalQuestions(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs font-bold text-slate-200"
                  >
                    <option value={3}>3 Questions (Quick)</option>
                    <option value={5}>5 Questions (Standard)</option>
                    <option value={7}>7 Questions (Deep)</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Target Role</label>
                  <input
                    type="text"
                    value={targetJobTitle}
                    onChange={(e) => setTargetJobTitle(e.target.value)}
                    placeholder="e.g. Full Stack Engineer"
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Job Description Context (Optional)
              </label>
              <textarea
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste a target job description to tailor interview questions to both your resume and the role..."
                className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-2xl text-xs text-slate-200 placeholder:text-slate-600"
              />
            </div>

            <button
              onClick={() => startMutation.mutate()}
              disabled={!selectedResumeId || startMutation.isPending}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-600 hover:from-pink-500 hover:via-purple-500 hover:to-indigo-500 px-8 py-3.5 text-sm font-bold text-white shadow-xl disabled:opacity-50 cursor-pointer transition-all"
            >
              {startMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Generating Personalized Questions...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Start Mock Interview</span>
                </>
              )}
            </button>
          </div>

          {/* Past Interview Sessions */}
          <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-900 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Clock className="h-4 w-4 text-purple-400" />
                <span>Saved Interview Sessions</span>
              </h3>
              <span className="text-xs font-bold text-slate-500">{pastSessions.length}</span>
            </div>

            {pastSessions.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-2">
                <BrainCircuit className="h-8 w-8 text-slate-700" />
                <p className="text-xs text-slate-500">No interview sessions recorded yet.</p>
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-[430px] pr-1">
                {pastSessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-2xl bg-slate-900/40 border border-slate-900 hover:border-slate-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-200 truncate">
                          {s.targetJobTitle || 'Software Role'}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {s.interviewType} • {s.difficulty} • {new Date(s.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          s.status === 'COMPLETED'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        }`}
                      >
                        {s.status === 'COMPLETED' ? `${s.overallScore ?? 0}/100` : 'In Progress'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        onClick={async () => {
                          const res = await api.get(`/interview/${s.id}`);
                          loadSessionIntoView(res.data.session);
                        }}
                        className="text-[11px] font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        {s.status === 'COMPLETED' ? 'View Final Report' : 'Resume Interview'}
                      </button>
                      <button
                        onClick={() => deleteSessionMutation.mutate(s.id)}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Delete session"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: ACTIVE INTERVIEW (ONE QUESTION AT A TIME) */}
      {activeSession && activeSession.status === 'IN_PROGRESS' && currentQuestion && (
        <div className="space-y-6">
          {/* Session Meta + Progress */}
          <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/50 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs font-bold">
                  {activeSession.interviewType}
                </span>
                <span className="px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-300 text-xs font-bold">
                  {activeSession.difficulty}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  Role: {activeSession.targetJobTitle || 'Software Role'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-300">
                  Question {currentIndex + 1} of {activeSession.questions.length}
                </span>
                {answeredCount > 0 && (
                  <button
                    onClick={() => completeMutation.mutate(activeSession.id)}
                    disabled={completeMutation.isPending}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-emerald-400 cursor-pointer"
                  >
                    Finish & View Report
                  </button>
                )}
              </div>
            </div>

            <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-pink-500 to-purple-600 transition-all duration-500"
                style={{ width: `${((currentIndex + (latestEvaluation ? 1 : 0)) / activeSession.questions.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Question Card */}
          <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/40 space-y-6 shadow-xl">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-pink-400">
                  {currentQuestion.category || 'Interview Question'}
                </span>
                {currentQuestion.contextSnippet && (
                  <span className="text-[11px] text-slate-400 bg-slate-900 px-3 py-1 rounded-full border border-slate-800">
                    Grounded in: {currentQuestion.contextSnippet.slice(0, 75)}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-100 leading-relaxed">
                {currentQuestion.questionText}
              </h2>
            </div>

            {/* Answer Form (when not yet evaluated) */}
            {!latestEvaluation && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Your Answer
                  </label>
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      isListening
                        ? 'bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>{isListening ? 'Listening...' : 'Voice Dictate'}</span>
                  </button>
                </div>

                <textarea
                  rows={6}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  disabled={answerMutation.isPending}
                  placeholder="Structure your answer clearly (Context, Technical Decisions, Trade-offs, Measurable Outcome)..."
                  className="w-full px-4 py-3.5 bg-slate-900 border border-slate-800 rounded-2xl text-sm text-slate-100 focus:outline-none focus:border-purple-500 placeholder:text-slate-600 leading-relaxed"
                />

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {answerText.trim().split(/\s+/).filter(Boolean).length} words
                  </span>
                  <button
                    onClick={() =>
                      answerMutation.mutate({
                        sessionId: activeSession.id,
                        questionId: currentQuestion.id,
                        answer: answerText
                      })
                    }
                    disabled={!answerText.trim() || answerMutation.isPending}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 px-6 py-3 text-xs font-bold text-white shadow-lg disabled:opacity-50 cursor-pointer"
                  >
                    {answerMutation.isPending ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Evaluating Answer with AI...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Submit Answer for Evaluation</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Instant AI Evaluation Card */}
            {latestEvaluation && (
              <div className="space-y-5 pt-4 border-t border-slate-900 animate-fade-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                      AI Answer Evaluation
                    </span>
                    <p className="text-sm text-slate-200 leading-relaxed">{latestEvaluation.aiFeedback}</p>
                  </div>
                  <div className="shrink-0 text-center px-5 py-3 rounded-2xl bg-slate-950 border border-slate-800">
                    <span className="text-2xl font-black text-emerald-400">{latestEvaluation.score}</span>
                    <span className="text-xs text-slate-500 block">/ 100</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-emerald-950/10 border border-emerald-500/20 space-y-2">
                    <h4 className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Strengths
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(latestEvaluation.strengths || []).map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-2xl bg-rose-950/10 border border-rose-500/20 space-y-2">
                    <h4 className="text-xs font-bold uppercase text-rose-400 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" /> Weaknesses
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(latestEvaluation.weaknesses || []).map((w, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-2xl bg-blue-950/10 border border-blue-500/20 space-y-2">
                    <h4 className="text-xs font-bold uppercase text-blue-400 flex items-center gap-1.5">
                      <Lightbulb className="h-4 w-4" /> Suggestions
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {(latestEvaluation.improvementSuggestions || []).map((imp, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <ChevronRight className="h-3.5 w-3.5 text-blue-400 shrink-0 mt-0.5" />
                          <span>{imp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={handleNextQuestion}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 px-6 py-3 text-xs font-bold text-white shadow-lg cursor-pointer"
                  >
                    <span>
                      {currentIndex + 1 < activeSession.questions.length
                        ? 'Next Question'
                        : 'View Final Interview Report'}
                    </span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: FINAL INTERVIEW REPORT */}
      {activeSession && activeSession.status === 'COMPLETED' && (
        <div className="space-y-8 animate-fade-in">
          <div className="border border-slate-900 rounded-3xl p-6 sm:p-8 bg-slate-950/50 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                Final Interview Report
              </span>
              <h2 className="text-2xl font-bold text-slate-100">
                {activeSession.targetJobTitle || 'Software Role'} — {activeSession.interviewType}
              </h2>
              <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
                {activeSession.summaryReport?.overallFeedback}
              </p>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-bold">
                  {activeSession.summaryReport?.readinessLevel || 'Completed'}
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold">
                  Difficulty: {activeSession.difficulty}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="h-28 w-28 rounded-full border-4 border-emerald-500/40 bg-slate-900/60 flex flex-col items-center justify-center">
                <span className="text-3xl font-black text-white">{activeSession.overallScore ?? 0}</span>
                <span className="text-[10px] font-bold uppercase text-slate-400">/ 100</span>
              </div>
              <button
                onClick={() => handleExportPDF(activeSession.id, activeSession.targetJobTitle)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 px-5 py-3 text-xs font-bold text-white shadow-lg cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF Report</span>
              </button>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Question-by-Question Scores</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeSession.questions.map((q) => ({
                      name: `Q${q.questionOrder}`,
                      score: q.score ?? 0
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="name" stroke="#94A3B8" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0B0F19', borderColor: '#1E293B', borderRadius: '12px', fontSize: '12px' }}
                    />
                    <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                      {activeSession.questions.map((q, idx) => {
                        const s = q.score ?? 0;
                        const fill = s >= 80 ? '#10B981' : s >= 60 ? '#3B82F6' : '#F59E0B';
                        return <Cell key={idx} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Key Takeaways</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block mb-1">Top Strengths</span>
                  <ul className="space-y-1 text-slate-300">
                    {(activeSession.summaryReport?.topStrengths || []).map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-rose-400 block mb-1">Growth Areas</span>
                  <ul className="space-y-1 text-slate-300">
                    {(activeSession.summaryReport?.keyWeaknesses || []).map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-blue-400 block mb-1">Recommendations</span>
                  <ul className="space-y-1 text-slate-300">
                    {(activeSession.summaryReport?.recommendations || []).map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Question Review */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">Detailed Question Review</h3>
            {activeSession.questions.map((q) => (
              <div key={q.id} className="border border-slate-900 rounded-3xl p-6 bg-slate-950/30 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-purple-400">
                    Q{q.questionOrder} • {q.category || 'General'}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-extrabold text-emerald-400">
                    Score: {q.score ?? 'Skipped'}/100
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-100">{q.questionText}</p>
                <div className="p-3.5 rounded-2xl bg-slate-900/50 border border-slate-900 text-xs text-slate-300">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block mb-1">Your Answer:</span>
                  {q.userAnswer || 'Not answered.'}
                </div>
                {q.aiFeedback && (
                  <p className="text-xs text-blue-300 leading-relaxed">
                    <strong>AI Feedback:</strong> {q.aiFeedback}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default MockInterviewPage;
