import type { RangeData, CompareResult } from './types';

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];

export type GridCell = { row: number; col: number; label: string; kind: 'pair' | 'suited' | 'offsuit' };

export function buildGrid(): GridCell[] {
  const cells: GridCell[] = [];
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      let label: string;
      let kind: GridCell['kind'];
      if (row === col) {
        label = RANKS[row] + RANKS[row];
        kind = 'pair';
      } else if (row < col) {
        label = RANKS[row] + RANKS[col] + 's';
        kind = 'suited';
      } else {
        label = RANKS[col] + RANKS[row] + 'o';
        kind = 'offsuit';
      }
      cells.push({ row, col, label, kind });
    }
  }
  return cells;
}

/** Generuje krótki, czytelny kod pokoju (bez znaków mylących się jak 0/O, 1/I). */
export function generateRoomCode(length = 4): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < length; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export function generateDeviceId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Porównuje zaznaczenie gracza (zbiór nazw rąk) z poprawnym zakresem. */
export function compareToTarget(target: RangeData, attempt: RangeData): CompareResult {
  const targetKeys = Object.keys(target);
  const attemptKeys = Object.keys(attempt);
  const missing = new Set<string>();
  const extra = new Set<string>();
  const correct = new Set<string>();

  targetKeys.forEach((h) => {
    if (attempt[h] !== undefined) correct.add(h);
    else missing.add(h);
  });
  attemptKeys.forEach((h) => {
    if (target[h] === undefined) extra.add(h);
  });

  const unionSize = correct.size + missing.size + extra.size;
  const percent = unionSize === 0 ? 100 : (correct.size / unionSize) * 100;
  return { correct, missing, extra, percent };
}
