import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  ArrowLeft, Download, FileText, Calendar, HardDrive, 
  CheckCircle2, RefreshCw, AlertCircle, FileUp, X, ExternalLink, Eye
} from 'lucide-react';
import api from '../lib/axios';

interface Resume {
  id: string;
  title: string;
  originalFileName: string;
  storedFileName: string;
  fileSize: number;
  mimeType: string;
  resumeText: string;
  status: string;
  createdAt: string;
}

export const ResumePreviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState<boolean>(true);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'pdf' | 'text'>('pdf');
  const activeObjectUrlRef = useRef<string | null>(null);

  // Fetch resume metadata query
  const { data: resume, isLoading: isResumeLoading, error: resumeError } = useQuery({
    queryKey: ['resume', id],
    queryFn: async () => {
      const response = await api.get(`/resume/${id}`);
      return response.data.resume as Resume;
    },
    enabled: !!id
  });

  // Load PDF as blob using authenticated API request
  useEffect(() => {
    let isMounted = true;

    async function loadPdfBlob() {
      if (!id) return;
      setPdfLoading(true);
      setPdfError(null);

      try {
        let response;
        try {
          response = await api.get(`/resume/${id}/preview`, {
            responseType: 'blob'
          });
        } catch {
          response = await api.get(`/resume/${id}/file`, {
            responseType: 'blob'
          });
        }

        if (!isMounted) return;

        const blob = new Blob([response.data], { type: 'application/pdf' });
        if (blob.size === 0) {
          throw new Error('Empty PDF stream received');
        }

        if (activeObjectUrlRef.current) {
          window.URL.revokeObjectURL(activeObjectUrlRef.current);
        }
        const nextUrl = window.URL.createObjectURL(blob);
        activeObjectUrlRef.current = nextUrl;
        setPdfBlobUrl(nextUrl);
        setPdfLoading(false);
      } catch (err: any) {
        if (isMounted) {
          console.error('[ResumePreviewPage] Error loading PDF stream:', err);
          setPdfError('Unable to preview this resume.');
          setPdfLoading(false);
        }
      }
    }

    loadPdfBlob();

    return () => {
      isMounted = false;
      if (activeObjectUrlRef.current) {
        window.URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, [id]);

  const handleDownload = async () => {
    if (!resume) return;
    try {
      toast.loading('Downloading file...', { id: 'download-toast' });
      const response = await api.get(`/resume/${resume.id}/file`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', resume.originalFileName);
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
          desc: `Downloaded file ${resume.originalFileName}`,
          timestamp: timeString
        },
        ...currentActivities
      ];
      localStorage.setItem('resumeActivities', JSON.stringify(newActivities));

      toast.success('Download complete', { id: 'download-toast' });
    } catch (err) {
      toast.error('Download failed', { id: 'download-toast' });
    }
  };

  const handleOpenInNewTab = () => {
    if (pdfBlobUrl) {
      window.open(pdfBlobUrl, '_blank');
    } else if (resume) {
      handleDownload();
    }
  };

  const handleUpdateClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;

    // Validate type (PDF only)
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('File Validation Error', {
        description: 'Only PDF files are allowed. Word documents, images, and archives are rejected.'
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Validate size (5MB ceiling)
    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error('File Validation Error', {
        description: 'File is too large. Maximum allowed size is 5 MB.'
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('resume', file);

    const toastId = toast.loading('Replacing document content...');

    try {
      const response = await api.put(`/resume/${id}/file`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data.success) {
        toast.success('Resume replaced successfully', { id: toastId });
        
        // Invalidate and reload
        queryClient.invalidateQueries({ queryKey: ['resume', id] });
        queryClient.invalidateQueries({ queryKey: ['resumes'] });

        // Force re-fetch of preview
        setPdfLoading(true);
        const previewRes = await api.get(`/resume/${id}/preview`, { responseType: 'blob' });
        const newBlobUrl = window.URL.createObjectURL(new Blob([previewRes.data], { type: 'application/pdf' }));
        if (activeObjectUrlRef.current) window.URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = newBlobUrl;
        setPdfBlobUrl(newBlobUrl);
        setPdfError(null);
        setPdfLoading(false);
      }
    } catch (error: any) {
      const errMsg = error.response?.data?.message || 'Replacement failed. Please try again.';
      toast.error('Replacement failure', { id: toastId, description: errMsg });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto w-full space-y-6 bg-[#080B11] text-white">
      {/* Hidden file input for Replace/Update */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".pdf"
        className="hidden"
      />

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
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-md">
                PDF Preview
              </span>
              <h1 className="text-xl font-bold text-slate-100 truncate max-w-xs sm:max-w-md" title={resume?.title}>
                {resume ? resume.title : 'Resume Preview'}
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">High-fidelity document rendering and metadata properties.</p>
          </div>
        </div>

        {resume && (
          <div className="flex items-center space-x-2 flex-wrap gap-y-2">
            <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-0.5 mr-1">
              <button
                onClick={() => setViewMode('pdf')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'pdf' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                PDF View
              </button>
              <button
                onClick={() => setViewMode('text')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === 'text' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Extracted Text
              </button>
            </div>
            <button
              onClick={handleOpenInNewTab}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-300 hover:text-white font-semibold text-xs border border-slate-800 px-3.5 py-2.5 transition-all shadow-md cursor-pointer"
              title="Open PDF in new browser tab"
            >
              <ExternalLink className="h-4 w-4 text-slate-400" />
              <span>Open Tab</span>
            </button>
            <button
              onClick={handleUpdateClick}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-300 hover:text-white font-semibold text-xs border border-slate-800 px-3.5 py-2.5 transition-all shadow-md cursor-pointer"
            >
              <FileUp className="h-4 w-4 text-blue-400" />
              <span>Update</span>
            </button>
            <button
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 hover:text-white font-semibold text-xs border border-emerald-500/20 px-3.5 py-2.5 transition-all shadow-md cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-400" />
              <span>Download</span>
            </button>
            <button
              onClick={() => navigate('/my-resumes')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-rose-300 font-semibold text-xs border border-slate-800 px-3.5 py-2.5 transition-all shadow-md cursor-pointer"
            >
              <X className="h-4 w-4 text-rose-400" />
              <span>Close</span>
            </button>
          </div>
        )}
      </div>

      {isResumeLoading ? (
        <div className="flex flex-col items-center justify-center py-32 space-y-4">
          <RefreshCw className="h-8 w-8 text-blue-500 animate-spin" />
          <p className="text-sm text-slate-400">Loading document viewer...</p>
        </div>
      ) : resumeError ? (
        <div className="border border-red-950/20 bg-red-950/5 rounded-3xl p-12 text-center space-y-4 max-w-md mx-auto">
          <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
          <div>
            <h3 className="text-base font-bold text-slate-200">Load Failure</h3>
            <p className="text-xs text-slate-400 mt-1">Unable to stream resume details from database.</p>
          </div>
          <button
            onClick={() => navigate('/my-resumes')}
            className="px-4 py-2 bg-slate-900 border border-slate-800 text-xs font-semibold rounded-lg cursor-pointer hover:bg-slate-800"
          >
            Back to List
          </button>
        </div>
      ) : resume ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
          
          {/* Left panel: Reliable PDF viewer or Extracted Text */}
          <div className="lg:col-span-2 min-h-[500px] md:min-h-[700px] flex flex-col relative rounded-3xl border border-slate-900 bg-slate-950/80 shadow-2xl overflow-hidden">
            {viewMode === 'text' ? (
              <div className="p-6 sm:p-8 flex-1 overflow-y-auto space-y-4">
                <div className="flex items-center justify-between border-b border-slate-900 pb-3">
                  <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                    <Eye className="h-4 w-4 text-blue-400" />
                    <span>Parsed Resume Text</span>
                  </h3>
                  <span className="text-xs text-slate-500 font-mono">{resume.resumeText?.length || 0} characters</span>
                </div>
                <pre className="text-xs sm:text-sm text-slate-300 font-sans whitespace-pre-wrap leading-relaxed">
                  {resume.resumeText || 'No text layer extracted from this PDF.'}
                </pre>
              </div>
            ) : pdfLoading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center space-y-3 bg-[#080B11]/90 z-10">
                <RefreshCw className="h-8 w-8 text-blue-500 animate-spin" />
                <p className="text-xs text-slate-400 font-medium">Rendering PDF document...</p>
              </div>
            ) : pdfError ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
                <div className="h-14 w-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                  <AlertCircle className="h-7 w-7" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="text-base font-bold text-slate-200">Unable to preview this resume.</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    The PDF file stream could not be rendered inline. Switch to Extracted Text view or download the original PDF.
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => setViewMode('text')}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    <Eye className="h-4 w-4" />
                    <span>View Extracted Text</span>
                  </button>
                  <button
                    onClick={handleDownload}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download PDF</span>
                  </button>
                </div>
              </div>
            ) : pdfBlobUrl ? (
              <object
                data={`${pdfBlobUrl}#toolbar=1&view=FitH`}
                type="application/pdf"
                className="w-full flex-1 min-h-[500px] md:min-h-[700px]"
              >
                <iframe
                  src={pdfBlobUrl}
                  className="w-full flex-1 min-h-[500px] md:min-h-[700px] border-none"
                  title="PDF Document Preview"
                />
              </object>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-xs">
                No preview stream available.
              </div>
            )}
          </div>

          {/* Right panel: Metadata card + Extracted Text preview */}
          <div className="space-y-6 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Properties widget */}
              <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-4">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-widest border-b border-slate-900/60 pb-2">Properties</h3>
                
                <div className="space-y-3.5 text-xs font-medium text-slate-300">
                  <div className="flex items-center space-x-3">
                    <FileText className="h-4.5 w-4.5 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block leading-none">Original Name</span>
                      <span className="text-slate-300 truncate block mt-0.5" title={resume.originalFileName}>
                        {resume.originalFileName}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Calendar className="h-4.5 w-4.5 text-slate-500 shrink-0" />
                    <div>
                      <span className="text-[10px] text-slate-500 block leading-none">Upload Date</span>
                      <span className="text-slate-300 block mt-0.5">
                        {new Date(resume.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <HardDrive className="h-4.5 w-4.5 text-slate-500 shrink-0" />
                    <div>
                      <span className="text-[10px] text-slate-500 block leading-none">File Size</span>
                      <span className="text-slate-300 block mt-0.5">
                        {(resume.fileSize / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <CheckCircle2 className="h-4.5 w-4.5 text-slate-500 shrink-0" />
                    <div>
                      <span className="text-[10px] text-slate-500 block leading-none">Status</span>
                      <span className="text-emerald-400 font-semibold block mt-0.5">{resume.status}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Extracted text preview widget */}
              <div className="border border-slate-900 rounded-3xl p-6 bg-slate-950/40 space-y-3 flex-1 flex flex-col min-h-[220px]">
                <div className="flex items-center justify-between border-b border-slate-900/60 pb-2">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Extracted Text Layer</h3>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {resume.resumeText ? resume.resumeText.length : 0} chars
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-sans leading-relaxed overflow-y-auto max-h-[320px] pr-1 whitespace-pre-wrap select-all">
                  {resume.resumeText ? resume.resumeText.substring(0, 1800) + (resume.resumeText.length > 1800 ? '\n\n[Content truncated for preview length]...' : '') : 'No parsed text available.'}
                </div>
              </div>
            </div>
          </div>

        </div>
      ) : (
        <div className="text-center py-20 text-slate-500">Document data unavailable.</div>
      )}
    </div>
  );
};

export default ResumePreviewPage;
