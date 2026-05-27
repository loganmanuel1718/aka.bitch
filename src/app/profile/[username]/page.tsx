import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const supabase = await createClient()

  const [{ data: profile }, { data: { user } }] = await Promise.all([
    supabase.from('profiles').select('*').eq('username', username).single(),
    supabase.auth.getUser(),
  ])

  if (!profile) notFound()

  const isOwn = user?.id === profile.id
  const winRate = profile.games_played > 0
    ? Math.round((profile.wins / profile.games_played) * 100)
    : null

  const statStyle = {
    background: 'var(--surface-raised)',
    border: '1px solid var(--border)',
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div
        className="rounded-xl p-8"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-5">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.username}
              className="w-20 h-20 rounded-full object-cover"
              style={{ border: '2px solid var(--border-bright)' }}
            />
          ) : (
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center text-3xl font-bold"
              style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}
            >
              {profile.username[0].toUpperCase()}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <h1
              className="text-2xl font-bold truncate"
              style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}
            >
              {profile.username}
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Member since {new Date(profile.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </p>
          </div>

          {isOwn && (
            <Link
              href="/profile/edit"
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            >
              Edit profile
            </Link>
          )}
        </div>

        <div className="mt-8 grid grid-cols-3 gap-3">
          <div className="rounded-lg p-4 text-center" style={statStyle}>
            <div className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {profile.games_played}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Games
            </div>
          </div>
          <div className="rounded-lg p-4 text-center" style={statStyle}>
            <div className="text-2xl font-bold" style={{ color: '#4ade80' }}>
              {profile.wins}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Wins
            </div>
          </div>
          <div className="rounded-lg p-4 text-center" style={statStyle}>
            <div className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {winRate !== null ? `${winRate}%` : '—'}
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Win rate
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
