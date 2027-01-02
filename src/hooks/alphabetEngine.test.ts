import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import type { AlphabetSaved, AlphabetState } from '../types/alphabet.ts'
import type { PartyTeam } from '../types/game.ts'
import {
  alphabetBestStreak,
  alphabetSlotPoints,
  alphabetStreakBonus,
  alphabetTurnPoints,
  canStartAlphabet,
  createAlphabet,
  ladderLetters,
  reduceAlphabet,
  type AlphabetCtx,
} from './alphabetEngine.ts'

const teams: PartyTeam[] = [
  { id: 'a', name: 'Coral', color: '#FF5E5B' },
  { id: 'b', name: 'Sky', color: '#00A8E8' },
]

const ctx: AlphabetCtx = { words: ALPHABET_WORDS, rand: () => 0 }

function fresh(partial: Partial<AlphabetSaved> = {}): AlphabetState {
  return createAlphabet(
    ALPHABET_WORDS,
    {
      ladderLength: 7,
      startMode: 'A',
      timerSeconds: 45,
      strictMode: false,
      seenIds: [],
      ...partial,
    },
    teams,
  )
}

function playing(partial: Partial<AlphabetSaved> = {}, rand: () => number = () => 0): AlphabetState {
  const started = reduceAlphabet(fresh(partial), { type: 'START_GAME' }, { ...ctx, rand })
  return reduceAlphabet(started, { type: 'BEGIN_PLAYING' }, { ...ctx, rand })
}

describe('alphabet word bank', () => {
  it('has 300 unique actable words with at least 11 for every letter', () => {
    assert.equal(ALPHABET_WORDS.length, 300)
    const ids = ALPHABET_WORDS.map((word) => word.id)
    assert.equal(new Set(ids).size, ids.length)
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      const rows = ALPHABET_WORDS.filter((word) => word.letter === letter)
      assert.ok(rows.length >= 11, letter)
      for (const word of rows) {
        assert.equal(word.word.includes(' '), false, word.word)
        assert.equal(word.word[0]?.toUpperCase(), letter)
        assert.ok(word.vi.trim().length > 0, word.word)
        assert.ok(word.category.trim().length > 0)
      }
    }
  })
})

describe('alphabet ladder', () => {
  it('deals a consecutive streak and reveals only the current word', () => {
    const curtain = reduceAlphabet(fresh(), { type: 'START_GAME' }, ctx)
    assert.equal(curtain.phase, 'CURTAIN')
    assert.deepEqual(
      curtain.slots.map((slot) => slot.letter),
      ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    )
    assert.equal(curtain.seenIds.length, 0)
    const state = reduceAlphabet(curtain, { type: 'BEGIN_PLAYING' }, ctx)
    assert.equal(state.phase, 'PLAYING')
    assert.deepEqual(state.seenIds, [state.slots[0]?.word.id])
    assert.equal(state.slots[0]?.word.word, 'Astronaut')
  })

  it('wraps a random streak past Z', () => {
    const state = reduceAlphabet(fresh({ ladderLength: 7, startMode: 'random' }), { type: 'START_GAME' }, {
      ...ctx,
      rand: () => 0.99,
    })
    assert.deepEqual(
      state.slots.map((slot) => slot.letter),
      ladderLetters(25, 7),
    )
  })

  it('starts a marathon at A and sets the long clock', () => {
    let state = fresh({ startMode: 'random', ladderLength: 10, timerSeconds: 60 })
    state = reduceAlphabet(state, { type: 'SET_LADDER', length: 26 }, ctx)
    assert.equal(state.startMode, 'A')
    assert.equal(state.timerSeconds, 120)
    state = reduceAlphabet(state, { type: 'SET_START', mode: 'random' }, ctx)
    assert.equal(state.startMode, 'A')
    state = reduceAlphabet(state, { type: 'START_GAME' }, ctx)
    assert.equal(state.slots.length, 26)
    assert.equal(state.slots[0]?.letter, 'A')
    assert.equal(state.slots[25]?.letter, 'Z')
  })

  it('reuses a letter only after its words are seen', () => {
    const aWords = ALPHABET_WORDS.filter((word) => word.letter === 'A')
    const state = playing({ seenIds: aWords.map((word) => word.id) })
    assert.equal(state.slots[0]?.letter, 'A')
    assert.ok(aWords.some((word) => word.id === state.slots[0]?.word.id))
  })

  it('shares the same starting letter across all teams in a round and rolls a new one on the next round', () => {
    let call = 0
    const seqRand = () => {
      const val = call === 0 ? 0.1 : call === 15 ? 0.5 : 0
      call += 1
      return val
    }
    const seqCtx: AlphabetCtx = { words: ALPHABET_WORDS, rand: seqRand }
    let state = reduceAlphabet(
      fresh({ ladderLength: 7, startMode: 'random' }),
      { type: 'START_GAME' },
      seqCtx,
    )
    const round1Start = state.roundStartIndex
    const team1Letters = state.slots.map((s) => s.letter)
    const team1FirstWord = state.slots[0]?.word.id

    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, seqCtx)
    state = reduceAlphabet(state, { type: 'TIME_UP' }, seqCtx)
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, seqCtx)

    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.roundStartIndex, round1Start)
    assert.deepEqual(
      state.slots.map((s) => s.letter),
      team1Letters,
    )
    assert.notEqual(state.slots[0]?.word.id, team1FirstWord)

    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, seqCtx)
    state = reduceAlphabet(state, { type: 'TIME_UP' }, seqCtx)
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, seqCtx)

    assert.equal(state.activeTeamIndex, 0)
    assert.notEqual(state.roundStartIndex, round1Start)
  })
})

describe('alphabet scoring', () => {
  it('scores a guess, undoes it, and loops passed letters', () => {
    let state = playing()
    const first = state.slots[0]?.word.id
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    assert.equal(state.teams[0]?.score, 1)
    assert.equal(state.slots[0]?.status, 'got-it')
    assert.equal(state.slots[1]?.status, 'current')
    assert.equal(state.seenIds.length, 2)
    state = reduceAlphabet(state, { type: 'UNDO' }, ctx)
    assert.equal(state.slots[0]?.word.id, first)
    assert.equal(state.slots[0]?.status, 'current')
    assert.equal(state.teams[0]?.score, 0)
    assert.equal(state.seenIds.length, 1)
    assert.equal(state.undo, null)

    state = playing()
    for (let index = 0; index < 7; index += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'passed' }, ctx)
    }
    assert.equal(state.phase, 'PLAYING')
    assert.equal(state.slots[0]?.status, 'current')
    assert.equal(state.slots[1]?.status, 'passed')
    assert.equal(state.loopSerial, 1)
    assert.equal(state.teams[0]?.score, 0)
  })

  it('ignores a foul unless strict mode is on, and never replays a burned letter', () => {
    const loose = reduceAlphabet(playing(), { type: 'RESOLVE', outcome: 'foul' }, ctx)
    assert.equal(loose.slots[0]?.status, 'current')
    assert.equal(loose.teams[0]?.score, 0)

    let state = playing({ strictMode: true })
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'foul' }, ctx)
    assert.equal(state.slots[0]?.status, 'foul')
    assert.equal(state.slots[1]?.status, 'current')
    assert.equal(state.teams[0]?.score, 0)
    for (let index = 0; index < 6; index += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'passed' }, ctx)
    }
    assert.equal(state.slots[0]?.status, 'foul')
    assert.equal(state.slots[1]?.status, 'current')
    assert.equal(state.phase, 'PLAYING')
  })

  it('awards the sweep bonus and streak bonus when the ladder is cleared', () => {
    let state = playing()
    for (let index = 0; index < 7; index += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    }
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.streak, 7)
    assert.equal(state.turnOutcomes.length, 7)
    assert.equal(state.sweepBonus, 3)
    assert.equal(alphabetStreakBonus(state.turnOutcomes), 9)
    assert.equal(alphabetTurnPoints(state), 19)
    assert.equal(state.teams[0]?.score, 19)
    assert.equal(state.undo, null)
    state = reduceAlphabet(state, { type: 'TOGGLE_RECAP', index: 0 }, ctx)
    assert.equal(state.slots[0]?.status, 'passed')
    assert.equal(state.sweepBonus, 0)
    assert.equal(alphabetStreakBonus(state.turnOutcomes), 6)
    assert.equal(state.teams[0]?.score, 12)
  })

  it('can finish a sweep from the recap, then hands the phone to the next team', () => {
    let state = playing()
    for (let index = 0; index < 6; index += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    }
    state = reduceAlphabet(state, { type: 'TIME_UP' }, ctx)
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.slots[6]?.status, 'current')
    assert.equal(state.sweepBonus, 0)
    assert.equal(state.teams[0]?.score, 12)
    state = reduceAlphabet(state, { type: 'TOGGLE_RECAP', index: 6 }, ctx)
    assert.equal(state.sweepBonus, 3)
    assert.equal(state.teams[0]?.score, 19)
    const score = state.teams[0]?.score
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, ctx)
    assert.equal(state.phase, 'CURTAIN')
    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.turnNumber, 2)
    assert.equal(state.streak, 0)
    assert.deepEqual(state.turnOutcomes, [])
    assert.equal(state.teams[0]?.score, score)
    assert.equal(state.scoreAtTurnStart, 0)
    assert.equal(state.slots[0]?.letter, 'A')
    assert.notEqual(state.slots[0]?.word.word, 'Astronaut')
    state = reduceAlphabet(state, { type: 'END_GAME' }, ctx)
    assert.equal(state.phase, 'SETUP')
    assert.equal(state.streak, 0)
    assert.deepEqual(state.turnOutcomes, [])
    assert.equal(state.teams[0]?.score, 0)
    assert.equal(state.teams[1]?.score, 0)
  })

  it('tracks streak through undo and loop-backs without inflating score on recap toggle', () => {
    let state = playing()
    // 3 consecutive hits -> streak 3, score 1+1+2 = 4
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    assert.equal(state.streak, 3)
    assert.equal(state.teams[0]?.score, 4)

    // Undo reverts streak 3 -> 2 and score 4 -> 2
    state = reduceAlphabet(state, { type: 'UNDO' }, ctx)
    assert.equal(state.streak, 2)
    assert.equal(state.teams[0]?.score, 2)
    assert.equal(state.turnOutcomes.length, 2)

    // Pass slot 2, solve 3..6 (4-streak: 1+1+2+2 = 6), loop back to slot 2 and solve it (5-streak: +3)
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'passed' }, ctx)
    assert.equal(state.streak, 0)
    for (let i = 0; i < 4; i += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    }
    assert.equal(state.loopSerial, 1)
    assert.equal(state.streak, 4)
    assert.equal(state.teams[0]?.score, 8) // (1+1) + 0 + (1+1+2+2)
    // Solve looped slot 2 (5th in current streak -> +3)
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.streak, 5)
    assert.equal(state.sweepBonus, 3)
    assert.equal(alphabetBestStreak(state.turnOutcomes), 5)
    assert.equal(state.teams[0]?.score, 14) // 2 + 0 + 9 + 3
    assert.deepEqual(alphabetSlotPoints(state.slots, state.turnOutcomes), [1, 1, 3, 1, 1, 2, 2])

    // Toggling looped slot 2 from got-it -> passed must decrease score, never increase it
    const beforeToggle = state.teams[0]?.score ?? 0
    state = reduceAlphabet(state, { type: 'TOGGLE_RECAP', index: 2 }, ctx)
    assert.equal(state.slots[2]?.status, 'passed')
    assert.equal(state.sweepBonus, 0)
    assert.equal(state.teams[0]?.score, 8)
    assert.ok((state.teams[0]?.score ?? 0) < beforeToggle)
  })

  it('keeps this game score when the shared roster is renamed or recustomized', () => {
    let state = playing()
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduceAlphabet(
      state,
      {
        type: 'SYNC_TEAMS',
        teams: [
          { id: 'a', name: 'Red', color: '#312E81', avatar: 'preset:fox' },
          { id: 'b', name: 'Sky', color: '#00A8E8' },
        ],
      },
      ctx,
    )
    assert.equal(state.teams[0]?.name, 'Red')
    assert.equal(state.teams[0]?.color, '#312E81')
    assert.equal(state.teams[0]?.avatar, 'preset:fox')
    assert.equal(state.teams[0]?.score, 1)
    assert.equal('avatar' in (state.teams[1] ?? {}), false)
    assert.equal(canStartAlphabet([{ name: '   ' }, { name: 'Sky' }]), false)
  })

  it('rejects a timer outside the pills', () => {
    const state = reduceAlphabet(fresh(), { type: 'SET_TIMER', seconds: 90 }, ctx)
    assert.equal(state.timerSeconds, 90)
    const rejected = reduceAlphabet(state, { type: 'SET_TIMER', seconds: 30 as 45 }, ctx)
    assert.equal(rejected.timerSeconds, 90)
  })

  it('skips the active team turn during PLAYING and advances to the next team curtain', () => {
    let state = playing()
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduceAlphabet(state, { type: 'SKIP_TURN' }, ctx)

    assert.equal(state.phase, 'CURTAIN')
    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.turnNumber, 2)
    assert.equal(state.turnEndsAt, null)
    assert.equal(state.undo, null)
    assert.equal(state.streak, 0)
    assert.deepEqual(state.turnOutcomes, [])
    assert.equal(state.sweepBonus, 0)
    assert.equal(state.teams[0]?.score, 1)
    assert.equal(state.completedTurns.length, 1)
    assert.equal(state.completedTurns[0]?.points, 1)

    // No-op when not PLAYING
    const unchanged = reduceAlphabet(state, { type: 'SKIP_TURN' }, ctx)
    assert.equal(unchanged, state)
  })
})

describe('alphabet All in or Die betting', () => {
  it('settles accepted bet immediately on ladder sweep without TIME_UP and supports overtime extension', () => {
    const betCtx: AlphabetCtx = { words: ALPHABET_WORDS, rand: () => 0.1 }
    let state = fresh()
    state = reduceAlphabet(state, { type: 'SET_LADDER', length: 7 }, betCtx)
    state = reduceAlphabet(state, { type: 'SET_ESTIMATED_ROUNDS', rounds: 1 }, betCtx)
    state = reduceAlphabet(state, { type: 'START_GAME' }, betCtx)

    assert.equal(state.roundNumber, 1)
    assert.equal(state.targetRounds, 1)
    assert.ok(state.turnBet)
    assert.equal(state.turnBet.status, 'pending')

    state = reduceAlphabet(state, { type: 'DECIDE_BET', accept: true }, betCtx)
    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, betCtx)
    for (let i = 0; i < 7; i += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    }
    assert.equal(state.phase, 'RECAP')
    // Raw sweep points = 7 solved + (0+0+1+1+2+2+3=9 streak bonus) + 3 sweep = 19 -> doubled = 38!
    assert.equal(state.teams[0]?.score, 38)

    // Toggle last letter to passed -> loses sweep & drops raw points, recalculates cleanly
    state = reduceAlphabet(state, { type: 'TOGGLE_RECAP', index: 6 }, betCtx)
    assert.equal(state.sweepBonus, 0)
    const rawAfterToggle = 6 + (1 + 1 + 2 + 2)
    const expected =
      rawAfterToggle >= state.turnBet.offer.target ? rawAfterToggle * 2 : Math.floor(rawAfterToggle / 2)
    assert.equal(state.teams[0]?.score, expected)

    // Advance to Team B (still final round -> gets bet offer!)
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, betCtx)
    assert.equal(state.activeTeamIndex, 1)
    assert.ok(state.turnBet)
    assert.equal(state.turnBet.status, 'pending')

    // Team B declines, plays, then extends +1 round
    state = reduceAlphabet(state, { type: 'DECIDE_BET', accept: false }, betCtx)
    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, betCtx)
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, betCtx)
    state = reduceAlphabet(state, { type: 'TIME_UP' }, betCtx)
    assert.equal(state.teams[1]?.score, 1)
    state = reduceAlphabet(state, { type: 'EXTEND_ROUNDS', extraRounds: 1 }, betCtx)
    assert.equal(state.roundNumber, 2)
    assert.equal(state.targetRounds, 2)
    assert.ok(state.turnBet)
    assert.equal(state.turnBet.status, 'pending')
  })
})

describe('Alphabet side requests', () => {
  it('pauses the timer, adds bonus points on completion, and keeps bonus additive on sweep/bet settlement', () => {
    let clock = 40_000
    const srCtx: AlphabetCtx = { words: ALPHABET_WORDS, rand: () => 0.1, now: () => clock }
    let state = fresh()
    state = reduceAlphabet(state, { type: 'SET_LADDER', length: 7 }, srCtx)
    state = reduceAlphabet(state, { type: 'SET_ESTIMATED_ROUNDS', rounds: 1 }, srCtx)
    state = reduceAlphabet(state, { type: 'START_GAME' }, srCtx)
    state = reduceAlphabet(state, { type: 'DECIDE_BET', accept: true }, srCtx)
    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, srCtx)

    state = reduceAlphabet(state, { type: 'TRIGGER_SIDE_REQUEST', remainingMs: 22_000 }, srCtx)
    assert.equal(state.turnEndsAt, null)
    assert.equal(state.turnSideRequest?.status, 'offered')
    const reward = state.turnSideRequest!.offer.rewardPoints

    // Blocked while offered
    assert.equal(reduceAlphabet(state, { type: 'TIME_UP' }, srCtx).phase, 'PLAYING')

    state = reduceAlphabet(state, { type: 'ACCEPT_SIDE_REQUEST' }, srCtx)
    clock += 7_000
    state = reduceAlphabet(state, { type: 'COMPLETE_SIDE_REQUEST', succeeded: true }, srCtx)
    assert.equal(state.turnSideRequest?.status, 'completed')
    assert.equal(state.turnEndsAt, clock + 22_000)
    assert.equal(state.teams[0]?.score, reward)

    // Clear all 7 letters -> raw sweep 19 doubled to 38, plus additive side request reward
    for (let i = 0; i < 7; i += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, srCtx)
    }
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.teams[0]?.score, 38 + reward)

    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, srCtx)
    assert.equal(state.turnSideRequest, null)
    assert.equal(state.usedSideRequestIds.length, 1)
    assert.equal(state.completedTurns[0]?.sideRequest?.awardedPoints, reward)
  })
})
