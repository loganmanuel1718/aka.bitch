-- Run this in the Supabase SQL editor after schema.sql

-- Add game state columns to games
alter table public.games
  add column if not exists game_state jsonb,
  add column if not exists wins_needed integer default 3 not null;

-- Action log for each move (debugging + replay)
create table if not exists public.game_actions (
  id          uuid default gen_random_uuid() primary key,
  game_id     uuid references public.games(id) on delete cascade not null,
  player_id   uuid references public.profiles(id) on delete set null,
  action_type text not null check (action_type in ('play', 'pass', 'trade', 'start')),
  payload     jsonb not null default '{}',
  seq         integer not null,
  created_at  timestamptz default now() not null
);

create index if not exists game_actions_game_id_seq on public.game_actions(game_id, seq);

alter table public.game_actions enable row level security;

create policy "game_actions_select" on public.game_actions for select using (
  exists (
    select 1 from public.game_players
    where game_id = game_actions.game_id and user_id = auth.uid()
  )
);

create policy "game_actions_insert" on public.game_actions for insert with check (
  auth.uid() = player_id
);
