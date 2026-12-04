import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  FileText, Eye, Download, Edit3, Trash2, Calendar, HardDrive, 
  Sparkles, CheckCircle2, AlertCircle, RefreshCw, FileUp, Clock, Briefcase
} from 'lucide-react';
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
  updatedAt: string;
}

export const MyResumesPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Rename/Delete UI Dialog States
  const [selectedResume, setSelectedResume] = useState<Resume | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const handleAnalyzeResume = async (id: string) => {
    const toastId = toast.loading('Initiating ATS Resume Scan...', { description: 'Parsing sections and extracting keywords...' });
    try {
      setAnalyzingId(id);
      const response = await api.post(`/resume/${id}/analyze`);
      if (response.data.success) {
        toast.success('ATS Analysis complete!', { id: toastId, description: 'Opening results dashboard...' });
        navigate(`/resume-analysis/${id}`);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'ATS Analysis failed', { id: toastId });
    } finally {
      setAnalyzingId(null);
    }
  };

  // Fetch resumes query
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['resumes'],
    queryFn: async () => {
      const response = await api.get('/resume');
      return response.data.resumes as Resume[];
    }
  });

  // Rename Mutation
  const renameMutation = useMutation({
    mutationFn: async ({ id, title }: { id: string; title: string }) => {
      const response = await api.put(`/resume/${id}`, { title });
      return response.data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      toast.success('Resume renamed successfully');
      
      // Update activeResume representation in localStorage if active
      const cached = localStorage.getItem('activeResume');
      if (cached) {
        const activeRes = JSON.parse(cached);
        if (activeRes.id === res.resume.id) {
          localStorage.setItem('activeResume', JSON.stringify({
            ...activeRes,
            name: res.resume.title
          }));
        }
      }

      // Log activity
      const timeString = new Date().toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      const cachedActivities = localStorage.getItem('resumeActivities');
      const currentActivities = cachedActivities ? JSON.parse(cachedActivities) : [];
      const newActivities = [
        {
          id: 'rename-' + Date.now(),
          title: 'Rename Resume',
          desc: `Renamed to ${res.resume.title}`,
          timestamp: timeString
        },
        ...currentActivities
      ];
      localStorage.setItem('resumeActivities', JSON.stringify(newActivities));
      setShowRenameModal(false);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to rename resume');
    }
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/resume/${id}`);
      return response.data;
    },
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      toast.success('Resume deleted successfully');

      // Clear activeResume representation in localStorage if active
      const cached = localStorage.getItem('activeResume');
      if (cached) {
        const activeRes = JSON.parse(cached);
        if (activeRes.id === deletedId) {
          localStorage.removeItem('activeResume');
        }
      }

      // Log activity
      const timeString = new Date().toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      const cachedActivities = localStorage.getItem('resumeActivities');
      const currentActivities = cachedActivities ? JSON.parse(cachedActivities) : [];
      const newActivities = [
        {
          id: 'delete-' + Date.now(),
          title: 'Delete Resume',
          desc: `Removed file ${selectedResume?.title || 'resume'}`,
          timestamp: timeString
        },
        ...currentActivities
      ];
      localStorage.setItem('resumeActivities', JSON.stringify(newActivities));
      setShowDeleteModal(false);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to delete resume');
    }
  });

  // Secure download helper
  const handleDownload = async (id: string, originalName: string, storedName: string) => {
    try {
      toast.loading('Downloading file...', { id: 'download-toast' });
      const response = await api.get(`/resume/${id}/file`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', originalName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      // Log Activity
      const timeString = new Date().toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      const cachedActivities = localStorage.getItem('resumeActivities');
      const currentActivities = cachedActivities ? JSON.parse(cachedActivities) : [];
      const newActivities = [
        {
          id: 'download-' + Date.now(),
          title: 'Download Resume',
          desc: `Downloaded file ${originalName}`,
          timestamp: timeString
        },
        ...currentActivities
      ];
      localStorage.setItem('resumeActivities', JSON.stringify(newActivities));

      toast.success('Download ready', { id: 'download-toast' });
    } catch (err: any) {
      toast.error('Download failure', { id: 'download-toast', description: 'Could not stream file from server.' });
    }
  };

  const openRename = (resume: Resume) => {
    setSelectedResume(resume);
    setRenameTitle(resume.title);
    setShowRenameModal(true);
  };

  const openDelete = (resume: Resume) => {
    setSelectedResume(resume);
    setShowDeleteModal(true);
  };

  return (
    <div className="p-6 sm:p-10 max-w-5xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-900 pb-5 gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">My Resumes</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your parsed profiles and review ATS readiness records.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => navigate('/analysis-history')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-350 hover:text-white transition-all shadow-md cursor-pointer"
          >
            <Clock className="h-4 w-4 text-indigo-400" />
            <span>Analysis History</span>
          </button>
          <button
            onClick={() => navigate('/job-match')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/20 transition-all shadow-md cursor-pointer"
          >
            <Briefcase className="h-4 w-4 text-emerald-400" />
            <span>Job Match</span>
          </button>
          <button
            onClick={() => navigate('/resume-improvement')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-500/10 border border-purple-500/20 px-4 py-2.5 text-xs font-semibold text-purple-300 hover:text-purple-200 hover:bg-purple-500/20 transition-all shadow-md cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-purple-400" />
            <span>AI Improve</span>
          </button>
          <button
            onClick={() => navigate('/upload-resume')}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-650 px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:from-blue-600 hover:to-indigo-750 transition-all cursor-pointer"
          >
            <FileUp className="h-4 w-4" />
            <span>Upload New</span>
          </button>
        </div>
      </div>

      {/* Grid List */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <RefreshCw className="h-8 w-8 text-blue-500 animate-spin" />
          <p className="text-sm text-slate-500">Querying database portfolio...</p>
        </div>
      ) : error ? (
        <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-10 text-center space-y-4">
          <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
          <div>
            <h3 className="text-base font-bold text-slate-200">Database Connection Error</h3>
            <p className="text-xs text-slate-500 mt-1">Could not fetch portfolio profiles from server.</p>
          </div>
          <button
            onClick={() => refetch()}
            className="px-4 py-2 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-800"
          >
            Retry Connection
          </button>
        </div>
      ) : data?.length === 0 ? (
        <div className="border border-dashed border-slate-800 rounded-3xl p-16 text-center space-y-5 bg-slate-950/10">
          <div className="h-14 w-14 rounded-2xl bg-slate-900 border border-slate-850 flex items-center justify-center text-slate-550 mx-auto">
            <FileText className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-slate-200">No resumes found</h3>
            <p className="text-sm text-slate-500 max-w-xs mx-auto">
              Your career history workspace is empty. Upload your first PDF resume to begin.
            </p>
          </div>
          <button
            onClick={() => navigate('/upload-resume')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600/10 border border-blue-500/20 hover:bg-blue-600/20 text-blue-400 text-sm font-semibold transition-all"
          >
            <FileUp className="h-4 w-4" />
            Upload PDF
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {data?.map((resume) => {
            const formattedSize = (resume.fileSize / (1024 * 1024)).toFixed(2) + ' MB';
            const formattedDate = new Date(resume.createdAt).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            });

            return (
              <div 
                key={resume.id}
                className="glass-card border border-slate-900 rounded-3xl p-6 space-y-5 flex flex-col justify-between"
              >
                <div 
                  onClick={() => navigate(`/resume/${resume.id}`)}
                  className="flex items-start space-x-4 min-w-0 cursor-pointer hover:opacity-80 transition-all"
                >
                  <div className="h-11 w-11 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0 text-blue-400">
                    <FileText className="h-5.5 w-5.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-slate-200 truncate pr-2" title={resume.title}>
                      {resume.title}
                    </h3>
                    <div className="flex items-center space-x-2 text-[10px] text-slate-500 font-semibold uppercase tracking-wider mt-1">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        {resume.status}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Metadata badges */}
                <div className="grid grid-cols-2 gap-3 border-y border-slate-900/60 py-3 text-xs text-slate-400 font-medium">
                  <div className="flex items-center space-x-2">
                    <Calendar className="h-4 w-4 text-slate-500" />
                    <span>Uploaded: {formattedDate}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <HardDrive className="h-4 w-4 text-slate-500" />
                    <span>Size: {formattedSize}</span>
                  </div>
                  <div className="col-span-2 flex items-center space-x-2 text-[10px] text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-slate-600" />
                    <span>Last Updated: {new Date(resume.updatedAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}</span>
                  </div>
                </div>

                {/* Action Buttons: ATS Analysis, Job Match & AI Improve */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    onClick={() => handleAnalyzeResume(resume.id)}
                    disabled={analyzingId !== null}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600/10 to-indigo-650/10 hover:from-blue-600/20 hover:to-indigo-650/20 border border-blue-500/20 py-2.5 text-xs font-bold text-blue-400 transition-all cursor-pointer disabled:opacity-50 shadow-sm hover:shadow"
                  >
                    <Sparkles className="h-4 w-4 text-blue-400 animate-pulse" />
                    <span>{analyzingId === resume.id ? 'Scanning...' : 'ATS Analysis'}</span>
                  </button>
                  <button
                    onClick={() => navigate(`/job-match?resumeId=${resume.id}`)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600/10 to-teal-650/10 hover:from-emerald-600/20 hover:to-teal-650/20 border border-emerald-500/20 py-2.5 text-xs font-bold text-emerald-400 transition-all cursor-pointer shadow-sm hover:shadow"
                  >
                    <Briefcase className="h-4 w-4 text-emerald-400" />
                    <span>Match Job</span>
                  </button>
                  <button
                    onClick={() => navigate(`/resume-improvement?resumeId=${resume.id}`)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600/15 to-indigo-650/15 hover:from-purple-600/25 hover:to-indigo-650/25 border border-purple-500/30 py-2.5 text-xs font-bold text-purple-300 transition-all cursor-pointer shadow-sm hover:shadow"
                  >
                    <Sparkles className="h-4 w-4 text-purple-400" />
                    <span>AI Improve</span>
                  </button>
                </div>

                {/* Action controls */}
                <div className="grid grid-cols-4 gap-2 pt-1">
                  <button
                    onClick={() => navigate(`/resume/${resume.id}`)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 hover:border-slate-800 rounded-xl text-[10px] font-bold text-slate-300 hover:text-white transition-all"
                  >
                    <Eye className="h-4 w-4 text-blue-400" />
                    <span>Preview</span>
                  </button>
                  <button
                    onClick={() => handleDownload(resume.id, resume.originalFileName, resume.storedFileName)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 hover:border-slate-800 rounded-xl text-[10px] font-bold text-slate-300 hover:text-white transition-all"
                  >
                    <Download className="h-4 w-4 text-emerald-400" />
                    <span>Download</span>
                  </button>
                  <button
                    onClick={() => openRename(resume)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 hover:border-slate-800 rounded-xl text-[10px] font-bold text-slate-300 hover:text-white transition-all"
                  >
                    <Edit3 className="h-4 w-4 text-purple-400" />
                    <span>Rename</span>
                  </button>
                  <button
                    onClick={() => openDelete(resume)}
                    className="flex flex-col items-center justify-center gap-1 py-2.5 bg-slate-900/50 hover:bg-slate-900 border border-slate-850 hover:border-red-500/20 rounded-xl text-[10px] font-bold text-slate-300 hover:text-red-400 transition-all"
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rename Modal */}
      {showRenameModal && selectedResume && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-[#0B0F19] border border-slate-900 w-full max-w-md rounded-3xl p-6 space-y-6 shadow-2xl relative">
            <div>
              <h3 className="text-base font-bold text-slate-200">Rename Resume</h3>
              <p className="text-xs text-slate-500 mt-1">Provide a new workspace title for this document metadata.</p>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Document Name</label>
              <input
                type="text"
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                placeholder="resume_engineering.pdf"
                className="w-full px-3.5 py-3 bg-slate-900 border border-slate-700 focus:border-blue-500 rounded-xl text-sm focus:outline-none text-white placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="px-4 py-2.5 bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800 text-xs font-semibold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => renameMutation.mutate({ id: selectedResume.id, title: renameTitle })}
                disabled={renameMutation.isPending}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl disabled:opacity-50"
              >
                {renameMutation.isPending ? 'Updating...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {showDeleteModal && selectedResume && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-[#0B0F19] border border-slate-900 w-full max-w-sm rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start space-x-3.5 text-slate-200">
              <div className="h-10 w-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Delete Resume Profile?</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  This permanently removes the file "{selectedResume.title}" and deletes its indexed text parameters. This action is irreversible.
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
                onClick={() => deleteMutation.mutate(selectedResume.id)}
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
export default MyResumesPage;
