"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Cpu } from 'lucide-react';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    router.push('/chat');
  }, [router]);

  return (
    <div className="flex h-screen w-full items-center justify-center bg-zinc-950 text-zinc-100">
      <div className="flex flex-col items-center gap-3">
        <Cpu className="h-10 w-10 animate-spin text-purple-500" />
        <h2 className="text-lg font-medium tracking-widest text-purple-400 animate-pulse">Loading Workspace...</h2>
      </div>
    </div>
  );
}
