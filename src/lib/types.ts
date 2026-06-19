export type HandSegment = { action: string; pct: number };
export type RangeData = Record<string, HandSegment[]>;

export type RangeRow = {
  id: string;
  name: string;
  position: string | null;
  vs_position: string | null;
  category: 'rfi' | 'vs' | 'cold4bet' | 'squeeze' | 'multiway' | 'custom';
  data: RangeData;
  is_official: boolean;
  created_by: string | null;
  created_at: string;
};

export type SessionRow = {
  id: string;
  code: string;
  host_id: string | null;
  status: 'open' | 'closed';
  created_at: string;
};

export type PlayerRow = {
  id: string;
  session_id: string;
  device_id: string;
  display_name: string;
  joined_at: string;
};

export type RoundRow = {
  id: string;
  session_id: string;
  range_id: string;
  status: 'collecting' | 'revealed';
  started_at: string;
  revealed_at: string | null;
};

export type AnswerRow = {
  id: string;
  round_id: string;
  player_id: string;
  selected_map: RangeData;
  percent: number | null;
  correct_count: number | null;
  missing_count: number | null;
  extra_count: number | null;
  submitted_at: string;
};

export type CompareResult = {
  correct: Set<string>;
  missing: Set<string>;
  extra: Set<string>;
  percent: number;
};
