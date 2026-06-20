'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { generateRoomCode } from '@/lib/grid';

export default function CreateSessionPage() {
  const router = useRouter();
  const [unlocked, setUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState('');

  async function checkPassword() {
    if (!passwordInput.trim()) return;
    setChecking(true);
    setPasswordError(null);
    try {
      const res = await fetch('/api/verify-host-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setUnlocked(true);
        runCreateFlow();
      } else {
        setPasswordError(data.error || 'Błędny kod.');
      }
    } catch {
      setPasswordError('Błąd połączenia. Spróbuj ponownie.');
    } finally {
      setChecking(false);
    }
  }

  async function runCreateFlow() {
    setStatus('Przygotowuję sesję…');

    let { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) {
        setStatus('Błąd logowania: ' + error.message);
        return;
      }
      userData = { user: data.user };
    }
    if (!userData.user) return;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRoomCode(4);
      const { error } = await supabase.from('sessions').insert({
        code,
        host_id: userData.user.id,
        status: 'open',
      });
      if (!error) {
        router.replace(`/host/${code}`);
        return;
      }
    }
    setStatus('Nie udało się utworzyć sesji — spróbuj ponownie.');
  }

  if (!unlocked) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        <div className="text-[11px] tracking-[0.25em] text-[#f0c75c] font-bold uppercase opacity-70">
          Dostęp dla prowadzących
        </div>
        <input
          type="password"
          value={passwordInput}
          onChange={(e) => setPasswordInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && checkPassword()}
          placeholder="Kod dostępu"
          autoFocus
          className="bg-[#15181d] border border-[rgba(255,255,255,.11)] rounded-lg px-4 py-3 text-center outline-none focus:border-[#f0c75c] w-full max-w-xs tracking-widest"
        />
        {passwordError && <div className="text-[#f87171] text-xs">{passwordError}</div>}
        <button
          disabled={!passwordInput.trim() || checking}
          onClick={checkPassword}
          className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] disabled:opacity-30 text-[#3a2606] font-extrabold rounded-lg px-6 py-3 text-sm"
        >
          {checking ? 'Sprawdzam…' : 'Wejdź'}
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-[#8a949d] text-sm">{status}</div>
    </main>
  );
}
