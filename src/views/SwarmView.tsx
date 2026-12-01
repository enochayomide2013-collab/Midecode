import { useState } from 'react';
import { Cpu, Play, CheckCircle, Shield, Zap, Sparkles, Terminal, Copy, Check } from 'lucide-react';
import { useMideo } from '../context/MideoContext';

export function SwarmView() {
  const { notify } = useMideo();
  const [projectTitle, setProjectTitle] = useState('MideoCode Full-Stack Application');
  const [description, setDescription] = useState('React Vite frontend with Node.js Express backend and SQLite/Local datastore.');
  const [codeSnippet, setCodeSnippet] = useState(`// Example codebase to analyze\nfunction processUserData(input) {\n  const data = JSON.parse(input);\n  return data.score * 10;\n}`);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'synthesis' | 'architect' | 'security' | 'performance'>('synthesis');
  const [report, setReport] = useState<{
    architect: string;
    security: string;
    performance: string;
    masterSynthesis: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const runSwarm = async () => {
    if (!codeSnippet.trim() && !description.trim()) {
      notify('error', 'Please provide code or project description for the Autonomous Swarm.');
      return;
    }
    setLoading(true);
    setReport(null);
    try {
      const token = localStorage.getItem('mideocode_session_token') || sessionStorage.getItem('mideocode_session_token');
      const res = await fetch('/api/ai/swarm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          projectTitle,
          description,
          code: codeSnippet,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Autonomous Swarm analysis failed.');
      setReport(data);
      setActiveTab('synthesis');
      notify('success', 'Autonomous 3-Agent Swarm successfully completed analysis!');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to run Swarm.');
    } finally {
      setLoading(false);
    }
  };

  const copySynthesis = () => {
    if (!report?.masterSynthesis) return;
    navigator.clipboard.writeText(report.masterSynthesis);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    notify('success', 'Copied Master Synthesis to clipboard!');
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <Cpu className="w-4 h-4" /> Autonomous AI Swarm
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Multi-Agent Parallel Engineering Swarm
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Deploy parallel AI agents (Architect, Security, and Performance Optimizer) to analyze your codebase simultaneously.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4 bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Terminal className="w-4 h-4 text-blue-500" /> Swarm Configuration
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Project Title</label>
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">System Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Code snippet / Architecture</label>
            <textarea
              rows={8}
              value={codeSnippet}
              onChange={(e) => setCodeSnippet(e.target.value)}
              className="w-full font-mono text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            onClick={runSwarm}
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-blue-600/20"
          >
            {loading ? <Cpu className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
            {loading ? 'Swarm Agents Analyzing in Parallel...' : 'Deploy 3-Agent AI Swarm'}
          </button>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {!report && !loading && (
            <div className="h-full min-h-[400px] bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center text-center">
              <Cpu className="w-12 h-12 text-blue-500/40 mb-3 animate-pulse" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Ready for Parallel Swarm Analysis</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
                Configure your target code and click deploy to dispatch the Architect, Security, and Performance Optimizer AI agents.
              </p>
            </div>
          )}

          {loading && (
            <div className="h-full min-h-[400px] bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center text-center space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-blue-500 animate-ping" />
                <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping delay-100" />
                <span className="w-3 h-3 rounded-full bg-amber-500 animate-ping delay-200" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Autonomous Agents Working in Parallel...</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Agent 1 (Architect), Agent 2 (Security), and Agent 3 (Performance) are analyzing your code simultaneously.
              </p>
            </div>
          )}

          {report && !loading && (
            <div className="bg-white dark:bg-[#0B101D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('synthesis')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      activeTab === 'synthesis' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Master Synthesis
                  </button>
                  <button
                    onClick={() => setActiveTab('architect')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeTab === 'architect' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Architect Agent
                  </button>
                  <button
                    onClick={() => setActiveTab('security')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeTab === 'security' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" /> Security Agent
                  </button>
                  <button
                    onClick={() => setActiveTab('performance')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeTab === 'performance' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" /> Performance Agent
                  </button>
                </div>
                {activeTab === 'synthesis' && (
                  <button
                    onClick={copySynthesis}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Synthesis'}
                  </button>
                )}
              </div>

              <div className="prose dark:prose-invert max-w-none text-xs sm:text-sm leading-relaxed overflow-y-auto max-h-[500px] whitespace-pre-wrap font-mono">
                {activeTab === 'synthesis' && report.masterSynthesis}
                {activeTab === 'architect' && report.architect}
                {activeTab === 'security' && report.security}
                {activeTab === 'performance' && report.performance}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
