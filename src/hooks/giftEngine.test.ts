import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PartyTeam } from '../types/game.ts'
import type { GiftGameState } from '../types/gifts.ts'
import {
  canStartGiftGame,
  computeGiftAwards,
  createGiftGame,
  getEligiblePlayers,
  getStealableOpenedGifts,
  isOwnGiftTapBlocked,
  reduceGiftGame,
  type GiftEngineCtx,
} from './giftEngine.ts'

function makeCtx(randVal = 0): GiftEngineCtx {
  let seq = 0
  let clock = 1000
  return {
    rand: () => randVal,
    now: () => (clock += 100),
    id: () => `id-${++seq}`,
  }
}

function setupThreePlayerGame(ctx = makeCtx()): GiftGameState {
  let state = createGiftGame({
    players: [
      { id: 'p1', name: 'An', color: '#D43F3A' },
      { id: 'p2', name: 'Binh', color: '#4696A9' },
      { id: 'p3', name: 'Chi', color: '#F5BD4B' },
    ],
  })
  state = reduceGiftGame(
    state,
    { type: 'ADD_GIFT', giverId: 'p1', wrapStyle: 'crimson', clue: 'Soft!', label: 'Red box' },
    ctx,
  )
  state = reduceGiftGame(
    state,
    { type: 'ADD_GIFT', giverId: 'p2', wrapStyle: 'teal', clue: 'Crunchy!', label: 'Blue bag' },
    ctx,
  )
  state = reduceGiftGame(
    state,
    { type: 'ADD_GIFT', giverId: 'p3', wrapStyle: 'gold', clue: 'Shiny!', label: 'Gold box' },
    ctx,
  )
  return state
}

describe('giftEngine setup & import', () => {
  it('imports party teams replacing starter defaults and deduplicating names', () => {
    const ctx = makeCtx()
    let state = createGiftGame()
    const teams: PartyTeam[] = [
      { id: 't1', name: 'Red Wolves', color: '#D43F3A' },
      { id: 't2', name: 'Snow Owls', color: '#4696A9' },
      { id: 't3', name: 'red wolves', color: '#F5BD4B' },
    ]
    state = reduceGiftGame(state, { type: 'IMPORT_PARTY_TEAMS', teams }, ctx)
    assert.equal(state.players.length, 2)
    assert.equal(state.players[0]?.name, 'Red Wolves')
    assert.equal(state.players[1]?.name, 'Snow Owls')
  })

  it('requires at least 2 named players and 1 gift to start', () => {
    let state = createGiftGame()
    assert.equal(canStartGiftGame(state), false)
    state = reduceGiftGame(
      state,
      { type: 'ADD_GIFT', giverId: null, wrapStyle: 'pine', clue: '', label: 'Bonus' },
      makeCtx(),
    )
    assert.equal(canStartGiftGame(state), true)
  })
})

describe('giftEngine no-spoiler own-gift guard & emergency swap', () => {
  it('blocks tapping own gift when another wrapped gift exists', () => {
    const ctx = makeCtx()
    let state = setupThreePlayerGame(ctx)
    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p1' }, ctx)

    const ownGift = state.gifts.find((g) => g.giverId === 'p1')!
    assert.equal(isOwnGiftTapBlocked(state, ownGift.id), true)

    const unchanged = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: ownGift.id }, ctx)
    assert.equal(unchanged.phase, 'PICK_GIFT')
    assert.equal(unchanged.pendingGiftId, null)
  })

  it('triggers emergency swap when the last wrapped gift belongs to active player', () => {
    const ctx = makeCtx()
    let state = setupThreePlayerGame(ctx)
    state = reduceGiftGame(
      state,
      { type: 'SET_SETTINGS', patch: { enableDares: false, enableKeepOrTrade: false, enableRibbonCards: false } },
      ctx,
    )
    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)

    // p2 opens p3's gift
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p2' }, ctx)
    const g3 = state.gifts.find((g) => g.giverId === 'p3')!
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g3.id }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'SUBMIT_GIVER_GUESS', guessedGiverId: 'p3' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)

    // p3 opens p2's gift
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p3' }, ctx)
    const g2 = state.gifts.find((g) => g.giverId === 'p2')!
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g2.id }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'SUBMIT_GIVER_GUESS', guessedGiverId: 'p1' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)

    // Only p1's own gift remains wrapped; p1 must get emergency swap
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p1' }, ctx)
    const g1 = state.gifts.find((g) => g.giverId === 'p1')!
    assert.equal(isOwnGiftTapBlocked(state, g1.id), false)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g1.id }, ctx)
    assert.equal(state.phase, 'TWIST')
    assert.equal(state.activeTwist?.kind, 'emergency-swap')

    const stealable = getStealableOpenedGifts(state, 'p1', g1.id)
    assert.ok(stealable.length >= 1)
    const victimGift = stealable[0]!
    const victimId = victimGift.ownerId!

    state = reduceGiftGame(
      state,
      { type: 'RESOLVE_EMERGENCY_SWAP', targetGiftId: victimGift.id },
      ctx,
    )
    assert.equal(state.phase, 'UNWRAP')
    assert.equal(state.unwrapContext?.unwrapperId, victimId)
    assert.equal(state.unwrapContext?.stolenByPlayerId, 'p1')

    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'SUBMIT_GIVER_GUESS', guessedGiverId: 'p1' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)
    assert.equal(state.phase, 'FINALE')
  })
})

describe('giftEngine keep-or-trade, steals, bonus round & awards', () => {
  it('enforces no-self-gift invariant on steal and lets victim unwrap mystery box', () => {
    const ctx = makeCtx(0)
    let state = setupThreePlayerGame(ctx)
    state = reduceGiftGame(
      state,
      { type: 'SET_SETTINGS', patch: { enableDares: false, enableRibbonCards: false, enableKeepOrTrade: true } },
      ctx,
    )
    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)

    // Turn 1: p1 opens g2 (from p2)
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p1' }, ctx)
    const g2 = state.gifts.find((g) => g.giverId === 'p2')!
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g2.id }, ctx)
    state = reduceGiftGame(state, { type: 'KEEP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'SUBMIT_GIVER_GUESS', guessedGiverId: 'p2' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)

    // Turn 2: p3 picks g1 (from p1). p1 owns g2, so p3 MUST NOT be allowed to steal g2
    // because p1 would end up opening g1 (their own gift)! And g3 belongs to p3.
    // Engine skips the empty keep-or-trade twist straight to UNWRAP.
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p3' }, ctx)
    const g1 = state.gifts.find((g) => g.giverId === 'p1')!
    const stealable = getStealableOpenedGifts(state, 'p3', g1.id)
    assert.equal(stealable.length, 0)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g1.id }, ctx)
    assert.equal(state.phase, 'UNWRAP')
    assert.equal(state.activeTwist, null)

    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'SET_GIFT_CONTENTS', giftId: g1.id, contents: 'Cozy scarf' }, ctx)
    assert.equal(state.gifts.find((g) => g.id === g1.id)?.revealedContents, 'Cozy scarf')
  })

  it('lets victim unwrap mystery box when a valid steal occurs', () => {
    const ctx = makeCtx(0)
    let state = setupThreePlayerGame(ctx)
    state = reduceGiftGame(
      state,
      { type: 'ADD_GIFT', giverId: null, wrapStyle: 'pine', clue: 'Bonus', label: 'Santa box' },
      ctx,
    )
    state = reduceGiftGame(
      state,
      { type: 'SET_SETTINGS', patch: { enableDares: false, enableRibbonCards: false, enableKeepOrTrade: true } },
      ctx,
    )
    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)

    // Turn 1: p1 keeps & opens Santa bonus box
    const bonus = state.gifts.find((g) => g.giverId === null)!
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p1' }, ctx)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: bonus.id }, ctx)
    assert.equal(state.activeTwist?.kind, 'keep-or-trade')
    state = reduceGiftGame(state, { type: 'KEEP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)

    // Turn 2: p2 taps g3 (from p3). p1 owns Santa bonus (giver null), so stealing bonus is legal!
    const g3 = state.gifts.find((g) => g.giverId === 'p3')!
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p2' }, ctx)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g3.id }, ctx)
    assert.equal(state.activeTwist?.kind, 'keep-or-trade')
    const stealable = getStealableOpenedGifts(state, 'p2', g3.id)
    assert.equal(stealable.length, 1)
    assert.equal(stealable[0]?.id, bonus.id)

    state = reduceGiftGame(state, { type: 'STEAL_OPENED_GIFT', targetGiftId: bonus.id }, ctx)
    assert.equal(state.phase, 'UNWRAP')
    assert.equal(state.gifts.find((g) => g.id === bonus.id)?.ownerId, 'p2')
    assert.equal(state.gifts.find((g) => g.id === bonus.id)?.swapCount, 1)
    assert.equal(state.unwrapContext?.unwrapperId, 'p1')
    assert.equal(state.unwrapContext?.stolenByPlayerId, 'p2')

    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'SUBMIT_GIVER_GUESS', guessedGiverId: 'p3' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)
    assert.equal(state.gifts.find((g) => g.id === g3.id)?.ownerId, 'p1')
  })

  it('triggers BONUS_PROMPT when all players claim a gift and extra boxes remain', () => {
    const ctx = makeCtx(0)
    let state = createGiftGame({
      players: [
        { id: 'p1', name: 'An', color: '#D43F3A' },
        { id: 'p2', name: 'Binh', color: '#4696A9' },
      ],
    })
    state = reduceGiftGame(
      state,
      { type: 'SET_SETTINGS', patch: { enableDares: true, enableKeepOrTrade: false, enableRibbonCards: false } },
      ctx,
    )
    state = reduceGiftGame(state, { type: 'ADD_GIFT', giverId: null, wrapStyle: 'gold', clue: '', label: 'Bonus 1' }, ctx)
    state = reduceGiftGame(state, { type: 'ADD_GIFT', giverId: null, wrapStyle: 'pine', clue: '', label: 'Bonus 2' }, ctx)
    state = reduceGiftGame(state, { type: 'ADD_GIFT', giverId: null, wrapStyle: 'crimson', clue: '', label: 'Bonus 3' }, ctx)
    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)

    // Turn 1: p1
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p1' }, ctx)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: state.gifts[0]!.id }, ctx)
    assert.equal(state.activeTwist?.kind, 'dare')
    state = reduceGiftGame(state, { type: 'RESOLVE_DARE', status: 'done' }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)
    assert.equal(state.phase, 'PICK_PLAYER')

    // Only p2 eligible now
    assert.deepEqual(
      getEligiblePlayers(state).map((p) => p.id),
      ['p2'],
    )

    // Turn 2: p2
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p2' }, ctx)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: state.gifts[1]!.id }, ctx)
    state = reduceGiftGame(state, { type: 'RESOLVE_DARE', status: 'skipped' }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)
    assert.equal(state.phase, 'BONUS_PROMPT')

    const awards = computeGiftAwards(state)
    assert.deepEqual(
      awards.dareChampions.map((p) => p.id),
      ['p1'],
    )

    state = reduceGiftGame(state, { type: 'START_BONUS_ROUND' }, ctx)
    assert.equal(state.phase, 'PICK_PLAYER')
    assert.equal(state.roundNumber, 2)
    assert.equal(getEligiblePlayers(state).length, 2)
  })
})

describe('giftEngine ribbon fate cards', () => {
  it('applies frost-shield and prevents stealing that gift', () => {
    const ctx = makeCtx(0)
    let state = setupThreePlayerGame(ctx)
    state = reduceGiftGame(
      state,
      { type: 'SET_SETTINGS', patch: { enableDares: false, enableKeepOrTrade: false, enableRibbonCards: true } },
      ctx,
    )
    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p1' }, ctx)
    const g2 = state.gifts.find((g) => g.giverId === 'p2')!
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: g2.id }, ctx)
    assert.equal(state.activeTwist?.kind, 'ribbon')
    assert.equal(state.activeTwist?.fate, 'frost-shield')

    state = reduceGiftGame(state, { type: 'RESOLVE_RIBBON', choice: { action: 'ack' } }, ctx)
    assert.equal(state.gifts.find((g) => g.id === g2.id)?.shielded, true)
  })
})
