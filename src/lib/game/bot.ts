import type { Card, GameState } from './types'
import { CARD_MAP } from './deck'
import { getPlayRank, isJoker, beats, validatePlay } from './ranks'

export const BOT_PREFIX = 'bot:'

export function isBotId(id: string): boolean {
  return id.startsWith(BOT_PREFIX)
}

export function makeBotId(n: number): string {
  return `${BOT_PREFIX}${n}`
}

export function botName(id: string): string {
  const n = parseInt(id.replace(BOT_PREFIX, ''), 10)
  return `Bot ${n + 1}`
}

// ─── Card helpers ─────────────────────────────────────────────────────────────

function rankOf(card: Card): number {
  return isJoker(card) ? 99 : (getPlayRank([card]) ?? 99)
}

// Weakest card = highest rank number (most expendable)
function worstCard(cards: Card[]): Card {
  return cards.reduce((w, c) => rankOf(c) > rankOf(w) ? c : w)
}

// Best card = lowest rank number
function bestCard(cards: Card[]): Card {
  const nonJokers = cards.filter(c => !isJoker(c))
  const pool = nonJokers.length > 0 ? nonJokers : cards
  return pool.reduce((b, c) => rankOf(c) < rankOf(b) ? c : b)
}

// ─── Play finding ─────────────────────────────────────────────────────────────

/**
 * Find all candidate plays of exactly `format` cards from hand that beat the
 * current top of pile (or any valid play when leading).
 * Returns arrays of Card[], sorted weakest-first (highest rank number first).
 */
function findCandidatePlays(
  handCards: Card[],
  format: number,
  currentTopCards: Card[] | null,
): Card[][] {
  const jokers    = handCards.filter(c => isJoker(c))
  const nonJokers = handCards.filter(c => !isJoker(c))
  const candidates: Card[][] = []

  // Group non-jokers by face value
  const byValue = new Map<string, Card[]>()
  for (const card of nonJokers) {
    const key = card.value
    const g = byValue.get(key) ?? []
    g.push(card)
    byValue.set(key, g)
  }

  // Try each value group — fill up to `format` using jokers if needed
  for (const group of byValue.values()) {
    if (group.length + jokers.length < format) continue

    const useFromGroup = Math.min(group.length, format)
    const useJokers    = format - useFromGroup
    const play = [...group.slice(0, useFromGroup), ...jokers.slice(0, useJokers)]

    const result = validatePlay(play, currentTopCards ? { playerId: '', cardIds: currentTopCards.map(c => c.id) } : null, format, CARD_MAP)
    if (result.valid && !result.is2Break) candidates.push(play)
  }

  // Check 2-break: (format-1) twos beat `format` cards, only when format > 1
  if (format > 1 && currentTopCards) {
    const twos = nonJokers.filter(c => c.value === '2')
    const breakCount = format - 1
    if (twos.length >= breakCount) {
      const breakPlay = twos.slice(0, breakCount)
      const result = validatePlay(breakPlay, { playerId: '', cardIds: currentTopCards.map(c => c.id) }, format, CARD_MAP)
      if (result.valid && result.is2Break) candidates.push(breakPlay)
    }
  }

  // Sort: weakest play first (highest rank number = most expendable)
  candidates.sort((a, b) => {
    const ra = getPlayRank(a) ?? 99
    const rb = getPlayRank(b) ?? 99
    return rb - ra  // higher rank number first = weaker card first
  })

  return candidates
}

// ─── Main bot decision ────────────────────────────────────────────────────────

/**
 * Returns card IDs to play, or null to pass.
 * Strategy: play the weakest valid card/combo to conserve strong cards.
 */
export function decideBotPlay(state: GameState): string[] | null {
  const hand      = state.hands[state.currentTurn]
  const handCards = hand.map(id => CARD_MAP.get(id)!).filter(Boolean)
  if (handCards.length === 0) return null

  const currentPlay = state.currentPlay
  const format      = state.format

  // Leading the round — play the single weakest card
  if (!currentPlay || format === null) {
    const card = worstCard(handCards.filter(c => !isJoker(c)))
    return card ? [card.id] : [handCards[0].id]
  }

  const currentTopCards = currentPlay.cardIds.map(id => CARD_MAP.get(id)!).filter(Boolean)
  const candidates = findCandidatePlays(handCards, format, currentTopCards)

  // No valid play → pass
  if (candidates.length === 0) return null

  // Play the weakest candidate (first in sorted list = highest rank number = most expendable)
  return candidates[0].map(c => c.id)
}

/**
 * Bot trade decision.
 * - As bitch/vice_bitch: give the best card (engine enforces this; we just pick it).
 * - As president/vice_president: give the worst card.
 */
export function decideBotTradeCard(state: GameState, botId: string): string | null {
  const hand      = state.hands[botId]
  const handCards = hand.map(id => CARD_MAP.get(id)!).filter(Boolean)
  if (handCards.length === 0) return null

  const title = state.titles[botId]
  if (title === 'bitch' || title === 'vice_bitch') {
    return bestCard(handCards).id
  }
  // president / vice_president: give the worst card
  return worstCard(handCards).id
}
