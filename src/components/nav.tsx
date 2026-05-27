'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Profile } from '@/types/database'

export default function Nav() {
  const router = useRouter()
  const supabase = createClient()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      setProfile(data)
      setLoading(false)
    }

    loadProfile()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      loadProfile()
    })

    return () => subscription.unsubscribe()
  }, [])

  async function signOut() {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <nav
      style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
      }}
      className="sticky top-0 z-50"
    >
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link
          href="/"
          style={{ color: 'var(--accent)', fontFamily: 'var(--font-geist-mono)' }}
          className="text-lg font-bold tracking-tight hover:opacity-80 transition-opacity"
        >
          aka.bitch
        </Link>

        <div className="flex items-center gap-3">
          {loading ? null : profile ? (
            <>
              <Link
                href="/games/create"
                style={{
                  background: 'var(--accent)',
                  color: '#fff',
                }}
                className="px-3 py-1.5 rounded text-sm font-medium hover:opacity-90 transition-opacity"
              >
                New game
              </Link>
              <Link
                href={`/profile/${profile.username}`}
                style={{ color: 'var(--text-secondary)' }}
                className="text-sm hover:text-white transition-colors flex items-center gap-2"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.username}
                    className="w-7 h-7 rounded-full object-cover"
                    style={{ border: '1px solid var(--border-bright)' }}
                  />
                ) : (
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                    style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}
                  >
                    {profile.username[0].toUpperCase()}
                  </div>
                )}
                <span>{profile.username}</span>
              </Link>
              <button
                onClick={signOut}
                style={{ color: 'var(--text-muted)' }}
                className="text-sm hover:text-white transition-colors"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                style={{ color: 'var(--text-secondary)' }}
                className="text-sm hover:text-white transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/auth/signup"
                style={{ background: 'var(--accent)', color: '#fff' }}
                className="px-3 py-1.5 rounded text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
