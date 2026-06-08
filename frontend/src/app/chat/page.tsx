"use client";

import { useEffect, useState, useRef } from 'react';
import { 
  MessageSquare, 
  Send, 
  Trash2, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  FileText, 
  Bot, 
  Cpu, 
  Sparkles,
  ChevronRight,
  Plus,
  Loader2
} from 'lucide-react';
import ApiService from '@/lib/api';

function formatMessageContent(content: string) {
  if (!content) return null;

  // Split by code blocks first
  const parts = content.split(/(```[\s\S]*?```)/g);

  return parts.map((part, index) => {
    // If it's a code block
    if (part.startsWith('```') && part.endsWith('```')) {
      const codeLines = part.slice(3, -3).trim().split('\n');
      const language = codeLines[0] && codeLines[0].length < 15 ? codeLines[0] : '';
      const code = language ? codeLines.slice(1).join('\n') : codeLines.join('\n');

      return (
        <pre key={index} className="my-3 p-4 bg-zinc-950/80 border border-zinc-800 rounded-xl overflow-x-auto font-mono text-xs text-purple-300">
          {language && <div className="text-[10px] text-zinc-500 uppercase tracking-widest mb-2 border-b border-zinc-900 pb-1 font-sans">{language}</div>}
          <code>{code}</code>
        </pre>
      );
    }

    // Process inline elements: bold, links, lists
    const lines = part.split('\n');
    return (
      <div key={index} className="space-y-1">
        {lines.map((line, lIdx) => {
          let cleanLine = line;
          
          // Check for bullet points
          const isBullet = cleanLine.trim().startsWith('* ') || cleanLine.trim().startsWith('- ');
          if (isBullet) {
            cleanLine = cleanLine.replace(/^[\s]*[-*]\s+/, '');
          }

          // Parse inline links, image tags, bold text, and raw URLs
          const inlineRegex = /(\*\*.*?\*\*|!\[.*?\]\(.*?\)|\[.*?\]\(.*?\)|https?:\/\/[^\s\)]+|www\.[^\s\)]+)/g;
          const segments = cleanLine.split(inlineRegex);

          const formattedLine = segments.map((seg, sIdx) => {
            if (seg.startsWith('**') && seg.endsWith('**')) {
              return <strong key={sIdx} className="font-semibold text-zinc-100">{seg.slice(2, -2)}</strong>;
            }
            if (seg.startsWith('![') && seg.includes('](')) {
              const labelMatch = seg.match(/!\[(.*?)\]/);
              const urlMatch = seg.match(/\((.*?)\)/);
              if (labelMatch && urlMatch) {
                return (
                  <div key={sIdx} className="my-4 rounded-2xl overflow-hidden border border-zinc-800/80 bg-zinc-950/60 p-2 shadow-2xl max-w-xl transition-all duration-300 hover:scale-[1.01] hover:border-purple-500/30">
                    <img
                      src={urlMatch[1]}
                      alt={labelMatch[1]}
                      className="w-full h-auto rounded-xl object-cover max-h-[350px]"
                      loading="lazy"
                    />
                    <div className="text-[10px] text-zinc-500 font-mono mt-2 text-center uppercase tracking-wider">Generated Image: "{labelMatch[1]}"</div>
                  </div>
                );
              }
            }
            if (seg.startsWith('[') && seg.includes('](')) {
              const labelMatch = seg.match(/\[(.*?)\]/);
              const urlMatch = seg.match(/\((.*?)\)/);
              if (labelMatch && urlMatch) {
                return (
                  <a
                    key={sIdx}
                    href={urlMatch[1]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-purple-400 hover:text-purple-300 hover:underline font-medium break-all"
                  >
                    {labelMatch[1]}
                  </a>
                );
              }
            }
            if (seg.startsWith('http://') || seg.startsWith('https://') || seg.startsWith('www.')) {
              const href = seg.startsWith('www.') ? `https://${seg}` : seg;
              return (
                <a
                  key={sIdx}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-400 hover:text-purple-300 hover:underline font-medium break-all"
                >
                  {seg}
                </a>
              );
            }
            return seg;
          });

          if (isBullet) {
            return (
              <ul key={lIdx} className="list-disc pl-5 my-0.5 text-zinc-300">
                <li>{formattedLine}</li>
              </ul>
            );
          }

          return <p key={lIdx} className="min-h-[1rem]">{formattedLine}</p>;
        })}
      </div>
    );
  });
}

export default function ChatPage() {
  const [chats, setChats] = useState<any[]>([]);
  const [activeChat, setActiveChat] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamText, setStreamText] = useState('');
  
  // RAG Focus States
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [ragEnabled, setRagEnabled] = useState(false);

  // Voice States
  const [voiceInputActive, setVoiceInputActive] = useState(false);
  const [voiceOutputActive, setVoiceOutputActive] = useState(false);

  // Refs
  const messageEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    fetchChats();
    fetchDocuments();
    initializeSpeechRecognition();
  }, []);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamText]);

  const fetchChats = async () => {
    try {
      const data = await ApiService.getChats();
      setChats(data);
      if (data.length > 0 && !activeChat) {
        selectChat(data[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchDocuments = async () => {
    try {
      const data = await ApiService.getDocuments();
      setDocuments(data);
    } catch (e) {
      console.error(e);
    }
  };

  const selectChat = async (chatId: string) => {
    setStreamText('');
    try {
      const chatDetail = await ApiService.getChatDetail(chatId);
      setActiveChat(chatDetail);
      setMessages(chatDetail.messages || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateChat = async () => {
    const title = `Chat Workspace ${chats.length + 1}`;
    try {
      const newChat = await ApiService.createChat(title);
      setChats([newChat, ...chats]);
      selectChat(newChat.id);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteChat = async (chatId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await ApiService.deleteChat(chatId);
      const remaining = chats.filter((c) => c.id !== chatId);
      setChats(remaining);
      if (activeChat?.id === chatId) {
        setActiveChat(null);
        setMessages([]);
        if (remaining.length > 0) {
          selectChat(remaining[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Web Speech API: Text-to-Speech (TTS)
  const speakText = (text: string) => {
    if (!voiceOutputActive || typeof window === 'undefined') return;
    window.speechSynthesis.cancel(); // cancel current speak
    const cleanText = text.replace(/[*#`_\-]/g, ''); // strip markdown chars
    const utterance = new SpeechSynthesisUtterance(cleanText);
    window.speechSynthesis.speak(utterance);
  };

  // Web Speech API: Speech-to-Text (STT)
  const initializeSpeechRecognition = () => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-US';

        rec.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setInput((prev) => prev + ' ' + transcript);
          setVoiceInputActive(false);
        };

        rec.onerror = () => {
          setVoiceInputActive(false);
        };

        rec.onend = () => {
          setVoiceInputActive(false);
        };

        recognitionRef.current = rec;
      }
    }
  };

  const toggleVoiceInput = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition is not supported in this browser.");
      return;
    }

    if (voiceInputActive) {
      recognitionRef.current.stop();
      setVoiceInputActive(false);
    } else {
      setVoiceInputActive(true);
      recognitionRef.current.start();
    }
  };

  // Send Message Stream Trigger
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeChat) return;

    const userQuery = input;
    setInput('');
    setLoading(true);
    setStreamText('');

    // Optimistically update UI with user message
    const userMsgObj = { id: Math.random().toString(), role: 'user', content: userQuery, created_at: new Date() };
    setMessages((prev) => [...prev, userMsgObj]);

    // Automatically update generic title based on the first query
    const isDefaultTitle = activeChat.title && (
      activeChat.title.startsWith("Chat Workspace") || 
      activeChat.title === "No active workspace"
    );
    const isFirstMessage = messages.length === 0;

    if (isDefaultTitle && isFirstMessage) {
      let newTitle = userQuery.trim();
      if (newTitle.length > 28) {
        newTitle = newTitle.substring(0, 25).trim() + "...";
      }
      newTitle = newTitle.charAt(0).toUpperCase() + newTitle.slice(1);

      ApiService.updateChatTitle(activeChat.id, newTitle)
        .then(() => {
          setActiveChat((prev: any) => prev ? { ...prev, title: newTitle } : prev);
          setChats((prevChats: any[]) => prevChats.map(c => c.id === activeChat.id ? { ...c, title: newTitle } : c));
        })
        .catch((err) => console.error("Failed to update chat title:", err));
    }

    try {
      const provider = localStorage.getItem('nexus_provider') || 'openai';
      const model = localStorage.getItem('nexus_model') || 'gpt-4o-mini';
      let accumulatedResponse = '';

      if (ragEnabled) {
        // Run RAG Endpoint
        await ApiService.streamPost(
          `/documents/query/${activeChat.id}`,
          { query: userQuery, document_id: selectedDocId || null, provider, model },
          (chunk) => {
            if (chunk.sources) {
              // Sources array parsed (Optional metadata display)
            }
            if (chunk.token) {
              accumulatedResponse += chunk.token;
              setStreamText((prev) => prev + chunk.token);
            }
            if (chunk.done) {
              // Complete
            }
          }
        );
      } else {
        // Run regular Chat Endpoint
        await ApiService.streamPost(
          `/chat/${activeChat.id}/stream`,
          { message: userQuery, provider, model },
          (chunk) => {
            if (chunk.token) {
              accumulatedResponse += chunk.token;
              setStreamText((prev) => prev + chunk.token);
            }
          }
        );
      }

      // Update message history
      setMessages((prev) => [
        ...prev,
        { id: Math.random().toString(), role: 'assistant', content: accumulatedResponse, created_at: new Date() }
      ]);
      setStreamText('');

      // Voice TTS read
      if (voiceOutputActive) {
        speakText(accumulatedResponse);
      }

      // Trigger semantic memory extraction in background
      fetch(`http://localhost:8000/api/v1/memory/extract/${activeChat.id}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('nexus_token')}`
        }
      }).catch(() => {});

    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full w-full bg-zinc-950 overflow-hidden">
      {/* Side Pane: Chats History */}
      <div className="w-80 h-full border-r border-zinc-900 bg-zinc-950/60 flex flex-col shrink-0">
        <div className="p-4 border-b border-zinc-900 flex justify-between items-center gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Chats History</h2>
          <button
            onClick={handleCreateChat}
            className="p-1.5 rounded-lg border border-purple-500/20 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 transition-all duration-300"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {chats.map((c) => {
            const isActive = activeChat?.id === c.id;
            return (
              <div
                key={c.id}
                onClick={() => selectChat(c.id)}
                className={`flex items-center justify-between p-3 rounded-xl cursor-pointer group transition-all duration-300 ${
                  isActive 
                    ? 'bg-purple-950/15 border border-purple-500/20 text-purple-300' 
                    : 'hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-3 truncate min-w-0">
                  <MessageSquare className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-medium truncate">{c.title}</span>
                </div>
                <button
                  onClick={(e) => handleDeleteChat(c.id, e)}
                  className="p-1.5 rounded-lg text-zinc-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all duration-300"
                >
                  <Trash2 className="h-4.5 w-4.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Panel: Conversation Window */}
      <div className="flex-1 h-full flex flex-col overflow-hidden bg-zinc-950/40 relative">
        
        {/* RAG Context bar */}
        <div className="p-4 border-b border-zinc-900 bg-zinc-900/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Bot className="h-5 w-5 text-purple-500" />
            <span className="text-sm font-semibold text-zinc-200">{activeChat?.title || 'No active workspace'}</span>
          </div>

          <div className="flex items-center gap-4">
            {/* RAG Focus Config */}
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ragEnabled}
                  onChange={(e) => setRagEnabled(e.target.checked)}
                  className="rounded border-zinc-700 bg-zinc-800 accent-purple-500 text-purple-500"
                />
                <span className="text-xs text-zinc-400 select-none">RAG Document Chat</span>
              </label>

              {ragEnabled && (
                <select
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="py-1 px-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-200"
                >
                  <option value="">Query all docs</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.filename}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Voice Synthesis Toggle */}
            <button
              onClick={() => setVoiceOutputActive(!voiceOutputActive)}
              className={`p-2 rounded-lg border transition-all duration-300 ${
                voiceOutputActive 
                  ? 'bg-purple-600/10 border-purple-500/30 text-purple-400' 
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500'
              }`}
              title={voiceOutputActive ? "Voice Response ON" : "Voice Response OFF"}
            >
              {voiceOutputActive ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 && !streamText && (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-zinc-500">
              <Sparkles className="h-10 w-10 text-purple-500/20 mb-3 animate-pulse" />
              <h3 className="text-md font-semibold text-zinc-300">Start a new dialogue session</h3>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                Interact with the models. Ask general questions, upload documents for RAG, or execute multi-agent steps.
              </p>
            </div>
          )}

          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div key={m.id} className={`flex gap-4 ${isUser ? 'justify-end' : ''}`}>
                <div className={`flex gap-3 max-w-[80%] ${isUser ? 'flex-row-reverse' : ''}`}>
                  {/* Icon */}
                  <div className={`p-2 rounded-xl h-10 w-10 flex items-center justify-center shrink-0 border ${
                    isUser 
                      ? 'bg-purple-600/10 border-purple-500/20 text-purple-400' 
                      : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                  }`}>
                    {isUser ? <ChevronRight className="h-5 w-5" /> : <Cpu className="h-5 w-5" />}
                  </div>

                  {/* Body text */}
                  <div className={`p-4 rounded-2xl text-sm ${
                    isUser 
                      ? 'bg-purple-600/10 border border-purple-500/20 text-purple-100' 
                      : 'bg-zinc-900/40 border border-zinc-800/80 text-zinc-200'
                  }`}>
                    <div className="leading-relaxed space-y-1">{formatMessageContent(m.content)}</div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Streaming chunk indicator */}
          {streamText && (
            <div className="flex gap-4">
              <div className="flex gap-3 max-w-[80%]">
                <div className="p-2 rounded-xl h-10 w-10 flex items-center justify-center bg-zinc-800 border border-zinc-700 text-zinc-300">
                  <Loader2 className="h-5 w-5 animate-spin text-purple-400" />
                </div>
                <div className="p-4 rounded-2xl bg-zinc-900/40 border border-zinc-800/80 text-zinc-200">
                  <div className="leading-relaxed space-y-1">{formatMessageContent(streamText)}</div>
                </div>
              </div>
            </div>
          )}
          <div ref={messageEndRef} />
        </div>

        {/* Input Controller bar */}
        <div className="p-6 border-t border-zinc-900 bg-zinc-950">
          <form onSubmit={handleSendMessage} className="flex gap-3 items-center max-w-4xl mx-auto">
            {/* Voice Speech Recognition input */}
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`p-3.5 rounded-xl border transition-all duration-300 ${
                voiceInputActive 
                  ? 'bg-red-500/20 border-red-500/40 text-red-400 animate-pulse' 
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Voice Input"
            >
              {voiceInputActive ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            {/* Input field */}
            <div className="flex-1 relative">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={voiceInputActive ? "Listening..." : "Message Nexus AI assistant..."}
                disabled={loading || !activeChat}
                className="w-full py-3.5 pl-4 pr-12 rounded-xl glass-input text-sm text-zinc-100 disabled:opacity-50"
              />
            </div>

            {/* Send button */}
            <button
              type="submit"
              disabled={loading || !input.trim() || !activeChat}
              className="p-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-zinc-100 shadow-lg transition-all duration-300 disabled:opacity-40"
            >
              <Send className="h-5 w-5" />
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}
