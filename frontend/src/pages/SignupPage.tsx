import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, User, Eye, EyeOff, ShieldAlert } from 'lucide-react';

const signupSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(50, 'Full name must be under 50 characters').trim(),
  email: z.string().email('Please enter a valid email address').trim().toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters')
});

type SignupFormValues = z.infer<typeof signupSchema>;

export const SignupPage: React.FC = () => {
  const { register: authRegister } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors }
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: ''
    }
  });

  const passwordVal = useWatch({
    control,
    name: 'password',
    defaultValue: ''
  });

  // Calculate password strength
  const [passwordStrength, setPasswordStrength] = useState({
    score: 0,
    label: 'Too short',
    color: 'bg-red-500/30'
  });

  useEffect(() => {
    if (!passwordVal) {
      setPasswordStrength({ score: 0, label: '', color: 'bg-transparent' });
      return;
    }

    let score = 0;
    if (passwordVal.length >= 8) score += 1;
    if (/[A-Z]/.test(passwordVal)) score += 1;
    if (/[0-9]/.test(passwordVal)) score += 1;
    if (/[^A-Za-z0-9]/.test(passwordVal)) score += 1;

    let label = 'Weak';
    let color = 'bg-red-500';

    if (passwordVal.length < 6) {
      label = 'Too short';
      color = 'bg-red-600';
    } else if (score === 2 || score === 3) {
      label = 'Medium';
      color = 'bg-amber-500';
    } else if (score >= 4) {
      label = 'Strong';
      color = 'bg-emerald-500';
    }

    setPasswordStrength({ score, label, color });
  }, [passwordVal]);

  const onSubmit = async (data: SignupFormValues) => {
    setIsSubmitting(true);
    try {
      await authRegister(data.fullName, data.email, data.password);
      toast.success('Account Created', {
        description: 'Your account was created and you are now logged in.'
      });
      navigate('/dashboard');
    } catch (error: any) {
      const description =
        typeof error === 'string'
          ? error
          : error instanceof Error && error.message
            ? error.message
            : 'Unable to complete registration. Please check your inputs or server connection.';
      toast.error('Registration Failed', { description });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16 bg-[#080B11]">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, cubicBezier: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md glass-card border border-slate-900 rounded-3xl p-8 sm:p-10 shadow-2xl relative overflow-hidden"
      >
        {/* Glow Element */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl"></div>

        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Create Account</h2>
          <p className="mt-2 text-sm text-slate-400">
            Start optimizing your resume and rehearsing today.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Full Name field */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Full Name</label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500" />
              <input
                {...register('fullName')}
                type="text"
                placeholder="John Doe"
                className={`w-full pl-11 pr-4 py-3 bg-slate-950/40 border ${
                  errors.fullName ? 'border-red-500/50 focus:border-red-500' : 'border-slate-800 focus:border-blue-500'
                } rounded-xl text-slate-200 placeholder-slate-600 focus:outline-none transition-colors`}
              />
            </div>
            {errors.fullName && (
              <p className="text-xs text-red-400 font-medium">{errors.fullName.message}</p>
            )}
          </div>

          {/* Email field */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500" />
              <input
                {...register('email')}
                type="email"
                placeholder="you@example.com"
                className={`w-full pl-11 pr-4 py-3 bg-slate-950/40 border ${
                  errors.email ? 'border-red-500/50 focus:border-red-500' : 'border-slate-800 focus:border-blue-500'
                } rounded-xl text-slate-200 placeholder-slate-600 focus:outline-none transition-colors`}
              />
            </div>
            {errors.email && (
              <p className="text-xs text-red-400 font-medium">{errors.email.message}</p>
            )}
          </div>

          {/* Password field */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500" />
              <input
                {...register('password')}
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                className={`w-full pl-11 pr-11 py-3 bg-slate-950/40 border ${
                  errors.password ? 'border-red-500/50 focus:border-red-500' : 'border-slate-800 focus:border-blue-500'
                } rounded-xl text-slate-200 placeholder-slate-600 focus:outline-none transition-colors`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-red-400 font-medium">{errors.password.message}</p>
            )}

            {/* Password Strength Indicator */}
            {passwordVal && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                  <span>Strength: {passwordStrength.label}</span>
                  <span className="text-slate-500">Min. 6 chars</span>
                </div>
                <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden flex gap-0.5">
                  <div className={`h-full rounded-full transition-all duration-350 ${passwordStrength.color}`} style={{ width: `${passwordVal.length < 6 ? '15%' : (passwordStrength.score || 1) * 25}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-6 py-3.5 bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-600 hover:to-indigo-700 shadow-lg active:scale-[0.99] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Creating account...</span>
              </>
            ) : (
              <span>Create Account</span>
            )}
          </button>
        </form>

        <p className="mt-8 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-400 hover:text-blue-300 font-semibold transition-colors">
            Login
          </Link>
        </p>
      </motion.div>
    </div>
  );
};
