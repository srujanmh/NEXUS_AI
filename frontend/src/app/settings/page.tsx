"use client";

import { useEffect, useState } from 'react';
import { Settings, Save, Cpu } from 'lucide-react';

export default function SettingsPage() {
  const [provider, setProvider] = useState('openai');
  const [model, setModel] = useState('gpt-4o-mini');
  const [customModel, setCustomModel] = useState('');
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [customKey, setCustomKey] = useState('');
  const [saved, setSaved] = useState(false);

  const getModelOptions = (prov: string) => {
    switch (prov) {
      case 'openai':
        return [
          { value: 'gpt-4o-mini', label: 'GPT-4o Mini (Default)' },
          { value: 'gpt-4o', label: 'GPT-4o' }
        ];
      case 'gemini':
        return [
          { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
          { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
          { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
          { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' },
          { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
          { value: 'gemini-flash-latest', label: 'Gemini Flash (Latest)' },
          { value: 'gemini-pro-latest', label: 'Gemini Pro (Latest)' },
          { value: 'gemini-1.0-pro', label: 'Gemini 1.0 Pro' }
        ];
      case 'claude':
        return [
          { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' }
        ];
      case 'ollama':
        return [
          { value: 'llama3', label: 'Llama 3 (Local)' },
          { value: 'mistral', label: 'Mistral (Local)' },
          { value: 'codellama', label: 'CodeLlama (Local)' }
        ];
      default:
        return [];
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const p = localStorage.getItem('nexus_provider') || 'openai';
      const m = localStorage.getItem('nexus_model') || 'gpt-4o-mini';
      setProvider(p);
      
      const opts = getModelOptions(p);
      const isPredefined = opts.some(opt => opt.value === m);
      
      if (isPredefined) {
        setModel(m);
        setUseCustomModel(false);
      } else {
        setModel('custom');
        setCustomModel(m);
        setUseCustomModel(true);
      }
    }
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalModel = useCustomModel ? customModel.trim() : model;
    
    if (typeof window !== 'undefined') {
      localStorage.setItem('nexus_provider', provider);
      localStorage.setItem('nexus_model', finalModel);
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleProviderChange = (newProvider: string) => {
    setProvider(newProvider);
    setUseCustomModel(false);
    
    // Auto set defaults
    if (newProvider === 'openai') setModel('gpt-4o-mini');
    else if (newProvider === 'gemini') setModel('gemini-2.5-flash');
    else if (newProvider === 'claude') setModel('claude-3-5-sonnet-20241022');
    else if (newProvider === 'ollama') setModel('llama3');
  };

  return (
    <div className="flex flex-col h-full w-full bg-zinc-950 p-8 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 rounded-2xl bg-purple-600/10 border border-purple-500/30">
          <Settings className="h-6 w-6 text-purple-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-wider">Model Configuration Settings</h1>
          <p className="text-zinc-500 text-xs">Configure the engine running under your Nexus workspaces</p>
        </div>
      </div>

      {/* Main Settings Card */}
      <div className="max-w-2xl w-full p-8 rounded-2xl glass-card border border-zinc-800 shadow-xl">
        <form onSubmit={handleSave} className="space-y-6">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">Default LLM Provider</label>
            <select
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-purple-500"
            >
              <option value="openai">OpenAI (GPT Models)</option>
              <option value="gemini">Google Gemini (Native Multimodal)</option>
              <option value="claude">Anthropic Claude</option>
              <option value="ollama">Ollama (Local Offline Models)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">Default Model</label>
            <select
              value={model}
              onChange={(e) => {
                const val = e.target.value;
                setModel(val);
                if (val === 'custom') {
                  setUseCustomModel(true);
                  setCustomModel('');
                } else {
                  setUseCustomModel(false);
                }
              }}
              className="w-full py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-purple-500"
            >
              {getModelOptions(provider).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              <option value="custom">Custom Model ID...</option>
            </select>
          </div>

          {useCustomModel && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">Custom Model Identifier</label>
              <input
                type="text"
                required
                placeholder="e.g. gemini-1.5-flash-latest or gemini-pro"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                className="w-full py-3 px-4 rounded-xl glass-input text-sm text-zinc-100"
              />
              <p className="text-[10px] text-zinc-500 mt-2 font-mono">
                Enter the exact identifier code required by the provider endpoint.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">Workspace Isolation Token</label>
            <input
              type="password"
              placeholder="••••••••••••••••"
              value={customKey}
              onChange={(e) => setCustomKey(e.target.value)}
              className="w-full py-3 px-4 rounded-xl glass-input text-sm text-zinc-100"
            />
            <p className="text-[10px] text-zinc-500 mt-2 font-mono">
              Optional override token used to isolate server-side processing context.
            </p>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-zinc-800">
            <span className="text-xs text-zinc-500 font-mono">Changes apply to new chat workspace rooms.</span>
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-zinc-100 text-xs font-semibold shadow-lg transition-all duration-300"
            >
              {saved ? 'Preferences Saved!' : 'Save Configuration'}
              {!saved && <Save className="h-4 w-4" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
