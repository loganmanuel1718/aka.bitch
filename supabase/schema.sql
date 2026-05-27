-- ============================================================
-- aka.bitch — database schema
-- Run this in the Supabase SQL editor
-- ============================================================

-- Profiles (extends auth.users)
create table public.profiles (
  id            uuid references auth.users on delete cascade primary key,
  username      text unique not null,
  avatar_url    text,
  games_played  integer default 0 not null,
  wins          integer default 0 not null,
  losses        integer default 0 not null,
  created_at    timestamptz default now() not null,
  updated_at    timestamptz default now() not null
);

-- Games
create table public.games (
  id           uuid default gen_random_uuid() primary key,
  name         text not null,
  status       text default 'waiting' not null check (status in ('waiting', 'active', 'finished')),
  is_public    boolean default true not null,
  invite_code  text unique,
  max_players  integer default 6 not null check (max_players between 3 and 6),
  created_by   uuid references public.profiles(id) on delete cascade not null,
  created_at   timestamptz default now() not null,
  started_at   timestamptz,
  finished_at  timestamptz
);

-- Game players (join table)
create table public.game_players (
  id          uuid default gen_random_uuid() primary key,
  game_id     uuid references public.games(id) on delete cascade not null,
  user_id     uuid references public.profiles(id) on delete cascade not null,
  is_ready    boolean default false not null,
  seat_order  integer,
  joined_at   timestamptz default now() not null,
  unique(game_id, user_id)
);

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.profiles    enable row level security;
alter table public.games       enable row level security;
alter table public.game_players enable row level security;

-- Profiles
create policy "profiles_select_all"  on public.profiles for select using (true);
create policy "profiles_insert_own"  on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own"  on public.profiles for update using (auth.uid() = id);

-- Games: public games visible to everyone; private games visible to creator + players
create policy "games_select" on public.games for select using (
  is_public = true
  or created_by = auth.uid()
  or exists (
    select 1 from public.game_players
    where game_id = games.id and user_id = auth.uid()
  )
);
create policy "games_insert" on public.games for insert with check (auth.uid() = created_by);
create policy "games_update" on public.games for update using (auth.uid() = created_by);
create policy "games_delete" on public.games for delete using (auth.uid() = created_by);

-- Game players
create policy "game_players_select" on public.game_players for select using (
  user_id = auth.uid()
  or exists (
    select 1 from public.games
    where id = game_id and (is_public = true or created_by = auth.uid())
  )
);
create policy "game_players_insert" on public.game_players for insert with check (auth.uid() = user_id);
create policy "game_players_update" on public.game_players for update using (auth.uid() = user_id);
create policy "game_players_delete" on public.game_players for delete using (
  auth.uid() = user_id
  or exists (
    select 1 from public.games where id = game_id and created_by = auth.uid()
  )
);

-- ============================================================
-- Functions & Triggers
-- ============================================================

-- Auto-create profile when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Update profiles.updated_at automatically
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Generate a unique 6-character invite code
create or replace function public.generate_invite_code()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code  text := '';
  i     integer;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
    end loop;
    exit when not exists (select 1 from public.games where invite_code = code);
  end loop;
  return code;
end;
$$;

-- ============================================================
-- Storage bucket for avatars
-- ============================================================

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict do nothing;

create policy "avatars_select_all" on storage.objects
  for select using (bucket_id = 'avatars');

create policy "avatars_insert_own" on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "avatars_update_own" on storage.objects
  for update using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "avatars_delete_own" on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
