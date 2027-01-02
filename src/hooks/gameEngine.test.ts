import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { WORD_PACKS } from '../data/packs.ts'
import {
  FLICK_MIN_PX,
  FLICK_PX_PER_SEC,
  SWIPE_PX,
  addPartyTeam,
  canStart,
  chooseSwipe,
  createGame,
  reduce,
  reorderPartyTeams,
  toSaved,
  turnItemPoints,
  turnPoints,
  turnStreakBonus,
  updatePartyTeam,
  type EngineCtx,
} from './gameEngine.ts'
import type { GameState, SavedSetup, WordPack } from '../types/game.ts'

const ctx: EngineCtx = { packs: WORD_PACKS, rand: () => 0 }

const teams: SavedSetup['teams'] = [
  { id: 'a', name: 'Coral', color: '#FF5E5B' },
  { id: 'b', name: 'Sky', color: '#00A8E8' },
]

function saved(partial: Partial<SavedSetup> = {}): SavedSetup {
  return {
    teams,
    selectedPackIds: ['everyday'],
    timerSeconds: 60,
    strictMode: false,
    seenIds: [],
    muted: true,
    ...partial,
  }
}

function begin(partial: Partial<SavedSetup> = {}): GameState {
  let state = createGame(WORD_PACKS, saved(partial))
  state = reduce(state, { type: 'START_GAME' }, ctx)
  return reduce(state, { type: 'BEGIN_PLAYING' }, ctx)
}

describe('word packs', () => {
  it('ships ten packs and 300 unique actable cards', () => {
    const multiWordPacks = new Set(['vn-idioms', 'vn-culture', 'christmas'])
    assert.equal(WORD_PACKS.length, 10)
    const ids = WORD_PACKS.flatMap((pack) => pack.words.map((word) => word.id))
    assert.equal(ids.length, 300)
    assert.equal(new Set(ids).size, ids.length)
    for (const pack of WORD_PACKS) {
      assert.equal(pack.words.length, 30, pack.name)
      for (const word of pack.words) {
        if (!multiWordPacks.has(pack.id)) {
          assert.equal(word.text.includes(' '), false, word.text)
        }
        assert.ok(word.text.trim().length > 0, word.id)
        assert.ok(word.vi.trim().length > 0, word.id)
      }
    }
  })
})

describe('chooseSwipe', () => {
  it('uses distance for a slow release and velocity when the flick reverses', () => {
    assert.equal(chooseSwipe(SWIPE_PX + 1, 0), 'got-it')
    assert.equal(chooseSwipe(-(SWIPE_PX + 1), 0), 'passed')
    assert.equal(chooseSwipe(SWIPE_PX, 0), null)
    assert.equal(chooseSwipe(40, 200), null)
    assert.equal(chooseSwipe(FLICK_MIN_PX, FLICK_PX_PER_SEC + 1), 'got-it')
    assert.equal(chooseSwipe(FLICK_MIN_PX - 1, 5000), null)
    assert.equal(chooseSwipe(180, -(FLICK_PX_PER_SEC + 1)), 'passed')
    assert.equal(chooseSwipe(-180, FLICK_PX_PER_SEC + 1), 'got-it')
  })
})

describe('game rules', () => {
  it('deals only unseen cards equally and reshuffles once a pack is exhausted', () => {
    const everyday = WORD_PACKS.find((pack) => pack.id === 'everyday')
    assert.ok(everyday)
    const keep = everyday.words.slice(0, 2)
    assert.equal(keep.length, 2)
    const keepIds = new Set(keep.map((word) => word.id))
    const seenIds = everyday.words.filter((word) => !keepIds.has(word.id)).map((word) => word.id)
    const dealt = begin({ seenIds })
    assert.equal(dealt.phase, 'PLAYING')
    assert.equal(dealt.teamDecks['a']?.length, 1)
    assert.equal(dealt.teamDecks['b']?.length, 1)
    const combined = [
      ...(dealt.teamDecks['a'] ?? []),
      ...(dealt.teamDecks['b'] ?? []),
    ].map((card) => card.id)
    assert.deepEqual(new Set(combined), keepIds)

    const exhausted = begin({ seenIds: everyday.words.map((word) => word.id) })
    assert.equal(exhausted.teamDecks['a']?.length, everyday.words.length / 2)
    assert.equal(exhausted.teamDecks['b']?.length, everyday.words.length / 2)
    assert.equal(exhausted.deck.length, everyday.words.length / 2)
    assert.deepEqual(exhausted.seenIds, [])
  })

  it('scores got-it and pass, and one undo restores the previous card', () => {
    let state = begin()
    const first = state.deck[0]
    assert.ok(first)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduce(state, { type: 'UNDO' }, ctx)
    assert.equal(state.deck[0]?.id, first.id)
    assert.equal(state.teams[0]?.score, 0)
    assert.equal(state.streak, 0)

    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    assert.equal(state.teams[0]?.score, 2)
    assert.equal(state.streak, 2)
    state = reduce(state, { type: 'RESOLVE', outcome: 'passed' }, ctx)
    assert.equal(state.streak, 0)
    state = reduce(state, { type: 'UNDO' }, ctx)
    assert.equal(state.streak, 2)
    assert.equal(state.teams[0]?.score, 2)
    assert.equal(state.turnItems.at(-1)?.outcome, 'got-it')
    assert.equal(state.undo, null)
  })

  it('ignores a foul unless strict mode is on', () => {
    const loose = reduce(begin(), { type: 'RESOLVE', outcome: 'foul' }, ctx)
    assert.equal(loose.teams[0]?.score, 0)
    assert.equal(loose.turnItems.length, 0)

    let strict = createGame(WORD_PACKS, saved())
    strict = reduce(strict, { type: 'SET_STRICT', on: true }, ctx)
    strict = reduce(strict, { type: 'START_GAME' }, ctx)
    strict = reduce(strict, { type: 'BEGIN_PLAYING' }, ctx)
    const card = strict.deck[0]
    strict = reduce(strict, { type: 'RESOLVE', outcome: 'foul' }, ctx)
    assert.equal(strict.teams[0]?.score, -1)
    assert.equal(strict.turnItems[0]?.card.id, card?.id)
    assert.notEqual(strict.deck[0]?.id, card?.id)
  })

  it('leaves the current card unplayed when time runs out', () => {
    let state = begin()
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    const pending = state.deck[0]
    assert.ok(pending)
    state = reduce(state, { type: 'TIME_UP' }, ctx)
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.turnItems.length, 1)
    assert.equal(state.deck.at(-1)?.id, pending.id)
    assert.equal(state.undo, null)
    assert.equal(reduce(state, { type: 'UNDO' }, ctx), state)
  })

  it('reshuffles under the timer and parks the word just played at the bottom', () => {
    const everyday = WORD_PACKS.find((pack) => pack.id === 'everyday')
    assert.ok(everyday)
    const keep = everyday.words.slice(0, 2)
    assert.equal(keep.length, 2)
    const keepIds = new Set(keep.map((word) => word.id))
    let state = begin({
      seenIds: everyday.words.filter((word) => !keepIds.has(word.id)).map((word) => word.id),
    })
    const firstCard = state.deck[0]
    assert.ok(firstCard)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    assert.equal(state.deck.length, everyday.words.length - 1)
    assert.equal(state.deck.at(-1)?.id, firstCard.id)
    assert.notEqual(state.deck[0]?.id, firstCard.id)
    assert.deepEqual(state.seenIds, [])
    assert.equal(state.phase, 'PLAYING')
  })

  it('rewrites the turn score from the recap, then hands the phone to the next team', () => {
    let state = begin()
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduce(state, { type: 'TIME_UP' }, ctx)
    state = reduce(state, { type: 'TOGGLE_RECAP', index: 0 }, ctx)
    assert.equal(state.turnItems[0]?.outcome, 'passed')
    assert.equal(state.teams[0]?.score, 0)
    state = reduce(state, { type: 'TOGGLE_RECAP', index: 0 }, ctx)
    assert.equal(state.turnItems[0]?.outcome, 'got-it')
    assert.equal(state.teams[0]?.score, 1)
    const score = state.teams[0]?.score
    state = reduce(state, { type: 'NEXT_TEAM' }, ctx)
    assert.equal(state.phase, 'CURTAIN')
    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.turnNumber, 2)
    assert.equal(state.teams[0]?.score, score)
    assert.equal(state.turnItems.length, 0)
    state = reduce(state, { type: 'END_GAME' }, ctx)
    assert.equal(state.phase, 'SETUP')
    assert.equal(state.teams[0]?.score, 0)
    assert.equal(state.teams[1]?.score, 0)
  })

  it('accepts any timer from 1 to 9999 seconds', () => {
    let state = createGame(WORD_PACKS, saved())
    state = reduce(state, { type: 'SET_TIMER', seconds: 12 }, ctx)
    assert.equal(state.timerSeconds, 12)
    state = reduce(state, { type: 'SET_TIMER', seconds: 0 }, ctx)
    assert.equal(state.timerSeconds, 12)
    assert.equal(createGame(WORD_PACKS, saved({ timerSeconds: 15 })).timerSeconds, 15)
    assert.equal(createGame(WORD_PACKS, saved({ timerSeconds: 45 })).timerSeconds, 45)
  })

  it('refuses to start with a blank name and does not persist scores', () => {
    const named = createGame(WORD_PACKS, saved())
    assert.equal(canStart(named), true)
    const blank = reduce(named, { type: 'SET_TEAM_NAME', teamId: 'a', name: '   ' }, ctx)
    assert.equal(canStart(blank), false)
    assert.equal(reduce(blank, { type: 'START_GAME' }, ctx).phase, 'SETUP')
    const scored = {
      ...named,
      teams: named.teams.map((team, index) => (index === 0 ? { ...team, score: 9 } : team)),
    }
    assert.equal(JSON.stringify(toSaved(scored)).includes('"score"'), false)
  })

  it('renames a shared roster without dropping the score', () => {
    let state = begin()
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduce(
      state,
      {
        type: 'SYNC_TEAMS',
        teams: [
          { id: 'a', name: 'Red', color: '#FF5E5B' },
          { id: 'b', name: 'Sky', color: '#00A8E8' },
        ],
      },
      ctx,
    )
    assert.equal(state.teams[0]?.name, 'Red')
    assert.equal(state.teams[0]?.score, 1)
    assert.equal(state.phase, 'PLAYING')
  })

  it('awards escalating streak bonus points, resets on pass/foul, undoes cleanly, and recalculates on recap toggle', () => {
    let state = begin({ strictMode: true })
    const expectedTotals = [1, 2, 4, 6, 9, 12, 16, 20, 24, 29]
    const expectedPerHit = [1, 1, 2, 2, 3, 3, 4, 4, 4, 5]

    for (let i = 0; i < expectedTotals.length; i += 1) {
      state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
      assert.equal(state.streak, i + 1)
      assert.equal(state.teams[0]?.score, expectedTotals[i])
    }
    assert.deepEqual(turnItemPoints(state.turnItems), expectedPerHit)
    assert.equal(turnPoints(state.turnItems), 29)
    assert.equal(turnStreakBonus(state.turnItems), 19)

    // Undo reverts the 10th hit (+5) and restores streak 9 (total 24)
    state = reduce(state, { type: 'UNDO' }, ctx)
    assert.equal(state.streak, 9)
    assert.equal(state.teams[0]?.score, 24)

    // Pass resets streak to 0 and adds 0; next got-it starts back at +1
    state = reduce(state, { type: 'RESOLVE', outcome: 'passed' }, ctx)
    assert.equal(state.streak, 0)
    assert.equal(state.teams[0]?.score, 24)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    assert.equal(state.streak, 1)
    assert.equal(state.teams[0]?.score, 25)

    // Foul resets streak to 0 and deducts 1
    state = reduce(state, { type: 'RESOLVE', outcome: 'foul' }, ctx)
    assert.equal(state.streak, 0)
    assert.equal(state.teams[0]?.score, 24)

    // Breaking & reforming a streak on recap recalculates the entire turn
    let recap = begin()
    for (let i = 0; i < 5; i += 1) {
      recap = reduce(recap, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    }
    assert.equal(recap.teams[0]?.score, 9) // 1+1+2+2+3
    recap = reduce(recap, { type: 'TIME_UP' }, ctx)
    // Flip middle card (index 2) from got-it -> passed: [G, G, P, G, G] => 1+1+0+1+1 = 4
    recap = reduce(recap, { type: 'TOGGLE_RECAP', index: 2 }, ctx)
    assert.equal(recap.teams[0]?.score, 4)
    // Flip index 2 back to got-it: [G, G, G, G, G] => 9
    recap = reduce(recap, { type: 'TOGGLE_RECAP', index: 2 }, ctx)
    assert.equal(recap.teams[0]?.score, 9)
  })

  it('updates custom colors and avatars, adds teams past custom picks, and syncs without losing scores', () => {
    let roster = updatePartyTeam(teams, 'a', {
      color: '#312e81',
      avatar: 'preset:dragon',
    })
    assert.equal(roster[0]?.color, '#312E81')
    assert.equal(roster[0]?.avatar, 'preset:dragon')

    // Adding teams succeeds up to 4 even after custom hex picks
    roster = addPartyTeam(roster)
    roster = addPartyTeam(roster)
    assert.equal(roster.length, 4)
    assert.equal(addPartyTeam(roster).length, 4)

    // Clearing avatar removes the property completely (no undefined)
    roster = updatePartyTeam(roster, 'a', { avatar: null })
    assert.equal('avatar' in (roster[0] ?? {}), false)

    // SYNC_TEAMS propagates custom color + avatar while preserving active score
    let state = begin()
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    const r2Url = 'https://blg-team-avatars.thehai-nguyen-dev.workers.dev/avatars/team-a.webp'
    state = reduce(
      state,
      {
        type: 'SYNC_TEAMS',
        teams: [
          { id: 'a', name: 'Dragons', color: '#4C1D95', avatar: r2Url },
          { id: 'b', name: 'Sky', color: '#00a8e8', avatar: 'preset:rocket' },
        ],
      },
      ctx,
    )
    assert.equal(state.teams[0]?.name, 'Dragons')
    assert.equal(state.teams[0]?.color, '#4C1D95')
    assert.equal(state.teams[0]?.avatar, r2Url)
    assert.equal(state.teams[0]?.score, 1)
    assert.equal(state.teams[1]?.color, '#00A8E8')
    assert.equal(state.teams[1]?.avatar, 'preset:rocket')
  })

  it('reorders party teams cleanly and syncs turn order without losing scores', () => {
    const three = [
      { id: 'a', name: 'Crimson', color: '#FF5E5B' },
      { id: 'b', name: 'Glacier', color: '#00A8E8' },
      { id: 'c', name: 'Gold', color: '#F5BD4B' },
    ]
    assert.deepEqual(
      reorderPartyTeams(three, 2, 0).map((t) => t.id),
      ['c', 'a', 'b'],
    )
    assert.deepEqual(
      reorderPartyTeams(three, 0, 1).map((t) => t.id),
      ['b', 'a', 'c'],
    )
    // Out-of-bounds and no-op moves return the exact same array reference
    assert.equal(reorderPartyTeams(three, 1, 1), three)
    assert.equal(reorderPartyTeams(three, -1, 0), three)
    assert.equal(reorderPartyTeams(three, 0, 3), three)

    // Reordering mid-game keeps scores and tracks activeTeamIndex by team id
    let state = createGame(WORD_PACKS, saved({ teams: three }))
    state = reduce(state, { type: 'START_GAME' }, ctx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, ctx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    const reordered = reorderPartyTeams(three, 0, 2)
    state = reduce(state, { type: 'SYNC_TEAMS', teams: reordered }, ctx)
    assert.deepEqual(
      state.teams.map((t) => t.id),
      ['b', 'c', 'a'],
    )
    assert.equal(state.activeTeamIndex, 2)
    assert.equal(state.teams[2]?.score, 1)
  })

  it('skips the active team turn during PLAYING, parks the unplayed card, and advances to the next team curtain', () => {
    let state = begin()
    const unplayedBeforeScore = state.deck[0]
    assert.ok(unplayedBeforeScore)

    // Score 1 word, then skip the rest of the turn
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    const unplayed = state.deck[0]
    assert.ok(unplayed)

    state = reduce(state, { type: 'SKIP_TURN' }, ctx)
    assert.equal(state.phase, 'CURTAIN')
    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.turnNumber, 2)
    assert.equal(state.turnEndsAt, null)
    assert.equal(state.undo, null)
    assert.equal(state.streak, 0)
    assert.deepEqual(state.turnItems, [])
    assert.equal(state.teams[0]?.score, 1)
    assert.equal(state.completedTurns.length, 1)
    assert.equal(state.completedTurns[0]?.points, 1)
    assert.notEqual(state.teamDecks['a']?.[0]?.id, unplayed.id)
    assert.equal(state.teamDecks['a']?.at(-1)?.id, unplayed.id)

    // No-op when not PLAYING
    const unchanged = reduce(state, { type: 'SKIP_TURN' }, ctx)
    assert.equal(unchanged, state)
  })
})

describe('equal per-team word allocation', () => {
  it('deals equal counts and balanced pack/difficulty mix across 3 teams, leaving remainders unseen', () => {
    const customPacks: WordPack[] = [
      {
        id: 'p1',
        name: 'P1',
        emoji: '🎭',
        description: '',
        words: [
          { id: 'p1-e1', text: 'E1', vi: 'E1', packId: 'p1', difficulty: 'easy' },
          { id: 'p1-e2', text: 'E2', vi: 'E2', packId: 'p1', difficulty: 'easy' },
          { id: 'p1-e3', text: 'E3', vi: 'E3', packId: 'p1', difficulty: 'easy' },
          { id: 'p1-h1', text: 'H1', vi: 'H1', packId: 'p1', difficulty: 'hard' },
          { id: 'p1-h2', text: 'H2', vi: 'H2', packId: 'p1', difficulty: 'hard' },
          { id: 'p1-h3', text: 'H3', vi: 'H3', packId: 'p1', difficulty: 'hard' },
          { id: 'p1-m1', text: 'M1', vi: 'M1', packId: 'p1', difficulty: 'medium' },
        ],
      },
    ]
    const threeTeams = [
      { id: 't1', name: 'One', color: '#FF5E5B' },
      { id: 't2', name: 'Two', color: '#00A8E8' },
      { id: 't3', name: 'Three', color: '#F5BD4B' },
    ]
    let state = createGame(customPacks, saved({ teams: threeTeams, selectedPackIds: ['p1'] }))
    state = reduce(state, { type: 'START_GAME' }, { packs: customPacks, rand: () => 0 })
    assert.equal(state.teamDecks['t1']?.length, 2)
    assert.equal(state.teamDecks['t2']?.length, 2)
    assert.equal(state.teamDecks['t3']?.length, 2)
    const allDealt = [
      ...(state.teamDecks['t1'] ?? []),
      ...(state.teamDecks['t2'] ?? []),
      ...(state.teamDecks['t3'] ?? []),
    ].map((c) => c.id)
    assert.equal(new Set(allDealt).size, 6)
    assert.equal(state.deck.length, 2)
    assert.deepEqual(state.seenIds, [])
  })

  it('resets seenIds when unseen cards are fewer than team count, and supports tiny packs', () => {
    const everyday = WORD_PACKS.find((pack) => pack.id === 'everyday')!
    const oneUnseen = everyday.words.slice(1).map((w) => w.id)
    const resetGame = begin({ seenIds: oneUnseen })
    assert.equal(resetGame.teamDecks['a']?.length, 15)
    assert.equal(resetGame.teamDecks['b']?.length, 15)
    assert.deepEqual(resetGame.seenIds, [])

    const tinyPack: WordPack[] = [
      {
        id: 'tiny',
        name: 'Tiny',
        emoji: '🧩',
        description: '',
        words: [{ id: 'only-1', text: 'Solo', vi: 'Một', packId: 'tiny', difficulty: 'easy' }],
      },
    ]
    let tiny = createGame(tinyPack, saved({ selectedPackIds: ['tiny'] }))
    tiny = reduce(tiny, { type: 'START_GAME' }, { packs: tinyPack, rand: () => 0 })
    assert.equal(tiny.teamDecks['a']?.length, 1)
    assert.equal(tiny.teamDecks['b']?.length, 1)
  })

  it('reshuffles only the active team deck on RESOLVE without stealing other teams cards', () => {
    const miniPack: WordPack[] = [
      {
        id: 'mini',
        name: 'Mini',
        emoji: '🃏',
        description: '',
        words: [
          { id: 'w1', text: 'W1', vi: 'W1', packId: 'mini', difficulty: 'easy' },
          { id: 'w2', text: 'W2', vi: 'W2', packId: 'mini', difficulty: 'easy' },
          { id: 'w3', text: 'W3', vi: 'W3', packId: 'mini', difficulty: 'easy' },
          { id: 'w4', text: 'W4', vi: 'W4', packId: 'mini', difficulty: 'easy' },
        ],
      },
    ]
    const miniCtx: EngineCtx = { packs: miniPack, rand: () => 0 }
    let state = createGame(miniPack, saved({ selectedPackIds: ['mini'] }))
    state = reduce(state, { type: 'START_GAME' }, miniCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, miniCtx)
    const teamBInitial = state.teamDecks['b']!.map((c) => c.id)

    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, miniCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, miniCtx)
    assert.deepEqual(state.teamDecks['b']!.map((c) => c.id), teamBInitial)
    assert.equal(state.deck.length, 2)
    for (const id of teamBInitial) {
      assert.equal(state.deck.some((c) => c.id === id), false)
    }

    state = reduce(state, { type: 'TIME_UP' }, miniCtx)
    state = reduce(state, { type: 'NEXT_TEAM' }, miniCtx)
    assert.deepEqual(state.deck.map((c) => c.id), teamBInitial)
  })

  it('deals a valid deck on BEGIN_PLAYING when a new team is added mid-game via SYNC_TEAMS', () => {
    let state = begin()
    state = reduce(state, { type: 'TIME_UP' }, ctx)
    const teamADeck = state.teamDecks['a']?.map((c) => c.id) ?? []
    state = reduce(state, { type: 'NEXT_TEAM' }, ctx)
    state = reduce(
      state,
      {
        type: 'SYNC_TEAMS',
        teams: [
          { id: 'a', name: 'Coral', color: '#FF5E5B' },
          { id: 'b', name: 'Sky', color: '#00A8E8' },
          { id: 'c', name: 'Gold', color: '#F5BD4B' },
        ],
      },
      ctx,
    )
    assert.equal(state.phase, 'CURTAIN')
    state = reduce(state, { type: 'BEGIN_PLAYING' }, ctx)
    state = reduce(state, { type: 'TIME_UP' }, ctx)
    state = reduce(state, { type: 'NEXT_TEAM' }, ctx)
    assert.equal(state.teams[state.activeTeamIndex]?.id, 'c')
    state = reduce(state, { type: 'BEGIN_PLAYING' }, ctx)
    assert.equal(state.phase, 'PLAYING')
    assert.ok(state.deck.length > 0)
    assert.deepEqual(
      state.teamDecks['a']?.map((c) => c.id),
      teamADeck,
    )
  })

  it('syncs teamDecks and active deck when HYDRATE_SETUP removes the active team mid-game', () => {
    const threeTeams = [
      { id: 'a', name: 'Coral', color: '#FF5E5B' },
      { id: 'b', name: 'Sky', color: '#00A8E8' },
      { id: 'c', name: 'Gold', color: '#F5BD4B' },
    ]
    let state = createGame(WORD_PACKS, saved({ teams: threeTeams }))
    state = reduce(state, { type: 'START_GAME' }, ctx)
    const teamBDeck = state.teamDecks['b']?.map((c) => c.id) ?? []

    state = reduce(
      state,
      {
        type: 'HYDRATE_SETUP',
        saved: {
          teams: [
            { id: 'b', name: 'Sky', color: '#00A8E8' },
            { id: 'c', name: 'Gold', color: '#F5BD4B' },
          ],
        },
      },
      ctx,
    )
    assert.equal(state.teams[state.activeTeamIndex]?.id, 'b')
    assert.equal('a' in state.teamDecks, false)
    assert.deepEqual(
      state.deck.map((c) => c.id),
      teamBDeck,
    )
  })
})

describe('All in or Die final-round betting', () => {
  it('offers the bet on the final round for every team, settles ×2/÷2, flips cleanly on recap toggle, and extends overtime', () => {
    const betCtx: EngineCtx = { packs: WORD_PACKS, rand: () => 0.1 } // picks 'points' goal
    let state = createGame(WORD_PACKS, saved({ estimatedRounds: 1 }))
    assert.equal(state.estimatedRounds, 1)

    state = reduce(state, { type: 'SET_ESTIMATED_ROUNDS', rounds: 2 }, betCtx)
    assert.equal(state.estimatedRounds, 2)
    assert.equal(state.targetRounds, 2)

    state = reduce(state, { type: 'START_GAME' }, betCtx)
    assert.equal(state.roundNumber, 1)
    assert.equal(state.turnBet, null)

    // Round 1: Team A scores 2, Team B scores 1
    state = reduce(state, { type: 'BEGIN_PLAYING' }, betCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    state = reduce(state, { type: 'TIME_UP' }, betCtx)
    state = reduce(state, { type: 'NEXT_TEAM' }, betCtx)
    assert.equal(state.roundNumber, 1)
    assert.equal(state.turnBet, null)

    state = reduce(state, { type: 'BEGIN_PLAYING' }, betCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    state = reduce(state, { type: 'TIME_UP' }, betCtx)
    state = reduce(state, { type: 'NEXT_TEAM' }, betCtx)

    // Round 2 (Final): Team A gets pending bet offer
    assert.equal(state.roundNumber, 2)
    assert.equal(state.activeTeamIndex, 0)
    assert.ok(state.turnBet)
    assert.equal(state.turnBet.status, 'pending')

    const teamATarget = state.turnBet.offer.target
    state = reduce(state, { type: 'DECIDE_BET', accept: true }, betCtx)
    assert.equal(state.turnBet.status, 'accepted')

    state = reduce(state, { type: 'BEGIN_PLAYING' }, betCtx)
    // Score just enough to miss the target: 1 hit (raw 1 -> floor(1/2) = 0)
    const startA = state.scoreAtTurnStart
    assert.equal(startA, 2)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    state = reduce(state, { type: 'TIME_UP' }, betCtx)
    assert.equal(state.teams[0]?.score, startA + Math.floor(1 / 2))

    // Toggle word back to passed -> raw 0 -> score stays startA
    state = reduce(state, { type: 'TOGGLE_RECAP', index: 0 }, betCtx)
    assert.equal(state.teams[0]?.score, startA)
    // Toggle back to got-it -> still halved with zero drift
    state = reduce(state, { type: 'TOGGLE_RECAP', index: 0 }, betCtx)
    assert.equal(state.teams[0]?.score, startA + Math.floor(1 / 2))

    state = reduce(state, { type: 'NEXT_TEAM' }, betCtx)
    assert.equal(state.completedTurns[2]?.bet?.accepted, true)
    assert.equal(state.completedTurns[2]?.bet?.won, false)
    assert.equal(state.completedTurns[2]?.rawPoints, 1)
    assert.equal(state.completedTurns[2]?.points, 0)
    assert.ok(teamATarget >= 4)

    // Team B also gets an offer on Round 2 (equal for every team!)
    assert.equal(state.roundNumber, 2)
    assert.equal(state.activeTeamIndex, 1)
    assert.ok(state.turnBet)
    assert.equal(state.turnBet.status, 'pending')
    state = reduce(state, { type: 'DECIDE_BET', accept: true }, betCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, betCtx)
    const startB = state.scoreAtTurnStart
    const hitsNeeded = state.turnBet.offer.target
    for (let i = 0; i < hitsNeeded; i += 1) {
      state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    }
    const rawB = turnPoints(state.turnItems)
    state = reduce(state, { type: 'TIME_UP' }, betCtx)
    assert.equal(state.teams[1]?.score, startB + rawB * 2)

    // Flip last word from got-it -> passed to verify score stays consistent with zero drift
    state = reduce(state, { type: 'TOGGLE_RECAP', index: hitsNeeded - 1 }, betCtx)
    const toggledRawB = turnPoints(state.turnItems)
    const expectedAfterToggle =
      toggledRawB >= state.turnBet.offer.target ? toggledRawB * 2 : Math.floor(toggledRawB / 2)
    assert.equal(state.teams[1]?.score, startB + expectedAfterToggle)

    // Extend by +1 round -> immediately enters Round 3/3 with a fresh All in or Die offer!
    state = reduce(state, { type: 'EXTEND_ROUNDS', extraRounds: 1 }, betCtx)
    assert.equal(state.phase, 'CURTAIN')
    assert.equal(state.roundNumber, 3)
    assert.equal(state.targetRounds, 3)
    assert.ok(state.turnBet)
    assert.equal(state.turnBet.status, 'pending')

    // Skip to Round 3 end and extend by +2 -> Round 4 is normal (no bet)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, betCtx)
    state = reduce(state, { type: 'TIME_UP' }, betCtx)
    state = reduce(state, { type: 'EXTEND_ROUNDS', extraRounds: 2 }, betCtx)
    assert.equal(state.roundNumber, 3)
    assert.equal(state.targetRounds, 5)
    assert.equal(state.turnBet, null)
  })
})

describe('Charades side requests', () => {
  it('pauses the turn timer, blocks gameplay actions, awards additive bonus on completion, and preserves bonus on recap toggle', () => {
    let clock = 50_000
    const srCtx: EngineCtx = { packs: WORD_PACKS, rand: () => 0, now: () => clock }
    let state = createGame(WORD_PACKS, saved({ timerSeconds: 60, estimatedRounds: 1 }))
    assert.equal(state.sideRequestsEnabled, true)

    state = reduce(state, { type: 'START_GAME' }, srCtx)
    state = reduce(state, { type: 'DECIDE_BET', accept: true }, srCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, srCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, srCtx) // raw 1
    assert.equal(state.teams[0]?.score, 1)

    // Trigger at midpoint (30s left)
    state = reduce(state, { type: 'TRIGGER_SIDE_REQUEST', remainingMs: 29_500 }, srCtx)
    assert.equal(state.turnEndsAt, null)
    assert.ok(state.turnSideRequest)
    assert.equal(state.turnSideRequest.status, 'offered')
    const reward = state.turnSideRequest.offer.rewardPoints
    assert.ok(reward >= 1)

    // Gameplay actions are blocked while offered
    const deckBefore = state.deck.length
    assert.equal(reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, srCtx).deck.length, deckBefore)
    assert.equal(reduce(state, { type: 'TIME_UP' }, srCtx).phase, 'PLAYING')

    // Second trigger is ignored (once per turn)
    assert.equal(reduce(state, { type: 'TRIGGER_SIDE_REQUEST', remainingMs: 20_000 }, srCtx), state)

    // Accept, start timer, reset timer, complete
    state = reduce(state, { type: 'ACCEPT_SIDE_REQUEST' }, srCtx)
    assert.equal(state.turnSideRequest?.status, 'active')
    state = reduce(state, { type: 'START_SIDE_REQUEST_TIMER' }, srCtx)
    assert.equal(state.turnSideRequest?.challengeEndsAt, clock + state.turnSideRequest!.offer.seconds * 1000)
    state = reduce(state, { type: 'RESET_SIDE_REQUEST_TIMER' }, srCtx)
    assert.equal(state.turnSideRequest?.challengeEndsAt, null)

    clock += 10_000
    state = reduce(state, { type: 'COMPLETE_SIDE_REQUEST', succeeded: true }, srCtx)
    assert.equal(state.turnSideRequest?.status, 'completed')
    assert.equal(state.turnEndsAt, clock + 29_500)
    assert.equal(state.teams[0]?.score, 1 + reward)

    // Time up with accepted bet failing (raw 1 -> floor(1/2) = 0), side bonus remains additive!
    state = reduce(state, { type: 'TIME_UP' }, srCtx)
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.teams[0]?.score, 0 + reward)

    // Toggle word 0 to passed -> raw 0 -> still keeps side bonus
    state = reduce(state, { type: 'TOGGLE_RECAP', index: 0 }, srCtx)
    assert.equal(state.teams[0]?.score, reward)

    // Next team clears turnSideRequest but keeps usedSideRequestIds
    state = reduce(state, { type: 'NEXT_TEAM' }, srCtx)
    assert.equal(state.turnSideRequest, null)
    assert.equal(state.usedSideRequestIds.length, 1)
    assert.equal(state.completedTurns[0]?.sideRequest?.status, 'completed')
    assert.equal(state.completedTurns[0]?.sideRequest?.awardedPoints, reward)
  })

  it('resumes paused timer with no penalty when refused and respects toggle off', () => {
    let clock = 20_000
    const srCtx: EngineCtx = { packs: WORD_PACKS, rand: () => 0, now: () => clock }
    let state = createGame(WORD_PACKS, saved({ timerSeconds: 60 }))
    state = reduce(state, { type: 'SET_SIDE_REQUESTS', on: false }, srCtx)
    state = reduce(state, { type: 'START_GAME' }, srCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, srCtx)
    assert.equal(reduce(state, { type: 'TRIGGER_SIDE_REQUEST', remainingMs: 30_000 }, srCtx), state)

    let onState = createGame(WORD_PACKS, saved({ timerSeconds: 60 }))
    onState = reduce(onState, { type: 'START_GAME' }, srCtx)
    onState = reduce(onState, { type: 'BEGIN_PLAYING' }, srCtx)
    onState = reduce(onState, { type: 'TRIGGER_SIDE_REQUEST', remainingMs: 28_000 }, srCtx)
    clock += 5_000
    onState = reduce(onState, { type: 'REFUSE_SIDE_REQUEST' }, srCtx)
    assert.equal(onState.turnSideRequest?.status, 'refused')
    assert.equal(onState.turnEndsAt, clock + 28_000)
    assert.equal(onState.teams[0]?.score, 0)
  })
})
