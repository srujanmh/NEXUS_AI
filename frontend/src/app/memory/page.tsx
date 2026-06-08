"use client";

import { useEffect, useState } from 'react';
import { BrainCircuit, Search, Plus, Trash2, ShieldCheck, Sparkles, AlertCircle } from 'lucide-react';
import ApiService from '@/lib/api';

export default function MemoryPage() {
  const [memories, setMemories] = useState<any[]>([]);
  const [newFact, setNewFact] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMemories();
  }, []);

  const fetchMemories = async () => {
    try {
      const data = await ApiService.getMemories();
      setMemories(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleAddFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;

    try {
      const added = await ApiService.addMemory(newFact);
      setMemories([added, ...memories]);
      setNewFact('');
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteFact = async (id: string) => {
    try {
      await ApiService.deleteMemory(id);
      setMemories(memories.filter((m) => m.id !== id));
      // Remove from search results too if present
      setSearchResults(searchResults.filter((s) => s.vector_id !== memories.find((m) => m.id === id)?.vector_id));
    } catch (e) {
      console.error(e);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const results = await ApiService.streamPost('/memory/search', { query: searchQuery, limit: 5 }, (chunk) => {
        // Search endpoint returns directly
      });
      // We can also retrieve using standard fetch since it is not a stream
      const response = await fetch(`http://localhost:8000/api/v1/memory/search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('nexus_token')}`
        },
        body: JSON.stringify({ query: searchQuery, limit: 5 })
      });
      const data = await response.json();
      setSearchResults(data);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="flex h-full w-full bg-zinc-950 p-8 overflow-hidden">
      <div className="flex h-full w-full gap-8 overflow-hidden">
        {/* Left Side: Fact List & Addition */}
        <div className="flex-1 flex flex-col h-full min-w-0">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 rounded-2xl bg-purple-600/10 border border-purple-500/30">
              <BrainCircuit className="h-6 w-6 text-purple-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-wider">Long-Term Semantic Memory</h1>
              <p className="text-zinc-500 text-xs">Self-updating context memory bank collected from chats</p>
            </div>
          </div>

          {/* Add Manual Fact Form */}
          <form onSubmit={handleAddFact} className="flex gap-3 mb-6">
            <input
              type="text"
              placeholder="Add a permanent fact manually (e.g. User prefers Python and Kubernetes)..."
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl glass-input text-sm text-zinc-100"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-zinc-100 text-xs font-semibold shadow-lg transition-all duration-300"
            >
              <Plus className="h-4 w-4" />
              <span>Add Fact</span>
            </button>
          </form>

          {/* Memory List Panel */}
          <div className="flex-1 glass-panel border border-zinc-800 rounded-2xl p-6 overflow-hidden flex flex-col">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-4 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-400" />
              <span>Extracted Facts ({memories.length})</span>
            </h2>

            {loading ? (
              <div className="flex-1 flex items-center justify-center text-zinc-500 text-sm">
                Scanning memory index...
              </div>
            ) : memories.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-zinc-500 border border-dashed border-zinc-800 rounded-xl bg-zinc-900/10">
                <BrainCircuit className="h-12 w-12 text-zinc-700 mb-3 animate-pulse" />
                <p className="text-sm font-medium">Memory bank is empty</p>
                <p className="text-xs text-zinc-600 max-w-xs mt-1">
                  Start talking to the assistant. Nexus will scan the context and extract key details automatically!
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-center justify-between p-4 rounded-xl bg-zinc-900/30 border border-zinc-800/60 hover:border-zinc-700 transition-all duration-300 group"
                  >
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span className="text-sm text-zinc-200">{mem.fact_text}</span>
                    </div>
                    <button
                      onClick={() => handleDeleteFact(mem.id)}
                      className="p-2 rounded-lg text-zinc-500 hover:bg-red-950/20 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all duration-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Semantic search tester */}
        <div className="w-80 h-full flex flex-col shrink-0">
          <div className="glass-panel border border-zinc-800 rounded-2xl p-6 h-full flex flex-col overflow-hidden shadow-xl">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-4 flex items-center gap-2">
              <Search className="h-4 w-4 text-purple-400" />
              <span>Semantic Search Vector Matcher</span>
            </h2>
            <p className="text-[10px] text-zinc-500 mb-6">
              Enter a query to find matches by cosine similarity in the vector index database.
            </p>

            <form onSubmit={handleSearch} className="flex gap-2 mb-6">
              <input
                type="text"
                placeholder="Test query semantic lookup..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg glass-input text-xs text-zinc-100"
              />
              <button
                type="submit"
                className="p-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
              >
                <Search className="h-4 w-4" />
              </button>
            </form>

            <div className="flex-1 overflow-y-auto space-y-3">
              {searchResults.length === 0 ? (
                <div className="text-center py-8 text-zinc-600 text-xs">
                  {searchQuery ? 'No close semantic matches found.' : 'Results will display here.'}
                </div>
              ) : (
                searchResults.map((res, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-purple-950/10 border border-purple-500/15">
                    <p className="text-xs text-zinc-200 mb-1">{res.fact}</p>
                    <div className="flex justify-between text-[9px] text-zinc-500 font-mono">
                      <span>ID: {res.vector_id.substring(0, 8)}...</span>
                      <span className="text-purple-400">Match similarity</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
