import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import { WORD_PACKS } from '../data/packs.ts'
import { createAlphabet, reduceAlphabet, type AlphabetCtx } from '../hooks/alphabetEngine.ts'
import { createGame, reduce, type EngineCtx } from '../hooks/gameEngine.ts'
import type { PartyTeam } from '../types/game.ts'
import {
  finalizeAlphabetHistory,
  finalizeCharadesHistory,
  hydrateAlphabetInProgress,
  hydrateCharadesInProgress,
  inProgressAlphabetSignature,
  inProgressCharadesSignature,
  parseHistoryEntry,
  parseTeamsDoc,
  serializeAlphabetInProgress,
  serializeCharadesInProgress,
  serializeTeamsDoc,
  teamsDocSignature,
} from './gameStoreModel.ts'

const teams: PartyTeam[] = [
  { id: 'team-a', name: 'Coral', color: '#FF5E5B' },
  { id: 'team-b', name: 'Sky', color: '#00A8E8' },
]

function assertNoUndefined(value: unknown, path = 'root'): void {
  assert.notEqual(value, undefined, `found undefined at ${path}`)
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoUndefined(item, `${path}[${index}]`))
    return
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      assertNoUndefined(entry, `${path}.${key}`)
    }
  }
}

describe('gameStoreModel teams doc', () => {
  it('round-trips TeamsDoc with zero undefined values and stable signatures', () => {
    const charades = createGame(WORD_PACKS, {
      teams,
      selectedPackIds: ['everyday'],
      timerSeconds: 45,
      strictMode: true,
      seenIds: ['everyday-s1'],
      muted: true,
    })
    const alphabet = createAlphabet(
      ALPHABET_WORDS,
      {
        ladderLength: 7,
        startMode: 'A',
        timerSeconds: 45,
        strictMode: true,
        seenIds: ['a-1'],
      },
      teams,
    )
    const doc1 = serializeTeamsDoc(charades, alphabet, 1000)
    const doc2 = serializeTeamsDoc(charades, alphabet, 2000)
    assertNoUndefined(doc1)
    assert.equal(teamsDocSignature(doc1), teamsDocSignature(doc2))
    const parsed = parseTeamsDoc(doc1)
    assert.ok(parsed)
    assert.deepEqual(parsed.teams, teams)
    assert.equal(parsed.muted, true)
    assert.equal(parsed.charadesSettings.timerSeconds, 45)
    assert.equal(parsed.alphabetSettings.ladderLength, 7)
  })
})

describe('gameStoreModel charades in-progress and history', () => {
  it('round-trips CURTAIN, PLAYING (active and expired), and RECAP', () => {
    let clock = 10_000
    const ctx: EngineCtx = { packs: WORD_PACKS, rand: () => 0, now: () => clock }
    let state = createGame(WORD_PACKS, {
      teams,
      selectedPackIds: ['everyday'],
      timerSeconds: 30,
      strictMode: false,
      seenIds: [],
      muted: false,
    })
    assert.equal(serializeCharadesInProgress(state), null)

    state = reduce(state, { type: 'START_GAME' }, ctx)
    assert.equal(state.phase, 'CURTAIN')
    const curtainDoc = serializeCharadesInProgress(state, clock)
    assert.ok(curtainDoc)
    assertNoUndefined(curtainDoc)
    assert.equal(
      inProgressCharadesSignature(curtainDoc),
      inProgressCharadesSignature(serializeCharadesInProgress(state, clock + 5000)!),
    )
    const hydratedCurtain = hydrateCharadesInProgress(curtainDoc, WORD_PACKS, false, clock + 1000)
    assert.ok(hydratedCurtain)
    assert.equal(hydratedCurtain.phase, 'CURTAIN')
    assert.equal(hydratedCurtain.gameId, state.gameId)

    // Turn 1 Curtain has 0 completed turns -> no history entry
    assert.equal(finalizeCharadesHistory(state, clock), null)

    clock = 15_000
    state = reduce(state, { type: 'BEGIN_PLAYING' }, ctx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    const playingDoc = serializeCharadesInProgress(state, clock)
    assert.ok(playingDoc)
    assertNoUndefined(playingDoc)

    // Active timer stays in PLAYING
    const active = hydrateCharadesInProgress(playingDoc, WORD_PACKS, true, 20_000)
    assert.ok(active)
    assert.equal(active.phase, 'PLAYING')
    assert.equal(active.turnEndsAt, 45_000)
    assert.equal(active.teams[0]?.score, 1)
    assert.equal(active.turnItems.length, 1)
    assert.equal(active.muted, true)

    // Expired timer transitions to RECAP and parks top card at bottom
    const topCardId = state.deck[0]?.id
    const expired = hydrateCharadesInProgress(playingDoc, WORD_PACKS, false, 45_001)
    assert.ok(expired)
    assert.equal(expired.phase, 'RECAP')
    assert.equal(expired.turnEndsAt, null)
    assert.equal(expired.undo, null)
    assert.equal(expired.deck.at(-1)?.id, topCardId)

    // Recap -> Next team -> Turn 2 -> End game records both turns and winner
    state = reduce(state, { type: 'TIME_UP' }, ctx)
    state = reduce(state, { type: 'NEXT_TEAM' }, ctx)
    assert.equal(state.completedTurns.length, 1)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, ctx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    state = reduce(state, { type: 'TIME_UP' }, ctx)

    // Edit recap before ending game
    state = reduce(state, { type: 'TOGGLE_RECAP', index: 0 }, ctx) // team B goes from 2 -> 1 (tie!)
    const entry = finalizeCharadesHistory(state, 99_000)
    assert.ok(entry)
    assertNoUndefined(entry)
    assert.equal(entry.turnsPlayed, 2)
    assert.equal(entry.turns.length, 2)
    assert.deepEqual(entry.winnerTeamIds, ['team-a', 'team-b'])
    const parsedEntry = parseHistoryEntry(entry)
    assert.deepEqual(parsedEntry, entry)
  })
})

describe('gameStoreModel alphabet in-progress and history', () => {
  it('round-trips active/expired PLAYING and finalizes single-winner history', () => {
    let clock = 20_000
    const ctx: AlphabetCtx = { words: ALPHABET_WORDS, rand: () => 0, now: () => clock }
    let state = createAlphabet(
      ALPHABET_WORDS,
      {
        ladderLength: 7,
        startMode: 'A',
        timerSeconds: 45,
        strictMode: false,
        seenIds: [],
      },
      teams,
    )
    assert.equal(serializeAlphabetInProgress(state), null)

    state = reduceAlphabet(state, { type: 'START_GAME' }, ctx)
    assert.equal(finalizeAlphabetHistory(state, clock), null)

    state = reduceAlphabet(state, { type: 'BEGIN_PLAYING' }, ctx)
    state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    const doc = serializeAlphabetInProgress(state, clock)
    assert.ok(doc)
    assertNoUndefined(doc)
    assert.equal(doc.streak, 1)
    assert.deepEqual(doc.turnOutcomes, [{ slotIndex: 0, outcome: 'got-it' }])
    assert.equal(
      inProgressAlphabetSignature(doc),
      inProgressAlphabetSignature(serializeAlphabetInProgress(state, clock + 999)!),
    )

    const active = hydrateAlphabetInProgress(doc, ALPHABET_WORDS, 30_000)
    assert.ok(active)
    assert.equal(active.phase, 'PLAYING')
    assert.equal(active.turnEndsAt, 65_000)
    assert.equal(active.teams[0]?.score, 1)
    assert.equal(active.streak, 1)
    assert.deepEqual(active.turnOutcomes, [{ slotIndex: 0, outcome: 'got-it' }])

    // Legacy in-progress docs without streak / turnOutcomes hydrate cleanly
    const legacyDoc = { ...doc } as Record<string, unknown>
    delete legacyDoc.streak
    delete legacyDoc.turnOutcomes
    const hydratedLegacy = hydrateAlphabetInProgress(legacyDoc, ALPHABET_WORDS, 30_000)
    assert.ok(hydratedLegacy)
    assert.equal(hydratedLegacy.streak, 0)
    assert.deepEqual(hydratedLegacy.turnOutcomes, [])

    const expired = hydrateAlphabetInProgress(doc, ALPHABET_WORDS, 70_000)
    assert.ok(expired)
    assert.equal(expired.phase, 'RECAP')
    assert.equal(expired.turnEndsAt, null)

    // Complete sweep -> NEXT_TEAM -> End game
    for (let i = 0; i < 6; i += 1) {
      state = reduceAlphabet(state, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    }
    assert.equal(state.phase, 'RECAP')
    assert.equal(state.sweepBonus, 3)
    assert.equal(state.teams[0]?.score, 19)
    assert.equal(state.turnEndsAt, null)

    state = reduceAlphabet(state, { type: 'NEXT_TEAM' }, ctx)
    assert.equal(state.completedTurns.length, 1)
    assert.equal(state.completedTurns[0]?.streakBonus, 9)
    const entry = finalizeAlphabetHistory(state, 88_000)
    assert.ok(entry)
    assertNoUndefined(entry)
    assert.equal(entry.turnsPlayed, 1)
    assert.deepEqual(entry.winnerTeamIds, ['team-a'])
    assert.deepEqual(parseHistoryEntry(entry), entry)

    // Legacy history entry without streakBonus defaults to 0
    const legacyEntry = structuredClone(entry) as unknown as {
      turns: Array<Record<string, unknown>>
    }
    delete legacyEntry.turns[0]?.streakBonus
    const parsedLegacy = parseHistoryEntry(legacyEntry)
    assert.ok(parsedLegacy)
    assert.equal(parsedLegacy.turns[0]?.streakBonus, 0)
  })
})

describe('gameStoreModel custom colors and avatars', () => {
  it('round-trips custom hex colors and avatars with zero undefined values across all docs', () => {
    const r2Url = 'https://blg-team-avatars.thehai-nguyen-dev.workers.dev/avatars/sample.webp'
    const customTeams: PartyTeam[] = [
      { id: 'team-a', name: 'Night Owls', color: '#312e81', avatar: r2Url },
      { id: 'team-b', name: 'Dragons', color: '#f72585', avatar: 'preset:dragon' },
    ]
    const ctx: EngineCtx = { packs: WORD_PACKS, rand: () => 0, now: () => 50_000 }
    let charades = createGame(WORD_PACKS, {
      teams: customTeams,
      selectedPackIds: ['everyday'],
      timerSeconds: 30,
      strictMode: false,
      seenIds: [],
      muted: false,
    })
    const alphabet = createAlphabet(
      ALPHABET_WORDS,
      {
        ladderLength: 7,
        startMode: 'A',
        timerSeconds: 45,
        strictMode: false,
        seenIds: [],
      },
      customTeams,
    )

    const teamsDoc = serializeTeamsDoc(charades, alphabet, 50_000)
    assertNoUndefined(teamsDoc)
    const parsedTeams = parseTeamsDoc(teamsDoc)
    assert.ok(parsedTeams)
    assert.equal(parsedTeams.teams[0]?.color, '#312E81')
    assert.equal(parsedTeams.teams[0]?.avatar, r2Url)
    assert.equal(parsedTeams.teams[1]?.color, '#F72585')
    assert.equal(parsedTeams.teams[1]?.avatar, 'preset:dragon')

    charades = reduce(charades, { type: 'START_GAME' }, ctx)
    charades = reduce(charades, { type: 'BEGIN_PLAYING' }, ctx)
    charades = reduce(charades, { type: 'RESOLVE', outcome: 'got-it' }, ctx)
    charades = reduce(charades, { type: 'TIME_UP' }, ctx)

    const inProg = serializeCharadesInProgress(charades, 51_000)
    assert.ok(inProg)
    assertNoUndefined(inProg)
    const hydrated = hydrateCharadesInProgress(inProg, WORD_PACKS, false, 51_000)
    assert.ok(hydrated)
    assert.equal(hydrated.teams[0]?.avatar, r2Url)
    assert.equal(hydrated.teams[1]?.avatar, 'preset:dragon')

    const history = finalizeCharadesHistory(charades, 52_000)
    assert.ok(history)
    assertNoUndefined(history)
    const parsedHistory = parseHistoryEntry(history)
    assert.ok(parsedHistory)
    assert.equal(parsedHistory.teams[0]?.color, '#312E81')
    assert.equal(parsedHistory.teams[0]?.avatar, r2Url)
    assert.equal(parsedHistory.teams[1]?.color, '#F72585')
    assert.equal(parsedHistory.teams[1]?.avatar, 'preset:dragon')
  })
})
