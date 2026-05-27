import type { Card, CardPlay } from './types'

// Lower number = higher rank
const RANK_VALUE: Record<string, number> = {
  KH:  2,   // King of Hearts
  OEJ: 3,   // One-Eyed Jacks (JS, JH)
  '2': 4,
  A:   5,
  K:   6,
  Q:   7,
  J:   8,
  '10': 9,
  '9': 10,
  '8': 11,
  '7': 12,
  '6': 13,
  '5': 14,
  '4': 15,
  '3': 16,
}

// Is this card a One-Eyed Jack?
export function isOEJ(card: Card): boolean {
  return card.value === 'J' && (card.suit === 'spades' || card.suit === 'hearts')
}

// Is this card the King of Hearts?
export function isKoH(card: Card): boolean {
  return card.value === 'K' && card.suit === 'hearts'
}

export function isJoker(card: Card): boolean {
  return card.value === 'Joker'
}

// Rank key for a single non-Joker card
function cardRankKey(card: Card): string {
  if (isKoH(card)) return 'KH'
  if (isOEJ(card)) return 'OEJ'
  return card.value
}

export function getCardRankValue(card: Card): number {
  if (isJoker(card)) return 0  // Joker rank determined by context
  return RANK_VALUE[cardRankKey(card)] ?? 99
}

/**
 * Get the rank value of a set of cards played together.
 * Returns null if the play is invalid (mismatched non-Joker cards).
 *
 * Special cases:
 * - 666: exactly 3 real (non-Joker) 6s → rank 1
 * - KoH rank only if ALL non-Joker cards are K♥
 * - OEJ rank only if ALL non-Joker cards are OEJ (J♠ or J♥)
 * - Jokers take the rank of the non-Joker cards they're paired with
 */
export function getPlayRank(cards: Card[]): number | null {
  const nonJokers = cards.filter(c => !isJoker(c))
  const jokerCount = cards.length - nonJokers.length

  if (nonJokers.length === 0) {
    // All jokers — can match anything; for comparison purposes treat as rank 0 (strongest)
    // In practice the engine won't allow leading with pure jokers in round 1
    return 0
  }

  // All non-Joker cards must share the same face value
  const faceValue = nonJokers[0].value
  if (!nonJokers.every(c => c.value === faceValue)) return null

  // 666 special: exactly 3 real 6s (no Joker substitution)
  if (faceValue === '6' && nonJokers.length === 3 && jokerCount === 0) {
    return 1
  }

  // Determine special rank for the group
  const allKoH = nonJokers.every(c => isKoH(c))
  const allOEJ  = nonJokers.every(c => isOEJ(c))

  if (allKoH) return RANK_VALUE['KH']
  if (allOEJ) return RANK_VALUE['OEJ']

  return RANK_VALUE[faceValue] ?? null
}

/**
 * Returns true if `play` beats `against`.
 * Handles the 2-breaker: N twos beat an (N+1)-card play.
 */
export function beats(
  play: Card[],
  against: Card[],
): boolean {
  const playRank    = getPlayRank(play)
  const againstRank = getPlayRank(against)
  if (playRank === null || againstRank === null) return false

  const nonJokerPlay = play.filter(c => !isJoker(c))
  const allTwos = nonJokerPlay.length > 0 && nonJokerPlay.every(c => c.value === '2')

  // 2-breaker: N twos beat an (N+1)-card play — play is smaller than against
  if (allTwos && play.length === against.length - 1) return true

  // Normal comparison: same count, lower rank number = beats
  if (play.length !== against.length) return false
  return playRank < againstRank
}

/**
 * Returns true if the play burns the pile
 * (exact same card values as the current top play).
 */
export function isBurn(play: Card[], against: Card[]): boolean {
  if (play.length !== against.length) return false

  const playRank    = getPlayRank(play)
  const againstRank = getPlayRank(against)
  if (playRank === null || againstRank === null) return false

  return playRank === againstRank
}

/**
 * Validate whether `cards` can be played given current game state.
 * Returns { valid, error?, isBurn?, is2Break? }
 */
export function validatePlay(
  cards: Card[],
  currentPlay: CardPlay | null,
  format: number | null,
  cardMap: Map<string, Card>,
): { valid: boolean; error?: string; isBurn?: boolean; is2Break?: boolean } {
  if (cards.length === 0) return { valid: false, error: 'Select at least one card.' }

  const nonJokers = cards.filter(c => !isJoker(c))
  const jokers    = cards.filter(c => isJoker(c))

  // Non-Joker cards must all share a face value
  if (nonJokers.length > 1) {
    const faceValue = nonJokers[0].value
    if (!nonJokers.every(c => c.value === faceValue)) {
      return { valid: false, error: 'All cards must be the same rank (Jokers are wild).' }
    }
  }

  // Jokers can't be led on their own (except as a pure-joker play in open round — edge case disallowed)
  if (nonJokers.length === 0 && jokers.length > 0) {
    return { valid: false, error: 'Cannot play only Jokers — pair them with another card.' }
  }

  const playRank = getPlayRank(cards)
  if (playRank === null) return { valid: false, error: 'Invalid combination.' }

  // No current play → leading the round, any valid combo is fine
  if (!currentPlay || format === null) return { valid: true }

  const currentCards = currentPlay.cardIds.map(id => cardMap.get(id)!).filter(Boolean)
  const currentRank  = getPlayRank(currentCards)
  if (currentRank === null) return { valid: false, error: 'Internal error reading pile.' }

  // Check 2-breaker
  const allTwos = nonJokers.length > 0 && nonJokers.every(c => c.value === '2')
  if (allTwos && cards.length === format - 1 && format > 1) {
    return { valid: true, is2Break: true }
  }

  // Normal play: must match format
  if (cards.length !== format) {
    return { valid: false, error: `Must play exactly ${format} card${format !== 1 ? 's' : ''}.` }
  }

  // Must beat current play
  if (isBurn(cards, currentCards)) return { valid: true, isBurn: true }
  if (!beats(cards, currentCards)) return { valid: false, error: 'Play must beat the current top.' }

  return { valid: true }
}
