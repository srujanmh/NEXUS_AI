"use client";

import { useEffect, useState, useRef } from 'react';
import { Files, UploadCloud, Trash2, FileText, CheckCircle, AlertTriangle, Eye, Loader2 } from 'lucide-react';
import ApiService from '@/lib/api';

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      const data = await ApiService.getDocuments();
      setDocuments(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setSuccess('');
    setUploading(true);

    try {
      await ApiService.uploadDocument(file);
      setSuccess(`${file.name} uploaded and indexed successfully into ChromaDB!`);
      fetchDocuments();
    } catch (err: any) {
      setError(err.message || 'Failed to index file. Make sure it contains text.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await ApiService.deleteDocument(id);
      setDocuments(documents.filter((d) => d.id !== id));
    } catch (e) {
      console.error(e);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="flex flex-col h-full w-full bg-zinc-950 p-8 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 rounded-2xl bg-purple-600/10 border border-purple-500/30">
          <Files className="h-6 w-6 text-purple-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-wider">Document RAG Knowledge Base</h1>
          <p className="text-zinc-500 text-xs">Index documents to enable instant search and chat in conversations</p>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Upload panel */}
        <div className="lg:col-span-1">
          <div className="glass-panel border border-zinc-800 rounded-2xl p-6 shadow-xl text-center">
            <h2 className="text-sm font-semibold text-zinc-300 mb-2">Ingest Knowledge Sources</h2>
            <p className="text-xs text-zinc-500 mb-6">Supports PDF, DOCX, TXT, and Markdown files up to 20MB.</p>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".pdf,.docx,.txt,.md,.markdown"
              className="hidden"
            />

            <button
              onClick={handleUploadClick}
              disabled={uploading}
              className="w-full border-2 border-dashed border-purple-500/30 hover:border-purple-500/60 rounded-xl py-10 flex flex-col items-center justify-center gap-3 bg-purple-950/5 hover:bg-purple-950/10 transition-all duration-300 group cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-10 w-10 text-purple-400 animate-spin" />
              ) : (
                <UploadCloud className="h-10 w-10 text-purple-400 group-hover:scale-110 transition-all duration-300" />
              )}
              <span className="text-xs font-semibold text-zinc-300">
                {uploading ? 'Analyzing and chunking document...' : 'Click to select and upload'}
              </span>
            </button>

            {success && (
              <div className="mt-4 flex items-center gap-2 p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/20 text-emerald-400 text-xs text-left">
                <CheckCircle className="h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            {error && (
              <div className="mt-4 flex items-center gap-2 p-3 rounded-xl bg-red-950/20 border border-red-500/20 text-red-400 text-xs text-left">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        {/* Documents list */}
        <div className="lg:col-span-2">
          <div className="glass-panel border border-zinc-800 rounded-2xl p-6 shadow-xl">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-4">
              Indexed Documents ({documents.length})
            </h2>

            {loading ? (
              <div className="text-center py-12 text-zinc-500 text-sm">
                Querying database files...
              </div>
            ) : documents.length === 0 ? (
              <div className="text-center py-16 text-zinc-500 border border-dashed border-zinc-800 rounded-xl bg-zinc-900/10">
                <FileText className="h-12 w-12 text-zinc-800 mx-auto mb-3" />
                <p className="text-sm font-semibold">No documents indexed</p>
                <p className="text-xs text-zinc-600 mt-1 max-w-xs mx-auto">
                  Documents you upload will appear here after they are indexed into the vector store.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-4 rounded-xl bg-zinc-900/30 border border-zinc-800/60 hover:border-zinc-700 transition-all duration-300 group"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="p-2.5 rounded-lg bg-zinc-800 border border-zinc-700 text-purple-400">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-200 truncate pr-4">{doc.filename}</p>
                        <div className="flex gap-3 text-[10px] text-zinc-500 font-mono mt-1">
                          <span className="uppercase">{doc.file_type}</span>
                          <span>•</span>
                          <span>{formatSize(doc.file_size)}</span>
                          <span>•</span>
                          <span>{new Date(doc.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="p-2 rounded-lg text-zinc-500 hover:bg-red-950/20 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all duration-300"
                        title="Delete Document"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
