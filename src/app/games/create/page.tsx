'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

export default function CreateGamePage() {
  const router = useRouter()
  const supabase = createClient()

  const [name, setName] = useState('')
  const [maxPlayers, setMaxPlayers] = useState(6)
  const [isPublic, setIsPublic] = useState(true)
  const [winsNeeded, setWinsNeeded] = useState(3)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/auth/login'); return }

    const inviteCode = generateInviteCode()

    const { data: game, error: gameError } = await supabase
      .from('games')
      .insert({
        name: name.trim(),
        max_players: maxPlayers,
        is_public: isPublic,
        invite_code: inviteCode,
        created_by: user.id,
        wins_needed: winsNeeded,
      })
      .select()
      .single()

    if (gameError || !game) {
      setError(gameError?.message ?? 'Failed to create game.')
      setLoading(false)
      return
    }

    // Auto-join as host
    await supabase.from('game_players').insert({
      game_id: game.id,
      user_id: user.id,
    })

    router.push(`/games/${game.id}`)
  }

  const inputStyle = {
    background: 'var(--surface-raised)',
    border: '1px solid var(--border)',
    color: 'var(--text-primary)',
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <h1
        className="text-2xl font-bold mb-2"
        style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}
      >
        New game
      </h1>
      <p className="text-sm mb-8" style={{ color: 'var(--text-secondary)' }}>
        Set up your lobby and invite friends.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {/* Game name */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Game name
          </label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            required
            maxLength={40}
            placeholder="Friday night bitch"
            className="px-3 py-2 rounded-lg text-sm outline-none transition-colors"
            style={inputStyle}
            onFocus={e => (e.currentTarget.style.borderColor = 'var(--border-bright)')}
            onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
          />
        </div>

        {/* Max players */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Max players
          </label>
          <div className="flex gap-2">
            {[3, 4, 5, 6].map(n => (
              <button
                key={n}
                type="button"
                onClick={() => setMaxPlayers(n)}
                className="w-12 h-10 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: maxPlayers === n ? 'var(--accent)' : 'var(--surface-raised)',
                  border: `1px solid ${maxPlayers === n ? 'var(--accent)' : 'var(--border)'}`,
                  color: maxPlayers === n ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Wins needed */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Wins to win the game
          </label>
          <div className="flex gap-2">
            {[1, 2, 3, 5, 7].map(n => (
              <button
                key={n}
                type="button"
                onClick={() => setWinsNeeded(n)}
                className="w-12 h-10 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: winsNeeded === n ? 'var(--accent)' : 'var(--surface-raised)',
                  border: `1px solid ${winsNeeded === n ? 'var(--accent)' : 'var(--border)'}`,
                  color: winsNeeded === n ? '#fff' : 'var(--text-secondary)',
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Visibility */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Visibility
          </label>
          <div className="flex gap-2">
            {[
              { value: true, label: 'Public', desc: 'Listed in open games' },
              { value: false, label: 'Private', desc: 'Invite code only' },
            ].map(opt => (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => setIsPublic(opt.value)}
                className="flex-1 py-3 px-4 rounded-lg text-left transition-all"
                style={{
                  background: isPublic === opt.value ? 'var(--accent-muted)' : 'var(--surface-raised)',
                  border: `1px solid ${isPublic === opt.value ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                <div
                  className="text-sm font-medium"
                  style={{ color: isPublic === opt.value ? 'var(--accent-hover)' : 'var(--text-primary)' }}
                >
                  {opt.label}
                </div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p
            className="text-sm px-3 py-2 rounded-lg"
            style={{ background: 'var(--accent-muted)', color: 'var(--accent-hover)' }}
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || !name.trim()}
          className="py-3 rounded-lg text-sm font-semibold transition-opacity disabled:opacity-60"
          style={{ background: 'var(--accent)', color: '#fff' }}
        >
          {loading ? 'Creating…' : 'Create game'}
        </button>
      </form>
    </div>
  )
}
