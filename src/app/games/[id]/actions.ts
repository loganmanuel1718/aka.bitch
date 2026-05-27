'use server'

import { createClient } from '@/lib/supabase/server'
import { initGame, applyPlay, applyPass, applyTrade, sanitizeForClient } from '@/lib/game/engine'
import type { GameState, Title } from '@/lib/game/types'

async function getGameState(gameId: string): Promise<GameState | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('games').select('game_state').eq('id', gameId).single()
  return (data?.game_state as unknown as GameState) ?? null
}

async function saveGameState(gameId: string, state: GameState): Promise<void> {
  const supabase = await createClient()
  await supabase.from('games').update({ game_state: state as unknown as import('@/types/database').Json }).eq('id', gameId)
}

async function logAction(
  gameId: string,
  playerId: string,
  actionType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const supabase = await createClient()
  const { data: last } = await supabase
    .from('game_actions')
    .select('seq')
    .eq('game_id', gameId)
    .order('seq', { ascending: false })
    .limit(1)
    .single()

  const seq = (last?.seq ?? 0) + 1
  await supabase.from('game_actions').insert({ game_id: gameId, player_id: playerId, action_type: actionType, payload: payload as unknown as import('@/types/database').Json, seq })
}

// ─── Start game (called from lobby) ──────────────────────────────────────────

export async function startGame(gameId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated.' }

  const { data: game } = await supabase
    .from('games')
    .select('*, game_players(user_id, seat_order)')
    .eq('id', gameId)
    .single()

  if (!game) return { error: 'Game not found.' }
  if (game.created_by !== user.id) return { error: 'Only the host can start.' }
  if (game.game_players.length < 3) return { error: 'Need at least 3 players.' }

  const players = (game.game_players as unknown as { user_id: string; seat_order: number | null }[])
    .sort((a, b) => (a.seat_order ?? 0) - (b.seat_order ?? 0))
    .map(p => p.user_id)

  const state = initGame(players, game.wins_needed ?? 3)

  await Promise.all([
    supabase.from('games').update({ status: 'active', started_at: new Date().toISOString(), game_state: state as unknown as import('@/types/database').Json }).eq('id', gameId),
    logAction(gameId, user.id, 'start', { playerCount: players.length }),
  ])

  return { ok: true }
}

// ─── Get sanitized state for current user ────────────────────────────────────

export async function getMyGameState(gameId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated.' }

  const state = await getGameState(gameId)
  if (!state) return { error: 'Game not started.' }

  return { state: sanitizeForClient(state, user.id) }
}

// ─── Play cards ───────────────────────────────────────────────────────────────

export async function playCards(gameId: string, cardIds: string[]) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated.' }

  const state = await getGameState(gameId)
  if (!state) return { error: 'Game not started.' }

  try {
    const next = applyPlay(state, user.id, cardIds)
    await Promise.all([
      saveGameState(gameId, next),
      logAction(gameId, user.id, 'play', { cardIds }),
    ])
    return { state: sanitizeForClient(next, user.id) }
  } catch (e: unknown) {
    return { error: (e as Error).message }
  }
}

// ─── Pass ─────────────────────────────────────────────────────────────────────

export async function passTurn(gameId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated.' }

  const state = await getGameState(gameId)
  if (!state) return { error: 'Game not started.' }

  try {
    const next = applyPass(state, user.id)
    await Promise.all([
      saveGameState(gameId, next),
      logAction(gameId, user.id, 'pass', {}),
    ])
    return { state: sanitizeForClient(next, user.id) }
  } catch (e: unknown) {
    return { error: (e as Error).message }
  }
}

// ─── Trade ────────────────────────────────────────────────────────────────────

export async function submitTradeCard(gameId: string, cardId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated.' }

  const state = await getGameState(gameId)
  if (!state) return { error: 'Game not started.' }

  try {
    const next = applyTrade(state, user.id, cardId)
    await Promise.all([
      saveGameState(gameId, next),
      logAction(gameId, user.id, 'trade', { cardId }),
    ])
    return { state: sanitizeForClient(next, user.id) }
  } catch (e: unknown) {
    return { error: (e as Error).message }
  }
}
