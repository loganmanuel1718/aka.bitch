'use client'

import { useEffect, useState, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { startGame } from './actions'
import type { Game, GamePlayer, Profile } from '@/types/database'

type PlayerWithProfile = GamePlayer & { profiles: Profile }

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {})
}

export default function GameLobbyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const supabase = createClient()

  const [game, setGame] = useState<Game | null>(null)
  const [players, setPlayers] = useState<PlayerWithProfile[]>([])
  const [currentUser, setCurrentUser] = useState<Profile | null>(null)
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  const isHost = game?.created_by === currentUser?.id
  const isInGame = players.some(p => p.user_id === currentUser?.id)
  const isFull = game ? players.length >= game.max_players : false
  const allReady = players.length > 1 && players.every(p => p.is_ready || p.user_id === game?.created_by)
  const myPlayer = players.find(p => p.user_id === currentUser?.id)

  async function loadData() {
    const [{ data: { user } }, { data: gameData }, { data: playersData }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('games').select('*').eq('id', id).single(),
      supabase.from('game_players').select('*, profiles(*)').eq('game_id', id),
    ])

    if (!gameData) { router.push('/'); return }

    if (user) {
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      setCurrentUser(profile)
    }

    setGame(gameData)
    setPlayers((playersData ?? []) as unknown as PlayerWithProfile[])
    setLoading(false)
  }

  useEffect(() => {
    loadData()

    // Real-time: listen for players joining/leaving/updating
    const channel = supabase
      .channel(`lobby:${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_players', filter: `game_id=eq.${id}` },
        () => loadData()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${id}` },
        (payload) => {
          const updated = payload.new as Game
          setGame(updated)
          if (updated.status === 'active') {
            router.push(`/games/${id}/play`)
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [id])

  async function joinGame() {
    if (!currentUser) { router.push(`/auth/login?next=/games/${id}`); return }
    setJoining(true)
    setError('')

    const { error } = await supabase.from('game_players').insert({
      game_id: id,
      user_id: currentUser.id,
    })

    if (error) setError(error.message)
    setJoining(false)
  }

  async function leaveGame() {
    if (!currentUser) return

    if (isHost) {
      // Host leaving deletes the game
      await supabase.from('games').delete().eq('id', id)
      router.push('/')
      return
    }

    await supabase.from('game_players').delete().eq('game_id', id).eq('user_id', currentUser.id)
    router.push('/')
  }

  async function toggleReady() {
    if (!currentUser || !myPlayer) return
    await supabase
      .from('game_players')
      .update({ is_ready: !myPlayer.is_ready })
      .eq('id', myPlayer.id)
  }

  async function handleStart() {
    if (!isHost) return
    const res = await startGame(id)
    if (res?.error) setError(res.error)
  }

  function handleCopyCode() {
    if (!game?.invite_code) return
    copyToClipboard(game.invite_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleCopyLink() {
    copyToClipboard(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-56px)] flex items-center justify-center">
        <div
          className="w-6 h-6 rounded-full border-2 animate-spin"
          style={{ borderColor: 'var(--border-bright)', borderTopColor: 'var(--accent)' }}
        />
      </div>
    )
  }

  if (!game) return null

  const inviteUrl = typeof window !== 'undefined' ? window.location.href : ''

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{
                background: game.is_public ? 'rgba(34,197,94,0.12)' : 'var(--surface-raised)',
                color: game.is_public ? '#4ade80' : 'var(--text-muted)',
                border: `1px solid ${game.is_public ? 'rgba(34,197,94,0.3)' : 'var(--border)'}`,
              }}
            >
              {game.is_public ? 'Public' : 'Private'}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Waiting for players
            </span>
          </div>
          <h1
            className="text-2xl font-bold"
            style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}
          >
            {game.name}
          </h1>
        </div>

        {/* Invite code */}
        <div
          className="rounded-xl p-4 text-center shrink-0"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>Invite code</p>
          <p
            className="text-xl font-bold tracking-widest"
            style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}
          >
            {game.invite_code}
          </p>
          <div className="flex gap-1 mt-2">
            <button
              onClick={handleCopyCode}
              className="flex-1 text-xs py-1 rounded transition-colors"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            >
              {copied ? 'Copied!' : 'Copy code'}
            </button>
            <button
              onClick={handleCopyLink}
              className="flex-1 text-xs py-1 rounded transition-colors"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            >
              Copy link
            </button>
          </div>
        </div>
      </div>

      {/* Player list */}
      <div
        className="rounded-xl overflow-hidden mb-6"
        style={{ border: '1px solid var(--border)' }}
      >
        <div
          className="px-5 py-3 flex items-center justify-between"
          style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
        >
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            Players
          </span>
          <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {players.length} / {game.max_players}
          </span>
        </div>

        <div style={{ background: 'var(--surface)' }}>
          {players.map((player, i) => {
            const isPlayerHost = player.user_id === game.created_by
            const isMe = player.user_id === currentUser?.id

            return (
              <div
                key={player.id}
                className="px-5 py-4 flex items-center gap-3"
                style={{
                  borderTop: i > 0 ? '1px solid var(--border)' : 'none',
                }}
              >
                {player.profiles.avatar_url ? (
                  <img
                    src={player.profiles.avatar_url}
                    alt={player.profiles.username}
                    className="w-9 h-9 rounded-full object-cover"
                    style={{ border: '1px solid var(--border-bright)' }}
                  />
                ) : (
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center font-bold"
                    style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}
                  >
                    {player.profiles.username[0].toUpperCase()}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                      {player.profiles.username}
                    </span>
                    {isMe && (
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        (you)
                      </span>
                    )}
                    {isPlayerHost && (
                      <span
                        className="text-xs px-1.5 py-0.5 rounded"
                        style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}
                      >
                        host
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center">
                  {isPlayerHost ? (
                    <span className="text-lg">👑</span>
                  ) : player.is_ready ? (
                    <span
                      className="text-xs px-2 py-1 rounded-full font-medium"
                      style={{ background: 'rgba(34,197,94,0.12)', color: '#4ade80' }}
                    >
                      Ready
                    </span>
                  ) : (
                    <span
                      className="text-xs px-2 py-1 rounded-full font-medium"
                      style={{ background: 'var(--surface-raised)', color: 'var(--text-muted)' }}
                    >
                      Not ready
                    </span>
                  )}
                </div>
              </div>
            )
          })}

          {/* Empty slots */}
          {Array.from({ length: game.max_players - players.length }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="px-5 py-4 flex items-center gap-3"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <div
                className="w-9 h-9 rounded-full"
                style={{ background: 'var(--surface-raised)', border: '1px dashed var(--border)' }}
              />
              <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Waiting for player…
              </span>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <p
          className="text-sm px-3 py-2 rounded-lg mb-4"
          style={{ background: 'var(--accent-muted)', color: 'var(--accent-hover)' }}
        >
          {error}
        </p>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        {!isInGame ? (
          <button
            onClick={joinGame}
            disabled={joining || isFull || !currentUser}
            className="flex-1 py-3 rounded-lg font-semibold text-sm transition-opacity disabled:opacity-60"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            {!currentUser ? 'Sign in to join' : isFull ? 'Game is full' : joining ? 'Joining…' : 'Join game'}
          </button>
        ) : isHost ? (
          <button
            onClick={handleStart}
            disabled={players.length < 3 || !allReady}
            title={players.length < 3 ? 'Need at least 3 players' : !allReady ? 'Waiting for all players to ready up' : ''}
            className="flex-1 py-3 rounded-lg font-semibold text-sm transition-opacity disabled:opacity-50"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            {players.length < 3
              ? `Need ${3 - players.length} more player${3 - players.length !== 1 ? 's' : ''}`
              : !allReady
              ? 'Waiting for players…'
              : 'Start game'}
          </button>
        ) : (
          <button
            onClick={toggleReady}
            className="flex-1 py-3 rounded-lg font-semibold text-sm transition-all"
            style={{
              background: myPlayer?.is_ready ? 'rgba(34,197,94,0.15)' : 'var(--surface-raised)',
              border: `1px solid ${myPlayer?.is_ready ? 'rgba(34,197,94,0.4)' : 'var(--border)'}`,
              color: myPlayer?.is_ready ? '#4ade80' : 'var(--text-secondary)',
            }}
          >
            {myPlayer?.is_ready ? '✓ Ready' : 'Ready up'}
          </button>
        )}

        {isInGame && (
          <button
            onClick={leaveGame}
            className="px-4 py-3 rounded-lg text-sm transition-colors"
            style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          >
            {isHost ? 'Disband' : 'Leave'}
          </button>
        )}
      </div>

      {isHost && players.length >= 3 && !allReady && (
        <p className="text-xs mt-3 text-center" style={{ color: 'var(--text-muted)' }}>
          Waiting for all players to ready up before you can start.
        </p>
      )}
    </div>
  )
}
