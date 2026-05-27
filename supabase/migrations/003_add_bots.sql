-- Add bot_count to games table
alter table public.games
  add column if not exists bot_count integer default 0 not null check (bot_count >= 0 and bot_count <= 5);
