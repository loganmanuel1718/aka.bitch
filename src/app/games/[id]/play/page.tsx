'use client'

import { use, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getMyGameState, playCards, passTurn, submitTradeCard } from '../actions'
import { CARD_MAP } from '@/lib/game/deck'
import { validatePlay } from '@/lib/game/ranks'
import type { ClientGameState, Title } from '@/lib/game/types'
import type { Profile } from '@/types/database'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TITLE_LABEL: Record<Title, string> = {
  president:      '👑 President',
  vice_president: '🎖 VP',
  neutral:        'Neutral',
  vice_bitch:     'Vice Bitch',
  bitch:          '💩 Bitch',
}

const SUIT_SYMBOL: Record<string, string> = {
  clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠', joker: '🃏',
}

const SUIT_COLOR: Record<string, string> = {
  clubs: 'var(--text-primary)', diamonds: '#e05555', hearts: '#e05555', spades: 'var(--text-primary)', joker: '#a855f7',
}

function CardFace({ cardId, selected, onClick, disabled }: {
  cardId: string
  selected?: boolean
  onClick?: () => void
  disabled?: boolean
}) {
  const card = CARD_MAP.get(cardId)
  if (!card) return null

  const isJoker = card.value === 'Joker'
  const symbol  = isJoker ? '🃏' : SUIT_SYMBOL[card.suit]
  const color   = SUIT_COLOR[card.suit]

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="relative select-none rounded-xl flex flex-col justify-between p-2 transition-all"
      style={{
        width: 64,
        height: 92,
        background: selected ? 'var(--accent-muted)' : 'var(--surface-raised)',
        border: `2px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
        transform: selected ? 'translateY(-10px)' : 'none',
        cursor: disabled ? 'default' : 'pointer',
        flexShrink: 0,
      }}
    >
      <span className="text-xs font-bold" style={{ color }}>
        {isJoker ? 'JKR' : card.value}
      </span>
      <span className="text-xl self-center" style={{ color }}>
        {symbol}
      </span>
      <span className="text-xs font-bold rotate-180 self-end" style={{ color }}>
        {isJoker ? 'JKR' : card.value}
      </span>
    </button>
  )
}

function CardBack() {
  return (
    <div
      className="rounded-xl flex items-center justify-center"
      style={{
        width: 42,
        height: 60,
        background: 'var(--surface-raised)',
        border: '2px solid var(--border)',
        flexShrink: 0,
      }}
    >
      <span style={{ color: 'var(--border-bright)', fontSize: 18 }}>♠</span>
    </div>
  )
}

function PlayerSeat({ profile, isCurrentTurn, cardCount, title, isMe, hasPassed, finishPosition }: {
  profile: Profile | null
  isCurrentTurn: boolean
  cardCount: number
  title: Title | null
  isMe: boolean
  hasPassed: boolean
  finishPosition: number | null
}) {
  const name = profile?.username ?? '…'
  const initial = name[0]?.toUpperCase()

  return (
    <div className="flex flex-col items-center gap-1.5" style={{ opacity: hasPassed || finishPosition !== null ? 0.45 : 1 }}>
      <div className="relative">
        {profile?.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt={name}
            className="rounded-full object-cover"
            style={{
              width: 44, height: 44,
              border: `2px solid ${isCurrentTurn ? 'var(--accent)' : 'var(--border)'}`,
            }}
          />
        ) : (
          <div
            className="rounded-full flex items-center justify-center font-bold"
            style={{
              width: 44, height: 44,
              background: isMe ? 'var(--accent-muted)' : 'var(--surface-raised)',
              color: isMe ? 'var(--accent)' : 'var(--text-secondary)',
              border: `2px solid ${isCurrentTurn ? 'var(--accent)' : 'var(--border)'}`,
              fontSize: 16,
            }}
          >
            {initial}
          </div>
        )}
        {isCurrentTurn && (
          <div
            className="absolute -top-1 -right-1 w-3 h-3 rounded-full animate-pulse"
            style={{ background: 'var(--accent)' }}
          />
        )}
      </div>

      <div className="text-center">
        <p className="text-xs font-medium truncate max-w-[72px]" style={{ color: isMe ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
          {name}{isMe ? ' (you)' : ''}
        </p>
        {title && (
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {TITLE_LABEL[title]}
          </p>
        )}
        {finishPosition !== null ? (
          <p className="text-[10px]" style={{ color: '#4ade80' }}>
            #{finishPosition + 1} out
          </p>
        ) : hasPassed ? (
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>passed</p>
        ) : (
          <div className="flex gap-0.5 justify-center mt-0.5">
            {Array.from({ length: Math.min(cardCount, 8) }).map((_, i) => (
              <div key={i} className="w-1 h-3 rounded-sm" style={{ background: 'var(--border-bright)' }} />
            ))}
            {cardCount > 8 && <span className="text-[9px] ml-0.5" style={{ color: 'var(--text-muted)' }}>+{cardCount - 8}</span>}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Trading overlay ──────────────────────────────────────────────────────────

function TradeOverlay({ state, myId, myTitle, onSubmit }: {
  state: ClientGameState
  myId: string
  myTitle: Title | null
  onSubmit: (cardId: string) => void
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const isBitch = myTitle === 'bitch'
  const isVB    = myTitle === 'vice_bitch'
  const isPres  = myTitle === 'president'
  const isVP    = myTitle === 'vice_president'
  const isTrader = isBitch || isVB || isPres || isVP

  const alreadySubmitted =
    (isBitch && state.trade?.bitchCard) ||
    (isVB && state.trade?.viceBitchCard) ||
    (isPres && state.trade?.presidentCard) ||
    (isVP && state.trade?.vicePresidentCard)

  if (!isTrader) {
    return (
      <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.85)' }}>
        <div className="rounded-2xl p-8 text-center max-w-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <p className="text-2xl mb-3">🤝</p>
          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>Trade in progress</p>
          <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>Waiting for the President and Bitch to exchange cards…</p>
        </div>
      </div>
    )
  }

  const prompt = isBitch
    ? 'Give your best card to the President.'
    : isVB
    ? 'Give your best card to the Vice President.'
    : isPres
    ? 'Choose any card to give to the Bitch.'
    : 'Choose any card to give to the Vice Bitch.'

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 px-4" style={{ background: 'rgba(0,0,0,0.85)' }}>
      <div className="rounded-2xl p-8 w-full max-w-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h2 className="text-xl font-bold mb-1" style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}>
          {TITLE_LABEL[myTitle!]}
        </h2>
        <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>{prompt}</p>

        {alreadySubmitted ? (
          <p className="text-sm text-center py-4" style={{ color: 'var(--text-muted)' }}>
            Card submitted. Waiting for the other player…
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 justify-center mb-6">
              {state.myHand.map(id => (
                <CardFace
                  key={id}
                  cardId={id}
                  selected={selected === id}
                  onClick={() => setSelected(selected === id ? null : id)}
                />
              ))}
            </div>
            <button
              onClick={() => selected && onSubmit(selected)}
              disabled={!selected}
              className="w-full py-3 rounded-xl font-semibold text-sm transition-opacity disabled:opacity-40"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              Confirm trade
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Round over / game over overlay ──────────────────────────────────────────

function ResultOverlay({ state, profiles, isHost, onNext }: {
  state: ClientGameState
  profiles: Record<string, Profile>
  isHost: boolean
  onNext: () => void
}) {
  const isGameOver = state.phase === 'game_over'
  const winner = isGameOver
    ? Object.entries(state.presidentWins).sort(([, a], [, b]) => b - a)[0]?.[0]
    : null

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 px-4" style={{ background: 'rgba(0,0,0,0.9)' }}>
      <div className="rounded-2xl p-8 w-full max-w-md text-center" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <p className="text-4xl mb-4">{isGameOver ? '🏆' : '🃏'}</p>
        <h2 className="text-2xl font-bold mb-6" style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--text-primary)' }}>
          {isGameOver ? `${profiles[winner ?? '']?.username ?? 'Someone'} wins!` : `Round ${state.roundNumber - 1} over`}
        </h2>

        <div className="flex flex-col gap-2 mb-8">
          {state.finishedOrder.map((userId, i) => {
            const title = state.titles[userId]
            return (
              <div key={userId} className="flex items-center justify-between px-4 py-2 rounded-lg" style={{ background: 'var(--surface-raised)' }}>
                <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  #{i + 1} {profiles[userId]?.username ?? userId}
                </span>
                {title && (
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-muted)', color: 'var(--accent)' }}>
                    {TITLE_LABEL[title]}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        {isGameOver ? (
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Game over. Thanks for playing.</p>
        ) : isHost ? (
          <button
            onClick={onNext}
            className="w-full py-3 rounded-xl font-semibold text-sm"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            Start next round
          </button>
        ) : (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Waiting for the host to start the next round…</p>
        )}
      </div>
    </div>
  )
}

// ─── Main game page ───────────────────────────────────────────────────────────

export default function PlayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: gameId } = use(params)
  const router = useRouter()
  const supabase = createClient()

  const [state, setState] = useState<ClientGameState | null>(null)
  const [profiles, setProfiles] = useState<Record<string, Profile>>({})
  const [myId, setMyId] = useState<string | null>(null)
  const [hostId, setHostId] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState(false)

  const stateRef = useRef(state)
  stateRef.current = state

  const refresh = useCallback(async () => {
    const res = await getMyGameState(gameId)
    if (res.error) { setError(res.error); return }
    if (res.state) setState(res.state as unknown as ClientGameState)
  }, [gameId])

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setMyId(user.id)

      const { data: game } = await supabase
        .from('games')
        .select('created_by, game_players(user_id)')
        .eq('id', gameId)
        .single()

      if (game) {
        setHostId(game.created_by)
        const playerIds = (game.game_players as unknown as { user_id: string }[]).map(p => p.user_id)
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('*')
          .in('id', playerIds)
        if (profileRows) {
          setProfiles(Object.fromEntries(profileRows.map(p => [p.id, p])))
        }
      }

      await refresh()
      setLoading(false)
    }

    init()

    const channel = supabase
      .channel(`play:${gameId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${gameId}` },
        () => refresh(),
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [gameId])

  function toggleCard(id: string) {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
    setError('')
  }

  async function handlePlay() {
    if (!selected.length || acting) return
    setActing(true)
    setError('')
    const res = await playCards(gameId, selected)
    if (res.error) {
      setError(res.error)
    } else if (res.state) {
      setState(res.state as unknown as ClientGameState)
      setSelected([])
    }
    setActing(false)
  }

  async function handlePass() {
    if (acting) return
    setActing(true)
    setError('')
    const res = await passTurn(gameId)
    if (res.error) {
      setError(res.error)
    } else if (res.state) {
      setState(res.state as unknown as ClientGameState)
      setSelected([])
    }
    setActing(false)
  }

  async function handleTrade(cardId: string) {
    if (acting) return
    setActing(true)
    const res = await submitTradeCard(gameId, cardId)
    if (res.error) {
      setError(res.error)
    } else if (res.state) {
      setState(res.state as unknown as ClientGameState)
    }
    setActing(false)
  }

  // Validate selected cards against current state
  const validationResult = state && selected.length > 0
    ? (() => {
        const cards = selected.map(id => CARD_MAP.get(id)!).filter(Boolean)
        const currentCards = state.currentPlay?.cardIds.map(id => CARD_MAP.get(id)!).filter(Boolean) ?? null
        return validatePlay(cards, state.currentPlay, state.format, CARD_MAP)
      })()
    : null

  const isMyTurn = state?.currentTurn === myId
  const myTitle  = myId ? (state?.titles[myId] ?? null) : null
  const isHost   = myId === hostId

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--background)' }}>
        <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: 'var(--border-bright)', borderTopColor: 'var(--accent)' }} />
      </div>
    )
  }

  const otherPlayers = state.playerOrder.filter(id => id !== myId)
  const currentPlayCards = state.currentPlay?.cardIds ?? []

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--background)' }}>

      {/* Trade overlay */}
      {state.phase === 'trading' && myId && (
        <TradeOverlay state={state} myId={myId} myTitle={myTitle} onSubmit={handleTrade} />
      )}

      {/* Round/game over overlay */}
      {(state.phase === 'round_over' || state.phase === 'game_over') && myId && (
        <ResultOverlay
          state={state}
          profiles={profiles}
          isHost={isHost}
          onNext={async () => {
            // Host triggers next round by reloading state (server already transitioned)
            await refresh()
          }}
        />
      )}

      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <span style={{ fontFamily: 'var(--font-geist-mono)', color: 'var(--accent)', fontWeight: 700 }}>
          aka.bitch
        </span>
        <div className="flex items-center gap-4">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Round {state.roundNumber} · First to {state.winsNeeded} win{state.winsNeeded !== 1 ? 's' : ''}
          </span>
          {Object.entries(state.presidentWins).filter(([, w]) => w > 0).map(([uid, w]) => (
            <span key={uid} className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {profiles[uid]?.username ?? uid}: {w}W
            </span>
          ))}
        </div>
      </div>

      {/* Opponent seats */}
      <div className="flex justify-center gap-6 py-6 flex-wrap px-4">
        {otherPlayers.map(uid => (
          <PlayerSeat
            key={uid}
            profile={profiles[uid] ?? null}
            isCurrentTurn={state.currentTurn === uid}
            cardCount={(state as unknown as { playerCardCounts: Record<string, number> }).playerCardCounts?.[uid] ?? 0}
            title={state.titles[uid] ?? null}
            isMe={false}
            hasPassed={state.passed.includes(uid)}
            finishPosition={state.finishedOrder.indexOf(uid) !== -1 ? state.finishedOrder.indexOf(uid) : null}
          />
        ))}
      </div>

      {/* Pile */}
      <div className="flex-1 flex flex-col items-center justify-center gap-4 py-4">
        <div
          className="rounded-2xl flex flex-col items-center justify-center gap-3 p-6"
          style={{
            minHeight: 160,
            minWidth: 280,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          {currentPlayCards.length > 0 ? (
            <>
              <div className="flex gap-2 flex-wrap justify-center">
                {currentPlayCards.map(id => (
                  <CardFace key={id} cardId={id} disabled />
                ))}
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                played by {profiles[state.currentPlay!.playerId]?.username ?? '…'}
              </p>
            </>
          ) : (
            <div className="text-center">
              <p className="text-3xl mb-2">♠</p>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {state.format ? 'Pile cleared — lead with anything' : 'Lead the round'}
              </p>
            </div>
          )}
        </div>

        {error && (
          <p className="text-sm px-4 py-2 rounded-lg" style={{ background: 'var(--accent-muted)', color: 'var(--accent-hover)' }}>
            {error}
          </p>
        )}

        {/* Action buttons */}
        {isMyTurn && state.phase === 'playing' && (
          <div className="flex gap-3">
            <button
              onClick={handlePlay}
              disabled={!selected.length || !validationResult?.valid || acting}
              className="px-6 py-2.5 rounded-xl font-semibold text-sm transition-opacity disabled:opacity-40"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              {acting ? '…' : validationResult?.isBurn ? 'Burn pile 🔥' : validationResult?.is2Break ? 'Break with 2' : 'Play'}
            </button>
            <button
              onClick={handlePass}
              disabled={acting}
              className="px-5 py-2.5 rounded-xl text-sm transition-colors disabled:opacity-40"
              style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            >
              Pass
            </button>
          </div>
        )}

        {!isMyTurn && state.phase === 'playing' && (
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Waiting for {profiles[state.currentTurn]?.username ?? '…'} to play…
          </p>
        )}
      </div>

      {/* My hand */}
      <div style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)' }} className="px-4 py-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            {myId && (
              <PlayerSeat
                profile={profiles[myId] ?? null}
                isCurrentTurn={isMyTurn}
                cardCount={state.myHand.length}
                title={myTitle}
                isMe
                hasPassed={myId ? state.passed.includes(myId) : false}
                finishPosition={myId && state.finishedOrder.includes(myId) ? state.finishedOrder.indexOf(myId) : null}
              />
            )}
          </div>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {selected.length > 0 ? `${selected.length} selected` : `${state.myHand.length} cards`}
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {state.myHand.length === 0 ? (
            <p className="text-sm py-4" style={{ color: 'var(--text-muted)' }}>You have no cards.</p>
          ) : (
            state.myHand.map(id => (
              <CardFace
                key={id}
                cardId={id}
                selected={selected.includes(id)}
                onClick={() => isMyTurn && state.phase === 'playing' ? toggleCard(id) : undefined}
                disabled={!isMyTurn || state.phase !== 'playing'}
              />
            ))
          )}
        </div>
      </div>
    </div>
  )
}
