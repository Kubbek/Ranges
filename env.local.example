'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { generateRoomCode } from '@/lib/grid';

export default function CreateSessionPage() {
  const router = useRouter();
  const [status, setStatus] = useState('Przygotowuję sesję…');

  useEffect(() => {
    let cancelled = false;

    async function run() {
      // Host nie musi zakładać konta — logujemy go anonimowo (Supabase Anonymous Auth),
      // żeby polityki RLS (host_id = auth.uid()) miały sens bez ekranu logowania.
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

      // Generujemy unikalny kod pokoju (próbujemy kilka razy w razie kolizji).
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateRoomCode(4);
        const { error } = await supabase.from('sessions').insert({
          code,
          host_id: userData.user.id,
          status: 'open',
        });
        if (!error) {
          if (!cancelled) router.replace(`/host/${code}`);
          return;
        }
        // jeśli kolizja kodu (unique constraint), próbujemy ponownie
      }
      if (!cancelled) setStatus('Nie udało się utworzyć sesji — spróbuj ponownie.');
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-[#8a949d] text-sm">{status}</div>
    </main>
  );
}
