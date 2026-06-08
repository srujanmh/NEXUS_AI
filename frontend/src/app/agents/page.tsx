"use client";

import { useState, useRef, useEffect } from 'react';
import { 
  Users, 
  Play, 
  Terminal, 
  CheckCircle, 
  Sparkles, 
  Cpu, 
  Search, 
  Code, 
  ChevronRight, 
  Loader2,
  FileText
} from 'lucide-react';
import ApiService from '@/lib/api';

export default function AgentsPage() {
  const [task, setTask] = useState('');
  const [loading, setLoading] = useState(false);
  const [steps, setSteps] = useState<any[]>([]);
  const [reportText, setReportText] = useState('');
  const responseEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    responseEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [reportText, steps]);

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task.trim()) return;

    setLoading(true);
    setSteps([]);
    setReportText('');

    const provider = localStorage.getItem('nexus_provider') || 'openai';
    const model = localStorage.getItem('nexus_model') || 'gpt-4o-mini';

    try {
      await ApiService.streamPost(
        '/agents/run',
        { task, provider, model },
        (chunk) => {
          if (chunk.agent) {
            // Status update
            setSteps((prev) => {
              // Check if step from same agent already exists
              const existingIdx = prev.findIndex((s) => s.agent === chunk.agent);
              if (existingIdx !== -1) {
                const updated = [...prev];
                updated[existingIdx] = { ...updated[existingIdx], message: chunk.message, next: chunk.next };
                return updated;
              } else {
                return [...prev, { agent: chunk.agent, message: chunk.message, next: chunk.next }];
              }
            });
          } else if (typeof chunk === 'string') {
            // Final report stream tokens
            setReportText((prev) => prev + chunk);
          } else if (chunk.done) {
            // Complete
          }
        }
      );
    } catch (e) {
      console.error(e);
      setSteps((prev) => [...prev, { agent: 'System', message: 'Error occurred during agent workflow execution.' }]);
    } finally {
      setLoading(false);
    }
  };

  const getAgentIcon = (agentName: string) => {
    const name = agentName.toLowerCase();
    if (name.includes('plan')) return <Terminal className="h-5 w-5 text-blue-400" />;
    if (name.includes('research')) return <Search className="h-5 w-5 text-amber-400" />;
    if (name.includes('code') || name.includes('cod')) return <Code className="h-5 w-5 text-emerald-400" />;
    if (name.includes('devops')) return <Cpu className="h-5 w-5 text-pink-400" />;
    return <Sparkles className="h-5 w-5 text-purple-400" />;
  };

  return (
    <div className="flex h-full w-full bg-zinc-950 p-8 overflow-hidden">
      <div className="flex flex-col h-full w-full overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6 shrink-0">
          <div className="p-3 rounded-2xl bg-purple-600/10 border border-purple-500/30">
            <Users className="h-6 w-6 text-purple-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wider">Multi-Agent Workflow Cockpit</h1>
            <p className="text-zinc-500 text-xs">Run orchestrators routing tasks between specialist agents</p>
          </div>
        </div>

        {/* Input prompt */}
        <form onSubmit={handleExecute} className="flex gap-3 mb-6 shrink-0 max-w-4xl w-full">
          <input
            type="text"
            placeholder="Describe a complex project task (e.g. Research current state of AWS EKS deployments, write setup script, and draft config checklist)..."
            value={task}
            onChange={(e) => setTask(e.target.value)}
            disabled={loading}
            className="flex-1 px-4 py-3 rounded-xl glass-input text-sm text-zinc-100 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !task.trim()}
            className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-zinc-100 text-xs font-semibold shadow-lg transition-all duration-300 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            <span>{loading ? 'Executing...' : 'Execute Run'}</span>
          </button>
        </form>

        {/* Display Area */}
        <div className="flex-1 flex gap-6 overflow-hidden min-h-0">
          
          {/* Agent Steps log (Left) */}
          <div className="w-80 h-full glass-panel border border-zinc-800 rounded-2xl p-5 flex flex-col shrink-0 overflow-hidden">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-4 flex items-center gap-2">
              <Terminal className="h-4 w-4 text-purple-400" />
              <span>Orchestrator Logs</span>
            </h2>

            {steps.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-center text-xs text-zinc-600 p-4">
                Execute a run to witness agent interactions in real-time.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                {steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-zinc-900/40 border border-zinc-800/80 space-y-2 relative"
                  >
                    <div className="flex items-center gap-2">
                      {getAgentIcon(step.agent)}
                      <span className="text-xs font-semibold text-zinc-300">{step.agent}</span>
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-500 ml-auto" />
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed font-mono whitespace-pre-wrap">{step.message}</p>
                    {step.next && (
                      <div className="flex items-center gap-1.5 text-[9px] text-purple-400 font-mono">
                        <span>Routes next to:</span>
                        <span className="capitalize">{step.next}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Final report stream panel (Right) */}
          <div className="flex-1 h-full glass-panel border border-zinc-800 rounded-2xl p-6 flex flex-col overflow-hidden relative">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-4 flex items-center gap-2 shrink-0">
              <FileText className="h-4 w-4 text-purple-400" />
              <span>Synthesized Response Report</span>
            </h2>

            <div className="flex-1 overflow-y-auto pr-2 min-h-0 bg-zinc-900/10 rounded-xl p-4 border border-zinc-900">
              {!reportText ? (
                <div className="h-full flex items-center justify-center text-zinc-600 text-sm">
                  {loading ? 'Synthesizing final document...' : 'Final output report will stream here.'}
                </div>
              ) : (
                <div className="prose prose-invert max-w-none text-zinc-300 text-sm leading-relaxed whitespace-pre-wrap font-mono">
                  {reportText}
                </div>
              )}
              <div ref={responseEndRef} />
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
