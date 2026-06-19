'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { generateDeviceId, compareToTarget } from '@/lib/grid';
import RangeGrid from '@/components/RangeGrid';
import type { SessionRow, PlayerRow, RoundRow, RangeRow, RangeData, CompareResult } from '@/lib/types';

const DEVICE_ID_KEY = 'prg-device-id';

export default function PlayPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code || '').toUpperCase();

  const [session, setSession] = useState<SessionRow | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [deviceId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    let id = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = generateDeviceId();
      window.localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  });

  const [nameInput, setNameInput] = useState('');
  const [player, setPlayer] = useState<PlayerRow | null>(null);

  const [round, setRound] = useState<RoundRow | null>(null);
  const [rangeName, setRangeName] = useState<string>('');
  const lastRoundId = useRef<string | null>(null);

  const [mySelected, setMySelected] = useState<RangeData>({});
  const [submitted, setSubmitted] = useState(false);
  const [myCheck, setMyCheck] = useState<CompareResult | null>(null);
  const [myPercent, setMyPercent] = useState<number | null>(null);

  // --- Wczytanie sesji ---
  useEffect(() => {
    if (!code) return;
    (async () => {
      const { data, error } = await supabase.from('sessions').select('*').eq('code', code).maybeSingle();
      if (error || !data) {
        setLoadError('Nie znaleziono sesji o kodzie ' + code);
        return;
      }
      setSession(data as SessionRow);
    })();
  }, [code]);

  async function joinSession() {
    if (!session || !nameInput.trim() || !deviceId) return;
    const { data, error } = await supabase
      .from('players')
      .upsert(
        { session_id: session.id, device_id: deviceId, display_name: nameInput.trim() },
        { onConflict: 'session_id,device_id' }
      )
      .select()
      .single();
    if (!error && data) setPlayer(data as PlayerRow);
  }

  // --- Live: nasłuch nowej/zmienionej rundy w tej sesji ---
  useEffect(() => {
    if (!session || !player) return;

    async function checkCurrentRound() {
      const { data } = await supabase
        .from('rounds')
        .select('*')
        .eq('session_id', session!.id)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) await applyRound(data as RoundRow);
    }

    async function applyRound(r: RoundRow) {
      if (r.id !== lastRoundId.current) {
        lastRoundId.current = r.id;
        setRound(r);
        setMySelected({});
        setSubmitted(false);
        setMyCheck(null);
        setMyPercent(null);
        const { data: rangeRow } = await supabase.from('ranges').select('name').eq('id', r.range_id).maybeSingle();
        setRangeName(rangeRow?.name || '');
      } else {
        setRound(r);
      }
      if (r.status === 'revealed') {
        const { data: myAnswer } = await supabase
          .from('answers')
          .select('*')
          .eq('round_id', r.id)
          .eq('player_id', player!.id)
          .maybeSingle();
        if (myAnswer && myAnswer.percent !== null) {
          const { data: rangeRow } = await supabase.from('ranges').select('data').eq('id', r.range_id).maybeSingle();
          if (rangeRow) {
            const cmp = compareToTarget(rangeRow.data as RangeData, myAnswer.selected_map || {});
            setMyCheck(cmp);
            setMyPercent(myAnswer.percent);
          }
        }
      }
    }

    checkCurrentRound();
    const channel = supabase
      .channel('rounds-' + session.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rounds', filter: `session_id=eq.${session.id}` },
        (payload) => applyRound(payload.new as RoundRow)
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [session, player]);

  function toggleHand(label: string) {
    if (submitted) return;
    setMySelected((prev) => {
      const next = { ...prev };
      if (next[label]) delete next[label];
      else next[label] = [{ action: 'bet', pct: 100 }];
      return next;
    });
  }

  async function submitAnswer() {
    if (!round || !player || submitted) return;
    await supabase.from('answers').upsert(
      { round_id: round.id, player_id: player.id, selected_map: mySelected },
      { onConflict: 'round_id,player_id' }
    );
    setSubmitted(true);
  }

  if (loadError) {
    return <main className="min-h-screen flex items-center justify-center text-[#f87171] text-sm p-6 text-center">{loadError}</main>;
  }
  if (!session) {
    return <main className="min-h-screen flex items-center justify-center text-[#8a949d] text-sm">Wczytywanie…</main>;
  }

  if (!player) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        <div className="text-[11px] tracking-[0.25em] text-[#f0c75c] font-bold uppercase opacity-70">Dołączasz do {code}</div>
        <input
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && joinSession()}
          placeholder="Twoje imię"
          className="bg-[#15181d] border border-[rgba(255,255,255,.11)] rounded-lg px-4 py-3 text-center outline-none focus:border-[#f0c75c] w-full max-w-xs"
        />
        <button
          disabled={!nameInput.trim()}
          onClick={joinSession}
          className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] disabled:opacity-30 text-[#3a2606] font-extrabold rounded-lg px-6 py-3 text-sm"
        >
          Dołącz
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center gap-5 p-6">
      <div className="text-sm text-[#8a949d]">
        Cześć {player.display_name}! {round ? <>Zakres: <b className="text-[#f0c75c]">{rangeName}</b></> : null}
      </div>

      {!round && <div className="text-sm text-[#4a5260]">Czekam na start rundy od prowadzącego…</div>}

      {round && round.status === 'collecting' && !submitted && (
        <>
          <div className="text-xs text-[#8a949d] text-center max-w-xs">
            Zaznacz ręce, które wchodzą w ten zakres, i wyślij odpowiedź.
          </div>
          <RangeGrid selected={mySelected} editable onToggle={toggleHand} />
          <button onClick={submitAnswer} className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] text-[#3a2606] font-extrabold rounded-lg px-6 py-3 text-sm">
            📤 Wyślij odpowiedź
          </button>
        </>
      )}

      {round && round.status === 'collecting' && submitted && (
        <div className="text-sm text-[#4ade80]">Odpowiedź wysłana ✓ Czekam na resztę grupy…</div>
      )}

      {round && round.status === 'revealed' && !myCheck && (
        <div className="text-sm text-[#4a5260]">Prowadzący sprawdza wyniki…</div>
      )}

      {round && round.status === 'revealed' && myCheck && myPercent !== null && (
        <>
          <div className="text-lg">
            Twój wynik: <b className="text-[#f0c75c] font-condensed text-2xl">{myPercent.toFixed(1)}%</b>
          </div>
          <RangeGrid check={myCheck} />
        </>
      )}
    </main>
  );
}
