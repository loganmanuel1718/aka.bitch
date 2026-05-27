-- Fix infinite RLS recursion between games and game_players.
--
-- Root cause: games SELECT policy queries game_players, and
-- game_players SELECT policy queries games — circular.
--
-- Fix: replace the game_players subquery in the games policy with a
-- security definer function that reads game_players bypassing RLS.

-- Drop the recursive policies
drop policy if exists "games_select"       on public.games;
drop policy if exists "game_players_select" on public.game_players;

-- Security definer function: checks membership without triggering RLS
create or replace function public.is_game_member(p_game_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.game_players
    where game_id = p_game_id
      and user_id = auth.uid()
  );
$$;

-- Games: public games visible to all; private only to creator or members
create policy "games_select" on public.games for select using (
  is_public = true
  or created_by = auth.uid()
  or public.is_game_member(id)
);

-- Game players: own records always visible; others visible when game is public
-- (references games.is_public only — no longer queries game_players from games policy)
create policy "game_players_select" on public.game_players for select using (
  user_id = auth.uid()
  or exists (
    select 1 from public.games
    where id = game_id
      and (is_public = true or created_by = auth.uid())
  )
);
