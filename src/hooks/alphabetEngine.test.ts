import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import type { AlphabetSaved, AlphabetState } from '../types/alphabet.ts'
import type { PartyTeam } from '../types/game.ts'
import {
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
  it('has at least six actable words for every letter', () => {
    assert.ok(ALPHABET_WORDS.length >= 180)
    const ids = ALPHABET_WORDS.map((word) => word.id)
    assert.equal(new Set(ids).size, ids.length)
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      const rows = ALPHABET_WORDS.filter((word) => word.letter === letter)
      assert.ok(rows.length >= 6, letter)
      for (const word of rows) {
        assert.equal(word.word.includes(' '), false, word.word)
        assert.equal(word.word[0]?.toUpperCase(), letter)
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

  it('awards the sweep bonus when the ladder is cleared', () => {
    let state = playing()
    for (let index = 0; index < 7; index += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    }
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.sweepBonus, 3)
    assert.equal(state.teams[0]?.score, 10)
    assert.equal(state.undo, null)
    state = reduceAlphabet(state, { type: 'TOGGLE_RECAP', index: 0 }, ctx)
    assert.equal(state.slots[0]?.status, 'passed')
    assert.equal(state.sweepBonus, 0)
    assert.equal(state.teams[0]?.score, 6)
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
    state = reduceAlphabet(state, { type: 'TOGGLE_RECAP', index: 6 }, ctx)
    assert.equal(state.sweepBonus, 3)
    assert.equal(state.teams[0]?.score, 10)
    const score = state.teams[0]?.score
    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, ctx)
    assert.equal(state.phase, 'CURTAIN')
    assert.equal(state.activeTeamIndex, 1)
    assert.equal(state.turnNumber, 2)
    assert.equal(state.teams[0]?.score, score)
    assert.equal(state.scoreAtTurnStart, 0)
    assert.equal(state.slots[0]?.letter, 'A')
    assert.notEqual(state.slots[0]?.word.word, 'Astronaut')
    state = reduceAlphabet(state, { type: 'END_GAME' }, ctx)
    assert.equal(state.phase, 'SETUP')
    assert.equal(state.teams[0]?.score, 0)
    assert.equal(state.teams[1]?.score, 0)
  })

  it('keeps this game score when the shared roster is renamed', () => {
    let state = playing()
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduceAlphabet(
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
    assert.equal(canStartAlphabet([{ name: '   ' }, { name: 'Sky' }]), false)
  })

  it('rejects a timer outside the pills', () => {
    const state = reduceAlphabet(fresh(), { type: 'SET_TIMER', seconds: 90 }, ctx)
    assert.equal(state.timerSeconds, 90)
    const rejected = reduceAlphabet(state, { type: 'SET_TIMER', seconds: 30 as 45 }, ctx)
    assert.equal(rejected.timerSeconds, 90)
  })
})
