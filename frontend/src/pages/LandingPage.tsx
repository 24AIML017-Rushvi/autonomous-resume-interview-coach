import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  FileText, Sparkles, Trophy, Video, Handshake, TrendingUp, 
  ArrowRight, CheckCircle2, Terminal, ShieldCheck, HelpCircle, ChevronDown, ChevronUp 
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const features = [
    {
      title: 'AI Resume Analysis',
      description: 'Instant parsing and scoring of your resume with context-aware suggestions.',
      icon: FileText,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10 border-blue-500/20'
    },
    {
      title: 'ATS Optimization',
      description: 'Format scanning and keyword tailoring to bypass automated applicant filters.',
      icon: Trophy,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20'
    },
    {
      title: 'Resume Rewriter',
      description: 'Convert plain descriptions into high-impact, metrics-driven bullet points.',
      icon: Sparkles,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10 border-purple-500/20'
    },
    {
      title: 'Mock Interview',
      description: 'Realistic voice/text video sessions with an adaptive, role-specific interviewer.',
      icon: Video,
      color: 'text-pink-400',
      bg: 'bg-pink-500/10 border-pink-500/20'
    },
    {
      title: 'Job Match',
      description: 'Semantic matching between your profile and global job listings.',
      icon: Handshake,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20'
    },
    {
      title: 'Career Insights',
      description: 'Salary benchmarking, skill gaps analysis, and localized hiring patterns.',
      icon: TrendingUp,
      color: 'text-cyan-400',
      bg: 'bg-cyan-500/10 border-cyan-500/20'
    }
  ];

  const steps = [
    { num: '01', title: 'Create Account', desc: 'Register in seconds and unlock candidate tools.' },
    { num: '02', title: 'Upload Resume', desc: 'Submit your existing resume in PDF or DOCX format.' },
    { num: '03', title: 'AI Analysis', desc: 'Receive a target score along with formatting adjustments.' },
    { num: '04', title: 'Practice Interview', desc: 'Answer behavior and technical questions.' },
    { num: '05', title: 'Apply for Jobs', desc: 'Export your optimized resume and apply with confidence.' }
  ];

  const techs = [
    'Agentic AI', 'Generative AI', 'LLMs', 'NLP', 'RAG', 
    'Semantic Search', 'Vector Database', 'Machine Learning', 
    'React', 'Node.js', 'PostgreSQL'
  ];

  const testimonials = [
    {
      quote: "The mock interviews felt incredibly realistic. The immediate feedback loop changed how I present my engineering projects completely.",
      author: "Sarah Jenkins",
      role: "Software Engineer @ Stripe",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80"
    },
    {
      quote: "My resume was struggling to pass screeners. Within three days of rewriting and formatting suggestions, I scored 4 interviews.",
      author: "David Chen",
      role: "Product Manager @ Amazon",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80"
    }
  ];

  const faqs = [
    {
      q: "How does the ATS Optimization work?",
      a: "Our scanner replicates systems used by major corporations. It checks parsing compatibility, keyword matching, headers, and spacing layout to score match percentage."
    },
    {
      q: "Are the mock interview questions adaptive?",
      a: "Yes. Our AI adjusts difficulty based on your previous answers and analyzes response structural clarity, language confidence, and technical correctness."
    },
    {
      q: "Is my personal data secure?",
      a: "Absolutely. We encrypt all resumes, profiles, and interview transcripts at rest and in transit. Your mock training recordings are private."
    }
  ];

  return (
    <div className="flex-1 flex flex-col items-center">
      {/* Hero Section */}
      <section className="relative w-full max-w-7xl px-4 pt-20 pb-16 sm:px-6 lg:px-8 text-center flex flex-col items-center justify-center overflow-hidden">
        {/* Glow Spheres */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl -z-10"></div>
        <div className="absolute top-1/3 left-1/4 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl -z-10"></div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="max-w-3xl"
        >
          <span className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/5 px-3 py-1 text-xs font-semibold text-blue-400">
            <Terminal className="mr-1.5 h-3.5 w-3.5" /> Next-Gen AI Career Acceleration
          </span>
          
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl text-white font-sans">
            Autonomous Resume & <br/>
            <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-500 bg-clip-text text-transparent">
              Interview Coach
            </span>
          </h1>

          <div className="mt-8 space-y-3 text-lg sm:text-xl text-slate-400 max-w-xl mx-auto font-light leading-relaxed">
            <p className="flex items-center justify-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-blue-400 shrink-0" />
              <span>Improve your resume using AI.</span>
            </p>
            <p className="flex items-center justify-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-indigo-400 shrink-0" />
              <span>Practice interviews with AI.</span>
            </p>
            <p className="flex items-center justify-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-purple-400 shrink-0" />
              <span>Get ATS-friendly recommendations.</span>
            </p>
            <p className="flex items-center justify-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-pink-400 shrink-0" />
              <span>Prepare for your dream job.</span>
            </p>
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/signup"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 px-8 py-4 text-base font-semibold text-white shadow-xl hover:from-blue-600 hover:to-indigo-700 hover:scale-[1.02] active:scale-[0.98] transition-all duration-150"
            >
              Get Started <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
            <Link
              to="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-900/80 px-8 py-4 text-base font-semibold text-slate-200 hover:text-white transition-all"
            >
              Login
            </Link>
          </div>
        </motion.div>
      </section>

      {/* Features Section */}
      <section className="w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Everything you need to land the offer
          </h2>
          <p className="mt-4 text-slate-400">
            A comprehensive suite of intelligence tools designed to remove guessing from your career trajectory.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: idx * 0.05 }}
                className="glass-card glass-card-hover rounded-2xl p-6 border flex flex-col items-start"
              >
                <div className={`rounded-xl p-3 mb-4 ${feat.bg}`}>
                  <Icon className={`h-6 w-6 ${feat.color}`} />
                </div>
                <h3 className="text-lg font-bold text-slate-100">{feat.title}</h3>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed">{feat.description}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* How it Works Section */}
      <section className="w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 border-t border-slate-900 bg-slate-900/10">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            How It Works
          </h2>
          <p className="mt-4 text-slate-400">
            Simple. Automated. Results-oriented workflow.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-5 relative">
          {steps.map((step, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: idx * 0.05 }}
              className="flex flex-col items-center text-center relative"
            >
              <div className="text-4xl font-black text-blue-500/15 mb-2 font-mono">{step.num}</div>
              <h3 className="text-base font-bold text-slate-200">{step.title}</h3>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed max-w-[180px]">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Technology Showcase Section */}
      <section className="w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-2xl font-bold text-slate-300">
            Engineered with Modern Technologies
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 max-w-3xl mx-auto">
          {techs.map((tech, idx) => (
            <motion.span
              key={idx}
              whileHover={{ scale: 1.05 }}
              className="rounded-xl border border-slate-800 bg-slate-900/30 px-4 py-2.5 text-sm font-semibold text-slate-300 shadow-md hover:border-indigo-500/30 hover:text-indigo-400 cursor-default transition-all duration-150"
            >
              {tech}
            </motion.span>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 border-t border-slate-900 bg-slate-900/10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {testimonials.map((test, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, scale: 0.98 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              className="glass-card rounded-2xl p-8 border flex flex-col justify-between"
            >
              <p className="text-slate-300 text-lg font-light italic leading-relaxed">
                "{test.quote}"
              </p>
              <div className="mt-6 flex items-center space-x-4">
                <img src={test.avatar} alt={test.author} className="h-12 w-12 rounded-full object-cover" />
                <div>
                  <h4 className="font-bold text-slate-200">{test.author}</h4>
                  <p className="text-sm text-slate-400">{test.role}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* FAQ Section */}
      <section className="w-full max-w-3xl px-4 py-20 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight">Frequently Asked Questions</h2>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="glass-card border rounded-xl overflow-hidden transition-all duration-200">
                <button
                  onClick={() => toggleFaq(idx)}
                  className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-900/30 transition-colors"
                >
                  <span className="font-semibold text-slate-200 flex items-center gap-2">
                    <HelpCircle className="h-4.5 w-4.5 text-blue-400 shrink-0" />
                    {faq.q}
                  </span>
                  {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                </button>
                {isOpen && (
                  <div className="px-6 pb-4 text-sm text-slate-400 leading-relaxed border-t border-slate-900/50 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

    </div>
  );
};
