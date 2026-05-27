export type Suit = 'clubs' | 'diamonds' | 'hearts' | 'spades' | 'joker'
export type Value = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A' | 'Joker'

export interface Card {
  id: string   // e.g. "6H", "KH", "JS", "JokerA", "JokerB"
  suit: Suit
  value: Value
}

export type Title = 'president' | 'vice_president' | 'neutral' | 'vice_bitch' | 'bitch'

export type GamePhase = 'trading' | 'playing' | 'round_over' | 'game_over'

export interface CardPlay {
  playerId: string
  cardIds: string[]   // card IDs from the deck
}

export interface PlayerState {
  userId: string
  seatOrder: number
  cardCount: number
  finishPosition: number | null   // null while still playing
  title: Title | null             // title from previous round
}

export interface TradeState {
  // bitch → president
  bitchCard: string | null
  presidentCard: string | null
  // vice_bitch → vice_president (only if both roles exist)
  viceBitchCard: string | null
  vicePresidentCard: string | null
}

export interface GameState {
  phase: GamePhase
  roundNumber: number
  winsNeeded: number

  // Full hands — server only, never sent raw to clients
  hands: Record<string, string[]>   // userId → card IDs

  // Turn/pile
  playerOrder: string[]             // userIds in seat order
  currentTurn: string
  format: number | null             // cards per play, set by first play
  pile: CardPlay[]                  // all plays this round (passes excluded)
  currentPlay: CardPlay | null      // last play on pile
  passed: string[]                  // userIds who passed this round
  activeInRound: string[]           // userIds still eligible to play

  // Round results
  finishedOrder: string[]           // userIds in order they went out this round
  presidentWins: Record<string, number>  // cumulative president wins per player

  // Persistent titles (updated end of each round)
  titles: Record<string, Title>

  // Trading
  trade: TradeState | null
}

// What each client receives — hands stripped to only their own
export interface ClientGameState extends Omit<GameState, 'hands'> {
  myHand: string[]   // only this player's cards
}
