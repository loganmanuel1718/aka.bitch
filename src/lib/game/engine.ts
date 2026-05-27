import type { Card, CardPlay, GameState, Title, TradeState } from './types'
import { deal, FULL_DECK, CARD_MAP } from './deck'
import { validatePlay, getPlayRank, isJoker } from './ranks'
import { isBotId, decideBotPlay, decideBotTradeCard, makeBotId } from './bot'

// ─── Title assignment ────────────────────────────────────────────────────────

export function assignTitles(finishedOrder: string[]): Record<string, Title> {
  const n = finishedOrder.length
  const titles: Record<string, Title> = {}

  finishedOrder.forEach((userId, i) => {
    if (i === 0) {
      titles[userId] = 'president'
    } else if (i === n - 1) {
      titles[userId] = 'bitch'
    } else if (n >= 4 && i === 1) {
      titles[userId] = 'vice_president'
    } else if (n >= 4 && i === n - 2) {
      titles[userId] = 'vice_bitch'
    } else {
      titles[userId] = 'neutral'
    }
  })

  return titles
}

// Best card in a hand = lowest rank number
function bestCardId(handIds: string[]): string {
  return handIds.reduce((best, id) => {
    const bCard = CARD_MAP.get(best)!
    const cCard = CARD_MAP.get(id)!
    if (isJoker(bCard)) return id
    if (isJoker(cCard)) return best
    const bRank = getPlayRank([bCard]) ?? 99
    const cRank = getPlayRank([cCard]) ?? 99
    return cRank < bRank ? id : best
  })
}

// ─── Init ────────────────────────────────────────────────────────────────────

export function initGame(
  humanPlayerIds: string[],   // real player IDs in seat order
  winsNeeded: number,
  botCount: number = 0,
  existingTitles: Record<string, Title> = {},
  existingWins: Record<string, number> = {},
): GameState {
  // Interleave bots among humans so they're spread around the table
  const allPlayers: string[] = []
  for (let i = 0; i < humanPlayerIds.length + botCount; i++) {
    if (i < humanPlayerIds.length) allPlayers.push(humanPlayerIds[i])
    else allPlayers.push(makeBotId(i - humanPlayerIds.length))
  }

  const hands = deal(FULL_DECK, allPlayers)

  // Find who has 3♣ for round 1
  const starterIndex = allPlayers.findIndex(id => hands[id].includes('3C'))
  const starterId = starterIndex !== -1 ? allPlayers[starterIndex] : allPlayers[0]

  return {
    phase: 'playing',
    roundNumber: 1,
    winsNeeded,
    hands,
    playerOrder: allPlayers,
    currentTurn: starterId,
    format: null,
    pile: [],
    currentPlay: null,
    passed: [],
    activeInRound: [...allPlayers],
    finishedOrder: [],
    presidentWins: { ...existingWins },
    titles: { ...existingTitles },
    trade: null,
  }
}

// ─── New round ───────────────────────────────────────────────────────────────

function startNewRound(prev: GameState): GameState {
  const titles = assignTitles(prev.finishedOrder)
  const wins = { ...prev.presidentWins }
  const president = prev.finishedOrder[0]
  wins[president] = (wins[president] ?? 0) + 1

  if (wins[president] >= prev.winsNeeded) {
    return { ...prev, phase: 'game_over', titles, presidentWins: wins }
  }

  const hands = deal(FULL_DECK, prev.playerOrder)
  const bitch = prev.finishedOrder[prev.finishedOrder.length - 1]

  const vp        = prev.finishedOrder.find(id => titles[id] === 'vice_president')
  const viceBitch = prev.finishedOrder.find(id => titles[id] === 'vice_bitch')

  const trade: TradeState = {
    bitchCard: null,
    presidentCard: null,
    viceBitchCard: vp && viceBitch ? null : undefined as unknown as null,
    vicePresidentCard: vp && viceBitch ? null : undefined as unknown as null,
  }

  const newState: GameState = {
    phase: 'trading',
    roundNumber: prev.roundNumber + 1,
    winsNeeded: prev.winsNeeded,
    hands,
    playerOrder: prev.playerOrder,
    currentTurn: bitch,
    format: null,
    pile: [],
    currentPlay: null,
    passed: [],
    activeInRound: [...prev.playerOrder],
    finishedOrder: [],
    presidentWins: wins,
    titles,
    trade,
  }

  // Auto-process any bot trades immediately
  return processBotTrades(newState)
}

// ─── Turn helpers ─────────────────────────────────────────────────────────────

function nextActiveTurn(state: GameState, afterId: string): string {
  const order = state.playerOrder
  const idx = order.indexOf(afterId)
  for (let i = 1; i <= order.length; i++) {
    const candidate = order[(idx + i) % order.length]
    if (state.activeInRound.includes(candidate)) return candidate
  }
  return afterId
}

function roundEnded(state: GameState): boolean {
  return state.activeInRound.length <= 1
}

function handleRoundEnd(state: GameState): GameState {
  const remaining = state.activeInRound.filter(id => state.hands[id]?.length > 0)
  const finishedOrder = [...state.finishedOrder, ...remaining]
  return startNewRound({ ...state, finishedOrder, activeInRound: [] })
}

// ─── Bot trade processing ─────────────────────────────────────────────────────

function processBotTrades(state: GameState): GameState {
  if (state.phase !== 'trading' || !state.trade) return state

  const titles = state.titles
  const president = Object.entries(titles).find(([, t]) => t === 'president')?.[0]
  const bitch     = Object.entries(titles).find(([, t]) => t === 'bitch')?.[0]
  const vp        = Object.entries(titles).find(([, t]) => t === 'vice_president')?.[0]
  const vb        = Object.entries(titles).find(([, t]) => t === 'vice_bitch')?.[0]

  let trade = { ...state.trade }

  // Auto-fill bot sides of the trade
  if (bitch && isBotId(bitch) && !trade.bitchCard) {
    trade.bitchCard = decideBotTradeCard(state, bitch)
  }
  if (president && isBotId(president) && !trade.presidentCard) {
    trade.presidentCard = decideBotTradeCard(state, president)
  }
  if (vb && isBotId(vb) && !trade.viceBitchCard) {
    trade.viceBitchCard = decideBotTradeCard(state, vb)
  }
  if (vp && isBotId(vp) && !trade.vicePresidentCard) {
    trade.vicePresidentCard = decideBotTradeCard(state, vp)
  }

  const presTradeComplete = !!(trade.bitchCard && trade.presidentCard)
  const vpTradeNeeded     = !!(vp && vb)
  const vpTradeComplete   = !vpTradeNeeded || !!(trade.viceBitchCard && trade.vicePresidentCard)

  if (presTradeComplete && vpTradeComplete) {
    const newHands = { ...state.hands }

    if (trade.bitchCard && trade.presidentCard && president && bitch) {
      newHands[president] = [...newHands[president].filter(id => id !== trade.presidentCard), trade.bitchCard]
      newHands[bitch]     = [...newHands[bitch].filter(id => id !== trade.bitchCard), trade.presidentCard!]
    }
    if (trade.viceBitchCard && trade.vicePresidentCard && vp && vb) {
      newHands[vp] = [...newHands[vp].filter(id => id !== trade.vicePresidentCard), trade.viceBitchCard]
      newHands[vb] = [...newHands[vb].filter(id => id !== trade.viceBitchCard), trade.vicePresidentCard!]
    }

    const bitchTurn = bitch ?? state.playerOrder[0]
    return { ...state, hands: newHands, trade: null, phase: 'playing', currentTurn: bitchTurn }
  }

  return { ...state, trade }
}

// ─── Bot turn processing ──────────────────────────────────────────────────────

export function processBotTurns(state: GameState): GameState {
  // Keep processing as long as the current player is a bot and game is active
  let s = state
  let safety = 0
  while (
    (s.phase === 'playing' && isBotId(s.currentTurn)) ||
    (s.phase === 'trading' && s.trade !== null)
  ) {
    if (safety++ > 200) break  // guard against infinite loop

    if (s.phase === 'trading') {
      const after = processBotTrades(s)
      if (after.phase === s.phase && JSON.stringify(after.trade) === JSON.stringify(s.trade)) break
      s = after
      continue
    }

    // Bot play phase
    const cardIds = decideBotPlay(s)
    if (cardIds) {
      s = applyPlay(s, s.currentTurn, cardIds)
    } else {
      s = applyPass(s, s.currentTurn)
    }
  }
  return s
}

// ─── Apply play ───────────────────────────────────────────────────────────────

export function applyPlay(
  state: GameState,
  playerId: string,
  cardIds: string[],
): GameState {
  if (state.phase !== 'playing') throw new Error('Not in playing phase.')
  if (state.currentTurn !== playerId) throw new Error('Not your turn.')

  const hand = state.hands[playerId]
  if (!cardIds.every(id => hand.includes(id))) throw new Error('Card not in hand.')

  const cards = cardIds.map(id => CARD_MAP.get(id)!).filter(Boolean)
  const result = validatePlay(cards, state.currentPlay, state.format, CARD_MAP)
  if (!result.valid) throw new Error(result.error ?? 'Invalid play.')

  const newHand     = hand.filter(id => !cardIds.includes(id))
  const newHands    = { ...state.hands, [playerId]: newHand }
  const newFormat   = result.is2Break ? cardIds.length : (state.format ?? cardIds.length)
  const newPlay: CardPlay = { playerId, cardIds }
  const newPile     = result.isBurn ? [] : [...state.pile, newPlay]
  const newCurrentPlay = result.isBurn ? null : newPlay
  const resetPassed = result.isBurn || result.is2Break

  let newActive   = [...state.activeInRound]
  let newFinished = [...state.finishedOrder]
  let newPassed   = resetPassed ? [] : state.passed

  if (newHand.length === 0) {
    newFinished.push(playerId)
    newActive = newActive.filter(id => id !== playerId)
  }

  const nextTurn = nextActiveTurn(
    { ...state, activeInRound: newActive, passed: newPassed },
    playerId,
  )

  const nextState: GameState = {
    ...state,
    hands: newHands,
    format: result.isBurn ? null : newFormat,
    pile: newPile,
    currentPlay: newCurrentPlay,
    passed: newPassed,
    activeInRound: newActive,
    finishedOrder: newFinished,
    currentTurn: nextTurn,
  }

  if (roundEnded(nextState)) return handleRoundEnd(nextState)
  return nextState
}

// ─── Apply pass ───────────────────────────────────────────────────────────────

export function applyPass(state: GameState, playerId: string): GameState {
  if (state.phase !== 'playing') throw new Error('Not in playing phase.')
  if (state.currentTurn !== playerId) throw new Error('Not your turn.')

  const newPassed = [...state.passed, playerId]
  const newActive = state.activeInRound.filter(id => id !== playerId)
  const nextTurn  = nextActiveTurn({ ...state, activeInRound: newActive }, playerId)

  const nextState: GameState = {
    ...state,
    passed: newPassed,
    activeInRound: newActive,
    currentTurn: nextTurn,
  }

  if (roundEnded(nextState)) return handleRoundEnd(nextState)
  return nextState
}

// ─── Apply trade ──────────────────────────────────────────────────────────────

export function applyTrade(
  state: GameState,
  playerId: string,
  cardId: string,
): GameState {
  if (state.phase !== 'trading') throw new Error('Not in trading phase.')
  if (!state.trade) throw new Error('No active trade.')

  const hand = state.hands[playerId]
  if (!hand.includes(cardId)) throw new Error('Card not in hand.')

  const titles    = state.titles
  const president = Object.entries(titles).find(([, t]) => t === 'president')?.[0]
  const bitch     = Object.entries(titles).find(([, t]) => t === 'bitch')?.[0]
  const vp        = Object.entries(titles).find(([, t]) => t === 'vice_president')?.[0]
  const vb        = Object.entries(titles).find(([, t]) => t === 'vice_bitch')?.[0]

  let trade = { ...state.trade }

  if (playerId === bitch) {
    if (bestCardId(hand) !== cardId) throw new Error('Bitch must give their best card.')
    trade.bitchCard = cardId
  } else if (playerId === president) {
    trade.presidentCard = cardId
  } else if (playerId === vb) {
    if (bestCardId(hand) !== cardId) throw new Error('Vice Bitch must give their best card.')
    trade.viceBitchCard = cardId
  } else if (playerId === vp) {
    trade.vicePresidentCard = cardId
  } else {
    throw new Error('You are not part of a trade.')
  }

  const updated = { ...state, trade }
  // After human submits, process any bot sides that are now unblocked
  return processBotTrades(updated)
}

// ─── Sanitize for client ──────────────────────────────────────────────────────

export function sanitizeForClient(state: GameState, userId: string) {
  const { hands, ...rest } = state
  return {
    ...rest,
    myHand: hands[userId] ?? [],
    playerCardCounts: Object.fromEntries(
      Object.entries(hands).map(([id, h]) => [id, h.length])
    ),
  }
}
