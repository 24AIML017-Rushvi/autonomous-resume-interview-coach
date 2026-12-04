import React from 'react';
import { useAuth } from '../context/AuthContext';
import { motion } from 'framer-motion';
import { User, Mail, Calendar, Shield } from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();

  const formattedDate = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  return (
    <div className="flex-1 flex items-center justify-center p-6 bg-[#080B11]">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-lg glass-card border border-slate-900 rounded-3xl p-8 sm:p-10 shadow-2xl relative"
      >
        <div className="flex flex-col items-center mb-8">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt={user.fullName}
              className="h-24 w-24 rounded-full border-2 border-blue-500/30 object-cover shadow-xl"
            />
          ) : (
            <div className="h-24 w-24 rounded-full bg-slate-800 border-2 border-blue-500/30 flex items-center justify-center text-blue-400 font-bold text-3xl">
              {user?.fullName?.charAt(0).toUpperCase()}
            </div>
          )}
          <h2 className="mt-4 text-2xl font-bold text-slate-100">{user?.fullName}</h2>
          <span className="mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20 uppercase tracking-wider">
            {user?.role} Role
          </span>
        </div>

        <div className="space-y-4">
          <div className="flex items-center space-x-4 p-4 rounded-2xl bg-slate-950/20 border border-slate-900">
            <Mail className="h-5 w-5 text-slate-500" />
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Email Address</span>
              <span className="text-slate-200 text-sm font-medium">{user?.email}</span>
            </div>
          </div>

          <div className="flex items-center space-x-4 p-4 rounded-2xl bg-slate-950/20 border border-slate-900">
            <Calendar className="h-5 w-5 text-slate-500" />
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Joined Date</span>
              <span className="text-slate-200 text-sm font-medium">{formattedDate || 'August 2026'}</span>
            </div>
          </div>

          <div className="flex items-center space-x-4 p-4 rounded-2xl bg-slate-950/20 border border-slate-900">
            <Shield className="h-5 w-5 text-slate-500" />
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Account ID</span>
              <span className="text-slate-400 text-xs font-mono select-all truncate max-w-[280px]">
                {user?.id}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
