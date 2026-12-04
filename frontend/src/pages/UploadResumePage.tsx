import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { FileUp, FileText, CheckCircle, Trash2 } from 'lucide-react';
import api from '../lib/axios';

export const UploadResumePage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Start with null so that we always show the dropzone to upload a NEW resume.
  const [uploadedFile, setUploadedFile] = useState<{
    id?: string;
    name: string;
    size: string;
    uploadedAt: string;
  } | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type (PDF only)
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('File Validation Error', {
        description: 'Only PDF files are allowed. Word documents, images, and archives are rejected.'
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Validate size (Maximum 5MB)
    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error('File Validation Error', {
        description: 'File is too large. Maximum allowed size is 5 MB.'
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    const formData = new FormData();
    formData.append('resume', file);

    const activeResId = uploadedFile?.id;
    const isReplacing = !!activeResId;
    const url = isReplacing ? `/resume/${activeResId}/file` : '/resume/upload';
    const method = isReplacing ? 'put' : 'post';

    try {
      const response = await api({
        method,
        url,
        data: formData,
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(percentCompleted);
          }
        }
      });

      if (response.data.success) {
        const dbResume = response.data.resume;
        
        // Sync local storage for active resume representation
        const activeResumeData = {
          id: dbResume.id,
          name: dbResume.title,
          size: (dbResume.fileSize / (1024 * 1024)).toFixed(2) + ' MB',
          uploadedAt: new Date(dbResume.createdAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })
        };
        localStorage.setItem('activeResume', JSON.stringify(activeResumeData));
        setUploadedFile(activeResumeData);

        // Format system timestamp from DB
        const timeString = new Date(dbResume.createdAt).toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });

        // Prepend dynamic activity items
        const cachedActivities = localStorage.getItem('resumeActivities');
        const currentActivities = cachedActivities ? JSON.parse(cachedActivities) : [];
        const newActivities = [
          {
            id: dbResume.id + '-upload',
            title: 'Resume Uploaded',
            desc: `Uploaded file ${dbResume.originalFileName}`,
            timestamp: timeString
          },
          ...currentActivities
        ];
        localStorage.setItem('resumeActivities', JSON.stringify(newActivities));

        // Invalidate queries to refresh list reactively
        queryClient.invalidateQueries({ queryKey: ['resumes'] });

        toast.success('Resume uploaded successfully');
        
        // Redirect to /my-resumes page
        navigate('/my-resumes');
      }
    } catch (error: any) {
      const errMsg = error.response?.data?.message || 'Upload failed. File name duplication or connection issue.';
      toast.error('Upload failure', {
        description: errMsg
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteFile = async () => {
    const targetFile = uploadedFile || (localStorage.getItem('activeResume') ? JSON.parse(localStorage.getItem('activeResume')!) : null);
    if (!targetFile || !targetFile.id) return;
    
    try {
      const response = await api.delete(`/resume/${targetFile.id}`);
      if (response.data.success) {
        setUploadedFile(null);
        
        // Remove from activeResume in localStorage if matches
        const cached = localStorage.getItem('activeResume');
        if (cached) {
          const activeRes = JSON.parse(cached);
          if (activeRes.id === targetFile.id) {
            localStorage.removeItem('activeResume');
          }
        }

        // Invalidate queries to refresh list/dashboard reactively
        queryClient.invalidateQueries({ queryKey: ['resumes'] });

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
            desc: `Removed file ${targetFile.name}`,
            timestamp: timeString
          },
          ...currentActivities
        ];
        localStorage.setItem('resumeActivities', JSON.stringify(newActivities));

        toast.success('Resume removed from workspace');
        setShowDeleteModal(false);
      }
    } catch (error: any) {
      const errMsg = error.response?.data?.message || 'Failed to delete file from backend storage.';
      toast.error('Delete Failure', { description: errMsg });
    }
  };

  return (
    <div className="p-6 sm:p-10 max-w-4xl mx-auto w-full space-y-8 bg-[#080B11] text-white">
      {/* Hidden file input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".pdf"
        className="hidden"
      />

      <div className="border-b border-slate-900 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">Upload Resume</h1>
        <p className="text-sm text-slate-400 mt-1">
          Submit your resume to calibrate the interview modules and check ATS constraints.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {isUploading && (
          <motion.div
            key="uploading"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="border border-slate-900 rounded-3xl p-10 bg-slate-950/40 flex flex-col items-center justify-center space-y-5"
          >
            <div className="h-12 w-12 rounded-2xl bg-blue-500/10 flex items-center justify-center animate-bounce">
              <FileUp className="h-6 w-6 text-blue-400" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-200">Parsing document structure</h3>
              <p className="text-xs text-slate-500">Decrypting text layers and sections...</p>
            </div>
            <div className="w-full max-w-sm space-y-2">
              <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all duration-150" 
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-slate-500 font-mono">
                <span>PROGRESS</span>
                <span>{uploadProgress}%</span>
              </div>
            </div>
          </motion.div>
        )}

        {!isUploading && !uploadedFile && (
          <motion.div
            key="dropzone"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleUploadClick}
            className="border border-dashed border-slate-800 hover:border-slate-700 hover:bg-slate-950/10 cursor-pointer transition-all duration-200 rounded-3xl p-16 flex flex-col items-center justify-center text-center space-y-6"
          >
            <div className="h-16 w-16 rounded-2xl bg-slate-900 border border-slate-850 flex items-center justify-center text-slate-500">
              <FileUp className="h-8 w-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-200">Drag & drop your file here</h3>
              <p className="text-sm text-slate-400 max-w-xs mx-auto">
                Accepts PDF format. Max size limit 5MB.
              </p>
            </div>

            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-850 hover:text-white transition-all shadow-md"
            >
              Select File
            </button>
          </motion.div>
        )}

        {!isUploading && uploadedFile && (
          <motion.div
            key="file-details"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="border border-slate-900 rounded-3xl p-8 bg-slate-950/40 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-900/60 pb-5 gap-4">
              <div className="flex items-center space-x-4 min-w-0">
                <div className="h-12 w-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <FileText className="h-6 w-6 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-200 truncate">{uploadedFile.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Size: {uploadedFile.size} • Uploaded on {uploadedFile.uploadedAt}</p>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  onClick={handleUploadClick}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-850 text-slate-350 hover:text-white font-semibold text-xs border border-slate-800 rounded-xl transition-all"
                >
                  Upload New Version
                </button>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="p-2.5 text-slate-400 hover:text-red-400 hover:bg-red-500/5 rounded-xl border border-transparent hover:border-red-500/10 transition-all"
                  title="Remove file"
                >
                  <Trash2 className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Validation checklist */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Parsing Success Indicators</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center space-x-2 text-sm text-slate-300">
                  <CheckCircle className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                  <span>Text layer successfully parsed</span>
                </div>
                <div className="flex items-center space-x-2 text-sm text-slate-300">
                  <CheckCircle className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                  <span>Standard headers detected</span>
                </div>
                <div className="flex items-center space-x-2 text-sm text-slate-300">
                  <CheckCircle className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                  <span>Contact info extracted</span>
                </div>
                <div className="flex items-center space-x-2 text-sm text-slate-300">
                  <CheckCircle className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                  <span>Experience timeline indexed</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (uploadedFile || localStorage.getItem('activeResume')) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-[#0B0F19] border border-slate-900 w-full max-w-sm rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start space-x-3.5 text-slate-200">
              <div className="h-10 w-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Delete Resume Profile?</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  This permanently removes the file and deletes its indexed text parameters. This action is irreversible.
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
                onClick={handleDeleteFile}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl"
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
export default UploadResumePage;
