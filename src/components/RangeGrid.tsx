'use client';

import { useRef } from 'react';
import { RANKS, buildGrid, type GridCell } from '@/lib/grid';
import type { RangeData, CompareResult } from '@/lib/types';

type Props = {
  /** Aktualne zaznaczenie (np. odpowiedź gracza). Ignorowane, gdy podano `check` lub `heatmap`. */
  selected?: RangeData;
  /** Czy siatka reaguje na klik/przeciąganie (tryb odpowiadania). */
  editable?: boolean;
  onToggle?: (label: string) => void;
  /** Wynik porównania (poprawne/brakujące/zbędne) — nadpisuje zwykłe zaznaczenie kolorami feedbacku. */
  check?: CompareResult | null;
  /** Mapa błędów grupy: ręka -> ułamek (0-1) graczy, którzy się pomylili. */
  heatmap?: Record<string, number> | null;
  size?: 'normal' | 'compact';
};

const cellsCache: GridCell[] = buildGrid();

export default function RangeGrid({ selected, editable, onToggle, check, heatmap, size = 'normal' }: Props) {
  const isDragging = useRef(false);
  const dragMode = useRef<'add' | 'remove'>('add');

  function handleDown(label: string) {
    if (!editable || !onToggle) return;
    const exists = !!(selected && selected[label]);
    dragMode.current = exists ? 'remove' : 'add';
    isDragging.current = true;
    onToggle(label);
  }

  function handleEnter(label: string) {
    if (!editable || !onToggle || !isDragging.current) return;
    const exists = !!(selected && selected[label]);
    const shouldToggle = (dragMode.current === 'add' && !exists) || (dragMode.current === 'remove' && exists);
    if (shouldToggle) onToggle(label);
  }

  function stop() {
    isDragging.current = false;
  }

  function cellStyle(c: GridCell): React.CSSProperties {
    if (heatmap) {
      const rate = heatmap[c.label];
      if (!rate) return {};
      return {
        background: `rgba(248,113,113,${(0.12 + rate * 0.75).toFixed(2)})`,
        borderColor: '#f87171',
      };
    }
    if (check) {
      if (check.correct.has(c.label))
        return { background: 'linear-gradient(150deg,#6ee89f,#4ade80)', borderColor: '#4ade80', color: '#0a3d20' };
      if (check.missing.has(c.label) || check.extra.has(c.label))
        return { background: 'linear-gradient(150deg,#ff8a8a,#f87171)', borderColor: '#f87171', color: '#4a0c0c' };
      return {};
    }
    if (selected && selected[c.label]) {
      return {
        background: 'linear-gradient(150deg,#f3cf68,#cf9a26)',
        borderColor: '#cf9a26',
        color: '#fff',
        textShadow: '0 0 3px rgba(0,0,0,.85), 0 0 5px rgba(0,0,0,.6)',
      };
    }
    if (c.kind === 'pair') return { background: 'rgba(233,185,73,.1)', borderColor: 'rgba(233,185,73,.28)', color: '#f0c75c' };
    if (c.kind === 'suited') return { background: 'rgba(74,222,128,.1)', borderColor: 'rgba(74,222,128,.28)', color: '#4ade80' };
    return { background: '#15181d', borderColor: 'rgba(255,255,255,.08)', color: '#8a949d' };
  }

  const cellSizeClass = size === 'compact' ? 'w-5 h-5 text-[8px]' : 'w-8 h-8 text-[11px]';
  const axisSizeClass = size === 'compact' ? 'w-4 h-5' : 'w-5 h-8';

  return (
    <div
      className="inline-grid gap-[2px] bg-[#16191e] border border-[rgba(255,255,255,.08)] rounded-2xl p-3"
      style={{ gridTemplateColumns: `auto repeat(13, minmax(0,1fr))` }}
      onMouseUp={stop}
      onMouseLeave={stop}
    >
      <div className={axisSizeClass} />
      {RANKS.map((r) => (
        <div key={'c' + r} className={`${axisSizeClass} flex items-center justify-center text-[#f0c75c] font-bold font-condensed text-xs`}>
          {r}
        </div>
      ))}
      {RANKS.map((r, rowIdx) => (
        <div className="contents" key={'row' + r}>
          <div className={`${axisSizeClass} flex items-center justify-center text-[#f0c75c] font-bold font-condensed text-xs`}>{r}</div>
          {cellsCache
            .filter((c) => c.row === rowIdx)
            .map((c) => (
              <div
                key={c.label}
                className={`flex items-center justify-center rounded-md border font-bold select-none transition-all ${cellSizeClass} ${
                  editable ? 'cursor-pointer' : ''
                }`}
                style={cellStyle(c)}
                onMouseDown={() => handleDown(c.label)}
                onMouseEnter={() => handleEnter(c.label)}
              >
                {c.label}
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}
