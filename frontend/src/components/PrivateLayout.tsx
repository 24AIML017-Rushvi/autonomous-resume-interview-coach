import React, { useState } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'sonner';
import { 
  LayoutDashboard, FileUp, FileText, User, Settings, LogOut, 
  Menu, X, Sparkles, ChevronRight, Bell, Sun, Moon, Briefcase, BarChart3, Mic 
} from 'lucide-react';

export const PrivateLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [showNotifications, setShowNotifications] = useState(false);

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out successfully');
    navigate('/');
  };

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
    toast.info(`${!darkMode ? 'Dark' : 'Light'} mode enabled`, {
      description: 'Interface styling adjusted.'
    });
  };

  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(path + '/');

  // Sidebar navigation items
  const sidebarItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
    { name: 'Upload Resume', icon: FileUp, path: '/upload-resume' },
    { name: 'My Resumes', icon: FileText, path: '/my-resumes' },
    { name: 'Job Match', icon: Briefcase, path: '/job-match' },
    { name: 'AI Resume Improvement', icon: Sparkles, path: '/resume-improvement' },
    { name: 'Mock Interview', icon: Mic, path: '/mock-interview' },
    { name: 'Analysis History', icon: BarChart3, path: '/analysis-history' },
    { name: 'Profile', icon: User, path: '/profile' },
    { name: 'Settings', icon: Settings, path: '/settings' }
  ];

  // Helper to resolve title
  const getPageTitle = () => {
    if (location.pathname.startsWith('/resume/')) {
      return 'Resume Preview';
    }
    if (location.pathname.startsWith('/resume-analysis/')) {
      return 'Resume Analysis';
    }
    if (location.pathname.startsWith('/resume-improvement')) {
      return 'AI Resume Improvement';
    }
    if (location.pathname.startsWith('/mock-interview')) {
      return 'AI Mock Interview';
    }
    switch (location.pathname) {
      case '/dashboard': return 'Dashboard';
      case '/profile': return 'User Profile';
      case '/settings': return 'Account Settings';
      case '/upload-resume': return 'Upload Resume';
      case '/my-resumes': return 'My Resumes';
      case '/job-match': return 'Job Description Matching';
      case '/resume-improvement': return 'AI Resume Improvement';
      case '/mock-interview': return 'AI Mock Interview';
      case '/analysis-history': return 'Analysis & Interview History';
      default: return 'Coach Workspace';
    }
  };

  return (
    <div className="min-h-screen bg-[#080B11] text-white flex">
      {/* Desktop Sidebar (Fixed Left) */}
      <aside className="hidden md:flex fixed top-0 bottom-0 left-0 w-64 bg-[#0B0F19] border-r border-slate-900 flex-col justify-between p-5 z-30">
        <div className="space-y-6">
          {/* Logo Section */}
          <div className="flex items-center space-x-2.5 px-2">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <span className="text-base font-bold tracking-tight bg-gradient-to-r from-slate-100 to-slate-300 bg-clip-text text-transparent">
              Autonomous Resume Coach
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {sidebarItems.map((item, idx) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <button
                  key={idx}
                  onClick={() => navigate(item.path)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-slate-900 text-blue-400 border border-slate-800'
                      : 'text-slate-400 hover:bg-slate-950/50 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon className={`h-4.5 w-4.5 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                    <span>{item.name}</span>
                  </div>
                  {active && <ChevronRight className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer Logout */}
        <div className="border-t border-slate-900 pt-4">
          <button
            onClick={handleLogout}
            className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/5 transition-all"
          >
            <LogOut className="h-4.5 w-4.5 text-red-500/70" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer Menu */}
      <aside
        className={`md:hidden fixed top-0 bottom-0 left-0 w-64 bg-[#0B0F19] border-r border-slate-900 p-5 flex flex-col justify-between z-50 transition-transform duration-300 transform ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <span className="text-base font-bold text-slate-100">Resume Coach</span>
            </div>
            <button onClick={() => setMobileSidebarOpen(false)} className="text-slate-400 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-1">
            {sidebarItems.map((item, idx) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <button
                  key={idx}
                  onClick={() => {
                    navigate(item.path);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-slate-900 text-blue-400 border border-slate-800'
                      : 'text-slate-400 hover:bg-slate-950/50 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-900 pt-4">
          <button
            onClick={() => {
              setMobileSidebarOpen(false);
              handleLogout();
            }}
            className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/5 transition-all"
          >
            <LogOut className="h-4.5 w-4.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Drawer Overlay for Mobile */}
      {mobileSidebarOpen && (
        <div 
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm"
        />
      )}

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-64">
        {/* Top Navbar */}
        <header className="sticky top-0 z-20 h-16 bg-[#080B11]/80 backdrop-blur-md border-b border-slate-900/60 flex items-center justify-between px-6 sm:px-10">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden p-1 text-slate-400 hover:text-white"
            >
              <Menu className="h-6 w-6" />
            </button>
            <h2 className="text-base font-bold text-slate-200">{getPageTitle()}</h2>
          </div>

          {/* User controls / details */}
          <div className="flex items-center space-x-4">
            {/* Dark Mode toggle */}
            <button
              onClick={toggleDarkMode}
              className="p-2 text-slate-400 hover:bg-slate-900 hover:text-slate-200 rounded-xl border border-transparent hover:border-slate-800/80 transition-all"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="h-4.5 w-4.5 text-amber-400" /> : <Moon className="h-4.5 w-4.5" />}
            </button>

            {/* Notifications panel */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  if (!showNotifications) {
                    toast.info('Notifications Panel', {
                      description: 'No new notifications to show.'
                    });
                  }
                }}
                className="p-2 text-slate-400 hover:bg-slate-900 hover:text-slate-200 rounded-xl border border-transparent hover:border-slate-800/80 transition-all relative"
              >
                <Bell className="h-4.5 w-4.5" />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-blue-500 rounded-full ring-2 ring-[#080B11]"></span>
              </button>
            </div>

            {/* Vertical Divider */}
            <div className="h-5 w-[1px] bg-slate-900"></div>

            {/* User Profile Info */}
            <div className="flex items-center space-x-3">
              <div className="flex flex-col text-right hidden sm:flex">
                <span className="text-xs font-semibold text-slate-200 leading-tight">{user?.fullName}</span>
                <span className="text-[10px] text-slate-500 uppercase leading-none mt-0.5">{user?.role}</span>
              </div>
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.fullName}
                  className="h-8 w-8 rounded-full border border-blue-500/20 object-cover"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-slate-850 flex items-center justify-center text-blue-400 font-bold text-xs border border-blue-500/20">
                  {user?.fullName?.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content View Outlet */}
        <div className="flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
};
