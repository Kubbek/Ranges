'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState('');

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-10 p-6">
      <div className="flex flex-col items-center gap-2">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] flex items-center justify-center text-2xl font-extrabold text-[#3a2606] shadow-[0_0_24px_rgba(233,185,73,.25)]">
          ♠
        </div>
        <div className="text-[11px] tracking-[0.25em] text-[#f0c75c] font-bold uppercase opacity-70">Trener zasięgów</div>
        <h1 className="text-2xl font-extrabold">
          Poker <span className="text-[#f0c75c]">Range</span>
        </h1>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md">
        <button
          onClick={() => router.push('/create')}
          className="flex-1 bg-[#16191e] border border-[rgba(255,255,255,.11)] hover:border-[rgba(233,185,73,.28)] hover:text-[#f0c75c] rounded-2xl p-6 font-extrabold transition-all"
        >
          🎙️
          <div className="mt-2 text-sm">Prowadzę sesję</div>
        </button>

        <div className="flex-1 bg-[#16191e] border border-[rgba(255,255,255,.11)] rounded-2xl p-6 flex flex-col gap-3">
          <div className="text-sm font-extrabold text-center">📱 Dołączam</div>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="KOD POKOJU"
            maxLength={4}
            className="bg-[#15181d] border border-[rgba(255,255,255,.11)] rounded-lg px-3 py-2 text-center tracking-[0.3em] font-bold outline-none focus:border-[#f0c75c]"
          />
          <button
            disabled={joinCode.length !== 4}
            onClick={() => router.push(`/play/${joinCode}`)}
            className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] disabled:opacity-30 text-[#3a2606] font-extrabold rounded-lg py-2 text-sm transition-opacity"
          >
            Dołącz
          </button>
        </div>
      </div>
    </main>
  );
}
