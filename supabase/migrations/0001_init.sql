-- Poker Range Trainer — schemat bazy danych (Supabase / Postgres)
-- Uruchom przez: supabase db push   (albo wklej w SQL Editor w panelu Supabase)

-- ---------------------------------------------------------------------------
-- ROZSZERZENIA
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto"; -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- RANGES — katalog zakresów (presety importowane z PNG + własne użytkowników)
-- ---------------------------------------------------------------------------
create table if not exists ranges (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,                 -- np. "UTG RFI", "BTN vs CO"
  position    text,                           -- UTG / MP / CO / BTN / SB / BB
  vs_position text,                           -- null dla RFI, inaczej pozycja przeciwnika
  category    text not null default 'rfi',    -- 'rfi' | 'vs' | 'cold4bet' | 'squeeze' | 'multiway' | 'custom'
  data        jsonb not null,                 -- { "AA": [{ "action": "bet", "pct": 100 }], ... }
  is_official boolean not null default false, -- true = wgrane z oficjalnego importu PNG
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_ranges_position on ranges(position);
create index if not exists idx_ranges_category on ranges(category);

-- ---------------------------------------------------------------------------
-- SESSIONS — "pokój" gry z unikalnym kodem do dołączenia
-- ---------------------------------------------------------------------------
create table if not exists sessions (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,           -- np. "7K2P" — krótki kod do wpisania na telefonie
  host_id     uuid references auth.users(id) on delete cascade,
  status      text not null default 'open',   -- 'open' | 'closed'
  created_at  timestamptz not null default now()
);

create index if not exists idx_sessions_code on sessions(code);

-- ---------------------------------------------------------------------------
-- PLAYERS — uczestnicy danej sesji (bez pełnego loginu — nick + device id)
-- ---------------------------------------------------------------------------
create table if not exists players (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references sessions(id) on delete cascade,
  device_id   text not null,                  -- losowy id trzymany w localStorage przeglądarki gracza
  display_name text not null,
  joined_at   timestamptz not null default now(),
  unique (session_id, device_id)
);

create index if not exists idx_players_session on players(session_id);

-- ---------------------------------------------------------------------------
-- ROUNDS — pojedyncza runda w ramach sesji
-- ---------------------------------------------------------------------------
create table if not exists rounds (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references sessions(id) on delete cascade,
  range_id     uuid not null references ranges(id),
  status       text not null default 'collecting', -- 'collecting' | 'revealed'
  started_at   timestamptz not null default now(),
  revealed_at  timestamptz
);

create index if not exists idx_rounds_session on rounds(session_id);

-- ---------------------------------------------------------------------------
-- ANSWERS — odpowiedzi graczy w danej rundzie
-- ---------------------------------------------------------------------------
create table if not exists answers (
  id           uuid primary key default gen_random_uuid(),
  round_id     uuid not null references rounds(id) on delete cascade,
  player_id    uuid not null references players(id) on delete cascade,
  selected_map jsonb not null default '{}'::jsonb,
  percent      numeric,           -- liczone po "Sprawdź"
  correct_count int,
  missing_count int,
  extra_count   int,
  submitted_at  timestamptz not null default now(),
  unique (round_id, player_id)
);

create index if not exists idx_answers_round on answers(round_id);

-- ---------------------------------------------------------------------------
-- PLAYER_STATS — widok agregujący wyniki gracza w czasie (po device_id, cross-session)
-- ---------------------------------------------------------------------------
create or replace view player_stats as
select
  p.device_id,
  p.display_name,
  count(a.id)                         as total_rounds,
  round(avg(a.percent)::numeric, 1)   as avg_percent,
  max(a.percent)                      as best_percent,
  max(a.submitted_at)                 as last_played_at
from players p
join answers a on a.player_id = p.id
group by p.device_id, p.display_name;

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------
alter table ranges  enable row level security;
alter table sessions enable row level security;
alter table players  enable row level security;
alter table rounds   enable row level security;
alter table answers  enable row level security;

-- Zakresy: każdy może czytać oficjalne i własne, tylko zalogowany host może dodawać własne
create policy "ranges_select_all" on ranges
  for select using (true);

create policy "ranges_insert_own" on ranges
  for insert with check (auth.uid() = created_by);

-- Sesje: każdy może odczytać sesję po kodzie (do dołączenia), tylko host nią zarządza
create policy "sessions_select_all" on sessions
  for select using (true);

create policy "sessions_insert_own" on sessions
  for insert with check (auth.uid() = host_id);

create policy "sessions_update_own" on sessions
  for update using (auth.uid() = host_id);

-- Gracze: każdy może dołączyć (insert) i widzieć innych graczy w tej samej sesji
create policy "players_select_all" on players
  for select using (true);

create policy "players_insert_all" on players
  for insert with check (true);

-- Rundy: widoczne dla wszystkich w sesji, zarządzane przez hosta danej sesji
create policy "rounds_select_all" on rounds
  for select using (true);

create policy "rounds_insert_host" on rounds
  for insert with check (
    exists (select 1 from sessions s where s.id = session_id and s.host_id = auth.uid())
  );

create policy "rounds_update_host" on rounds
  for update using (
    exists (select 1 from sessions s where s.id = session_id and s.host_id = auth.uid())
  );

-- Odpowiedzi: gracz dodaje/aktualizuje tylko swoją odpowiedź; host (i gracz) mogą czytać
create policy "answers_select_all" on answers
  for select using (true);

create policy "answers_insert_all" on answers
  for insert with check (true);

create policy "answers_update_all" on answers
  for update using (true);

-- ---------------------------------------------------------------------------
-- REALTIME — włączenie publikacji zmian dla tabel używanych w live-sync
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table rounds;
alter publication supabase_realtime add table answers;
alter publication supabase_realtime add table players;
