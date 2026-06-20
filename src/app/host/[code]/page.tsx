'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { compareToTarget } from '@/lib/grid';
import RangeGrid from '@/components/RangeGrid';
import type { RangeRow, SessionRow, RoundRow, AnswerRow, PlayerRow, RangeData } from '@/lib/types';

type LeaderboardEntry = { name: string; percent: number; correct: number; missing: number; extra: number };

const POSITION_ORDER = ['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'];

export default function HostPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code || '').toUpperCase();

  const [session, setSession] = useState<SessionRow | null>(null);
  const [ranges, setRanges] = useState<RangeRow[]>([]);
  const [selectedRangeId, setSelectedRangeId] = useState<string | null>(null);
  const [activePosition, setActivePosition] = useState<string>('UTG');

  const [round, setRound] = useState<RoundRow | null>(null);
  const [playerCount, setPlayerCount] = useState(0);
  const [answerCount, setAnswerCount] = useState(0);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [heatmap, setHeatmap] = useState<Record<string, number> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // --- Wczytanie sesji i katalogu zakresów ---
  useEffect(() => {
    if (!code) return;
    (async () => {
      const { data: sessionRow, error: sessionErr } = await supabase
        .from('sessions')
        .select('*')
        .eq('code', code)
        .maybeSingle();
      if (sessionErr || !sessionRow) {
        setLoadError('Nie znaleziono sesji o kodzie ' + code);
        return;
      }
      setSession(sessionRow as SessionRow);

      const { data: rangeRows } = await supabase.from('ranges').select('*').order('name');
      setRanges((rangeRows || []) as RangeRow[]);
    })();
  }, [code]);

  // --- Live: liczba graczy w sesji ---
  useEffect(() => {
    if (!session) return;
    const refresh = async () => {
      const { count } = await supabase
        .from('players')
        .select('*', { count: 'exact', head: true })
        .eq('session_id', session.id);
      setPlayerCount(count || 0);
    };
    refresh();
    const channel = supabase
      .channel('players-' + session.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `session_id=eq.${session.id}` }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  // --- Live: liczba odpowiedzi w trwającej rundzie ---
  useEffect(() => {
    if (!round || round.status !== 'collecting') return;
    const refresh = async () => {
      const { count } = await supabase
        .from('answers')
        .select('*', { count: 'exact', head: true })
        .eq('round_id', round.id);
      setAnswerCount(count || 0);
    };
    refresh();
    const channel = supabase
      .channel('answers-' + round.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers', filter: `round_id=eq.${round.id}` }, refresh)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [round]);

  const positionsAvailable = useMemo(() => {
    const set = new Set(ranges.map((r) => r.position).filter(Boolean) as string[]);
    return POSITION_ORDER.filter((p) => set.has(p));
  }, [ranges]);

  const subsForActivePosition = useMemo(
    () =>
      ranges
        .filter((r) => r.position === activePosition)
        .sort((a, b) => {
          if (a.category === 'rfi' && b.category !== 'rfi') return -1;
          if (a.category !== 'rfi' && b.category === 'rfi') return 1;
          return a.name.localeCompare(b.name);
        }),
    [ranges, activePosition]
  );

  const selectedRange = useMemo(() => ranges.find((r) => r.id === selectedRangeId) || null, [ranges, selectedRangeId]);

  async function startRound() {
    if (!session || !selectedRangeId) return;
    const { data, error } = await supabase
      .from('rounds')
      .insert({ session_id: session.id, range_id: selectedRangeId, status: 'collecting' })
      .select()
      .single();
    if (!error && data) {
      setRound(data as RoundRow);
      setAnswerCount(0);
      setLeaderboard(null);
      setHeatmap(null);
    }
  }

  const revealRound = useCallback(async () => {
    if (!round || !selectedRange) return;

    const { data: answerRows } = await supabase
      .from('answers')
      .select('*, players(display_name)')
      .eq('round_id', round.id);

    const answers = (answerRows || []) as (AnswerRow & { players: { display_name: string } | null })[];
    const target = selectedRange.data as RangeData;

    const board: LeaderboardEntry[] = [];
    const mistakeCounts: Record<string, number> = {};
    const updates: PromiseLike<unknown>[] = [];

    for (const a of answers) {
      const cmp = compareToTarget(target, a.selected_map || {});
      board.push({
        name: a.players?.display_name || 'Gracz',
        percent: cmp.percent,
        correct: cmp.correct.size,
        missing: cmp.missing.size,
        extra: cmp.extra.size,
      });
      cmp.missing.forEach((h) => (mistakeCounts[h] = (mistakeCounts[h] || 0) + 1));
      cmp.extra.forEach((h) => (mistakeCounts[h] = (mistakeCounts[h] || 0) + 1));

      // Zapisujemy policzony wynik do wiersza odpowiedzi, żeby gracz mógł go odczytać.
      // Równolegle (Promise.all na końcu), żeby nie czekać po kolei przy większej grupie.
      updates.push(
        supabase
          .from('answers')
          .update({
            percent: cmp.percent,
            correct_count: cmp.correct.size,
            missing_count: cmp.missing.size,
            extra_count: cmp.extra.size,
          })
          .eq('id', a.id)
      );
    }
    await Promise.all(updates);

    const total = answers.length || 1;
    const hm: Record<string, number> = {};
    Object.keys(mistakeCounts).forEach((h) => {
      hm[h] = mistakeCounts[h] / total;
    });

    board.sort((a, b) => b.percent - a.percent);
    setLeaderboard(board);
    setHeatmap(hm);

    await supabase.from('rounds').update({ status: 'revealed', revealed_at: new Date().toISOString() }).eq('id', round.id);
    setRound({ ...round, status: 'revealed' });
  }, [round, selectedRange]);

  function newRound() {
    setRound(null);
    setLeaderboard(null);
    setHeatmap(null);
  }

  if (loadError) {
    return (
      <main className="min-h-screen flex items-center justify-center text-[#f87171] text-sm">{loadError}</main>
    );
  }
  if (!session) {
    return <main className="min-h-screen flex items-center justify-center text-[#8a949d] text-sm">Wczytywanie…</main>;
  }

  return (
    <main className="min-h-screen flex flex-col items-center gap-6 p-6">
      <div className="flex flex-col items-center gap-1">
        <div className="text-[11px] tracking-[0.25em] text-[#f0c75c] font-bold uppercase opacity-70">Panel prowadzącego</div>
        <div className="text-3xl font-extrabold font-condensed tracking-[0.2em]">{code}</div>
        <div className="text-xs text-[#8a949d]">👥 {playerCount} {playerCount === 1 ? 'osoba dołączyła' : 'osób dołączyło'}</div>
      </div>

      {!round && (
        <div className="flex flex-col items-center gap-4 w-full max-w-xl">
          <div className="flex gap-2 flex-wrap justify-center">
            {positionsAvailable.map((p) => (
              <button
                key={p}
                onClick={() => setActivePosition(p)}
                className={`px-4 py-2 rounded-lg text-xs font-extrabold border transition-all ${
                  activePosition === p
                    ? 'bg-[rgba(233,185,73,.1)] border-[rgba(233,185,73,.28)] text-[#f0c75c]'
                    : 'bg-[#16191e] border-[rgba(255,255,255,.08)] text-[#8a949d]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex gap-2 flex-wrap justify-center max-w-lg">
            {subsForActivePosition.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRangeId(r.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all ${
                  selectedRangeId === r.id
                    ? 'bg-[rgba(233,185,73,.1)] border-[rgba(233,185,73,.28)] text-[#f0c75c]'
                    : 'bg-[#16191e] border-[rgba(255,255,255,.08)] text-[#8a949d]'
                }`}
              >
                {r.category === 'rfi' ? 'RFI' : r.name.replace(r.position + ' ', '')}
              </button>
            ))}
            {subsForActivePosition.length === 0 && (
              <div className="text-xs text-[#4a5260]">Brak zaimportowanych zakresów dla tej pozycji.</div>
            )}
          </div>

          <button
            disabled={!selectedRangeId}
            onClick={startRound}
            className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] disabled:opacity-30 text-[#3a2606] font-extrabold rounded-lg px-6 py-3 text-sm"
          >
            ▶ Start rundy{selectedRange ? `: ${selectedRange.name}` : ''}
          </button>
        </div>
      )}

      {round && round.status === 'collecting' && (
        <div className="flex flex-col items-center gap-4">
          <div className="text-sm text-[#8a949d]">
            Runda: <b className="text-[#f0c75c]">{selectedRange?.name}</b>
          </div>
          <div className="text-2xl font-condensed">
            Odpowiedzi: <b className="text-[#f0c75c]">{answerCount}</b> / {playerCount}
          </div>
          <div className="flex gap-2">
            <button onClick={revealRound} className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] text-[#3a2606] font-extrabold rounded-lg px-5 py-2 text-sm">
              ✓ Sprawdź
            </button>
            <button onClick={newRound} className="bg-[#16191e] border border-[rgba(255,255,255,.11)] text-[#8a949d] rounded-lg px-5 py-2 text-sm">
              Anuluj
            </button>
          </div>
        </div>
      )}

      {leaderboard && (
        <div className="flex flex-col items-center gap-5 w-full max-w-xl">
          <div className="text-sm text-[#8a949d]">
            Wyniki: <b className="text-[#f0c75c]">{selectedRange?.name}</b>
          </div>

          <div className="w-full flex flex-col gap-1">
            {leaderboard.length === 0 && <div className="text-xs text-[#4a5260] text-center">Nikt nie odpowiedział.</div>}
            {leaderboard.map((p, i) => (
              <div
                key={p.name + i}
                className={`flex items-center gap-3 rounded-lg px-4 py-2 text-sm border ${
                  i === 0 ? 'bg-[rgba(233,185,73,.1)] border-[rgba(233,185,73,.28)]' : 'bg-[#15181d] border-[rgba(255,255,255,.08)]'
                }`}
              >
                <span className="text-[#4a5260] font-condensed w-6">#{i + 1}</span>
                <span className="flex-1 font-bold">{p.name}</span>
                <span className="font-extrabold text-[#f0c75c] font-condensed">{p.percent.toFixed(1)}%</span>
              </div>
            ))}
          </div>

          <div className="text-[11px] font-bold tracking-[0.1em] uppercase text-[#4a5260]">Zbiorcza siatka błędów grupy</div>
          <RangeGrid heatmap={heatmap} />
          <div className="text-[10px] text-[#4a5260]">Intensywność czerwieni = jak często grupa myliła daną rękę.</div>

          <button onClick={newRound} className="bg-gradient-to-br from-[#f3cf68] to-[#cf9a26] text-[#3a2606] font-extrabold rounded-lg px-6 py-3 text-sm">
            Nowa runda
          </button>
        </div>
      )}

      {selectedRange && !round && (
        <div className="opacity-80">
          <RangeGrid selected={selectedRange.data} size="compact" />
        </div>
      )}
    </main>
  );
}
