import React from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Settings, Shield, Bell, Eye, Volume2 } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const handleSaveSettings = () => {
    toast.success('Settings Saved', {
      description: 'Your preferences have been updated locally.'
    });
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6 bg-[#080B11]">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-lg glass-card border border-slate-900 rounded-3xl p-8 sm:p-10 shadow-2xl relative"
      >
        <div className="flex items-center space-x-3 mb-8 border-b border-slate-900 pb-4">
          <Settings className="h-6 w-6 text-purple-400" />
          <h2 className="text-xl font-bold text-slate-100">Account Settings</h2>
        </div>

        <div className="space-y-6">
          {/* Mock toggle 1 */}
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <Bell className="h-4 w-4 text-blue-400" /> Email Notifications
              </span>
              <span className="text-xs text-slate-400 mt-0.5">Receive reminders for scheduled mock interviews</span>
            </div>
            <input type="checkbox" defaultChecked className="h-5 w-10 accent-blue-500 rounded bg-slate-950 cursor-pointer" />
          </div>

          {/* Mock toggle 2 */}
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-pink-400" /> Voice Synthesis (AI Voice)
              </span>
              <span className="text-xs text-slate-400 mt-0.5">Enable interactive spoken prompts during drills</span>
            </div>
            <input type="checkbox" defaultChecked className="h-5 w-10 accent-pink-500 rounded bg-slate-950 cursor-pointer" />
          </div>

          {/* Mock toggle 3 */}
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400" /> Multi-factor Authentication
              </span>
              <span className="text-xs text-slate-400 mt-0.5">Require verification code at login</span>
            </div>
            <input type="checkbox" className="h-5 w-10 accent-emerald-500 rounded bg-slate-950 cursor-pointer" />
          </div>

          <button
            onClick={handleSaveSettings}
            className="w-full mt-6 py-3 bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-600 hover:to-indigo-700 active:scale-[0.99] transition-all"
          >
            Save Changes
          </button>
        </div>
      </motion.div>
    </div>
  );
};
