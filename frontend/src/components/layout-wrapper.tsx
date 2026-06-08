"use client";

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { 
  MessageSquare, 
  BrainCircuit, 
  Files, 
  Users, 
  Settings, 
  LogOut, 
  Terminal,
  User as UserIcon,
  Cpu
} from 'lucide-react';
import ApiService from '@/lib/api';

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  const isAuthPage = pathname === '/login' || pathname === '/signup';

  useEffect(() => {
    async function checkAuth() {
      if (isAuthPage) {
        setLoading(false);
        return;
      }

      try {
        const userData = await ApiService.getMe();
        setUser(userData);
        setLoading(false);
      } catch (err) {
        // Token invalid or missing, redirect to login
        router.push('/login');
      }
    }
    checkAuth();
  }, [pathname, router, isAuthPage]);

  const handleLogout = () => {
    ApiService.logout();
    router.push('/login');
  };

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950 text-zinc-100">
        <div className="flex flex-col items-center gap-3">
          <Cpu className="h-10 w-10 animate-spin text-purple-500" />
          <h2 className="text-lg font-medium tracking-widest text-purple-400 animate-pulse">NEXUS AI</h2>
        </div>
      </div>
    );
  }

  if (isAuthPage) {
    return <>{children}</>;
  }

  const menuItems = [
    { name: 'Chat Workspace', href: '/chat', icon: MessageSquare },
    { name: 'LLM Settings', href: '/settings', icon: Settings },
  ];

  return (
    <div className="flex h-screen w-screen bg-zinc-950 text-zinc-100 overflow-hidden radial-glow">
      {/* Sidebar */}
      <aside className="w-64 h-full flex flex-col glass-panel border-r border-zinc-800 z-10">
        {/* Brand */}
        <div className="p-6 border-b border-zinc-800 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-purple-600/10 border border-purple-500/20">
            <Cpu className="h-6 w-6 text-purple-500" />
          </div>
          <div>
            <h1 className="text-md font-bold tracking-wider bg-gradient-to-r from-purple-400 to-indigo-400 bg-clip-text text-transparent">
              NEXUS AI
            </h1>
            <p className="text-[10px] text-zinc-500 font-mono">v1.0.0-PROD</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-6 space-y-1">
          {menuItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 ${
                  isActive
                    ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                    : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-200'
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-purple-400' : ''}`} />
                <span className="text-sm font-medium">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Info / Profile */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-900/20 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-zinc-800 border border-zinc-700">
              <UserIcon className="h-4 w-4 text-zinc-300" />
            </div>
            <div className="truncate">
              <p className="text-xs font-semibold text-zinc-200 truncate">{user?.full_name || 'Guest User'}</p>
              <p className="text-[10px] text-zinc-500 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-2 rounded-xl text-xs font-medium bg-red-950/20 text-red-400 border border-red-500/20 hover:bg-red-500/10 hover:text-red-300 transition-all duration-300"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 h-full flex flex-col overflow-hidden relative">
        {children}
      </main>
    </div>
  );
}
