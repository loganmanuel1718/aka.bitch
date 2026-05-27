import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import type { GameWithPlayers } from '@/types/database'

function GameCard({ game }: { game: GameWithPlayers }) {
  const playerCount = game.game_players.length
  const spotsLeft = game.max_players - playerCount

  return (
    <Link
      href={`/games/${game.id}`}
      className="block rounded-xl p-5 transition-all hover:scale-[1.01]"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            {game.name}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            hosted by {game.profiles.username}
          </p>
        </div>
        <span
          className="shrink-0 text-xs px-2 py-1 rounded-full font-medium"
          style={{
            background: spotsLeft > 0 ? 'rgba(34,197,94,0.12)' : 'var(--accent-muted)',
            color: spotsLeft > 0 ? '#4ade80' : 'var(--accent)',
          }}
        >
          {spotsLeft > 0 ? `${spotsLeft} spot${spotsLeft !== 1 ? 's' : ''} left` : 'Full'}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="flex -space-x-2">
          {game.game_players.slice(0, 5).map(gp => (
            gp.profiles.avatar_url ? (
              <img
                key={gp.id}
                src={gp.profiles.avatar_url}
                alt={gp.profiles.username}
                className="w-6 h-6 rounded-full object-cover"
                style={{ outline: '2px solid var(--surface)' }}
              />
            ) : (
              <div
                key={gp.id}
                className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold"
                style={{
                  background: 'var(--surface-raised)',
                  color: 'var(--text-secondary)',
                  outline: '2px solid var(--surface)',
                }}
              >
                {gp.profiles.username[0].toUpperCase()}
              </div>
            )
          ))}
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {playerCount} / {game.max_players} players
        </span>
      </div>
    </Link>
  )
}

export default async function HomePage() {
  const supabase = await createClient()

  const { data: games } = await supabase
    .from('games')
    .select(`
      *,
      profiles!games_created_by_fkey(*),
      game_players(*, profiles(*))
    `)
    .eq('status', 'waiting')
    .eq('is_public', true)
    .order('created_at', { ascending: false })
    .limit(20)

  const { data: { user } } = await supabase.auth.getUser()

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h1
            className="text-3xl font-bold"
            style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}
          >
            Open games
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Jump into a game or create your own.
          </p>
        </div>
        {user ? (
          <Link
            href="/games/create"
            className="px-4 py-2 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            + New game
          </Link>
        ) : (
          <Link
            href="/auth/signup"
            className="px-4 py-2 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            Sign up to play
          </Link>
        )}
      </div>

      {!games || games.length === 0 ? (
        <div
          className="rounded-xl p-16 text-center"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <p className="text-4xl mb-3">♠</p>
          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            No open games right now
          </p>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Be the first to{' '}
            <Link href={user ? '/games/create' : '/auth/signup'} style={{ color: 'var(--accent)' }}>
              start one
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(games as unknown as GameWithPlayers[]).map(game => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </div>
  )
}
