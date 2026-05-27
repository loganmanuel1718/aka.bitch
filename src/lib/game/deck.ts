import type { Card, Suit, Value } from './types'

const SUITS: Suit[] = ['clubs', 'diamonds', 'hearts', 'spades']
const VALUES: Value[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']

const SUIT_ABBR: Record<Suit, string> = {
  clubs: 'C', diamonds: 'D', hearts: 'H', spades: 'S', joker: 'X',
}

export function generateDeck(): Card[] {
  const cards: Card[] = []

  for (const suit of SUITS) {
    for (const value of VALUES) {
      cards.push({ id: `${value}${SUIT_ABBR[suit]}`, suit, value })
    }
  }

  // Two jokers
  cards.push({ id: 'JokerA', suit: 'joker', value: 'Joker' })
  cards.push({ id: 'JokerB', suit: 'joker', value: 'Joker' })

  return cards
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function deal(deck: Card[], playerIds: string[]): Record<string, string[]> {
  const shuffled = shuffle(deck)
  const hands: Record<string, string[]> = {}
  for (const id of playerIds) hands[id] = []

  for (let i = 0; i < shuffled.length; i++) {
    hands[playerIds[i % playerIds.length]].push(shuffled[i].id)
  }

  return hands
}

export function buildCardMap(deck: Card[]): Map<string, Card> {
  return new Map(deck.map(c => [c.id, c]))
}

export const FULL_DECK = generateDeck()
export const CARD_MAP = buildCardMap(FULL_DECK)
