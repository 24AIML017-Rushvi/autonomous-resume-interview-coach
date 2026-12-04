import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute, AnonymousRoute } from './components/ProtectedRoute';

import { PublicLayout } from './components/PublicLayout';
import { PrivateLayout } from './components/PrivateLayout';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { UploadResumePage } from './pages/UploadResumePage';
import { MyResumesPage } from './pages/MyResumesPage';
import { ResumePreviewPage } from './pages/ResumePreviewPage';
import { ResumeAnalysisPage } from './pages/ResumeAnalysisPage';
import { AnalysisHistoryPage } from './pages/AnalysisHistoryPage';
import { JobMatchPage } from './pages/JobMatchPage';
import { ResumeImprovementPage } from './pages/ResumeImprovementPage';
import { MockInterviewPage } from './pages/MockInterviewPage';

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>
          <Routes>
            {/* Public Marketing Layout Shell */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/login"
                element={
                  <AnonymousRoute>
                    <LoginPage />
                  </AnonymousRoute>
                }
              />
              <Route
                path="/signup"
                element={
                  <AnonymousRoute>
                    <SignupPage />
                  </AnonymousRoute>
                }
              />
            </Route>

            {/* Private Workspace Layout Shell */}
            <Route
              element={
                <ProtectedRoute>
                  <PrivateLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/upload-resume" element={<UploadResumePage />} />
              <Route path="/my-resumes" element={<MyResumesPage />} />
              <Route path="/resume/:id" element={<ResumePreviewPage />} />
              <Route path="/resume-analysis/:id" element={<ResumeAnalysisPage />} />
              <Route path="/analysis-history" element={<AnalysisHistoryPage />} />
              <Route path="/job-match" element={<JobMatchPage />} />
              <Route path="/resume-improvement" element={<ResumeImprovementPage />} />
              <Route path="/resume-improvement/:id" element={<ResumeImprovementPage />} />
              <Route path="/mock-interview" element={<MockInterviewPage />} />
              <Route path="/mock-interview/:id" element={<MockInterviewPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            {/* Catch-all Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster position="top-right" theme="dark" closeButton richColors />
        </AuthProvider>
      </Router>
    </QueryClientProvider>
  );
}

export default App;
