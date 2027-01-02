import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import { WORD_PACKS } from '../data/packs.ts'
import { createAlphabet, reduceAlphabet, type AlphabetCtx } from '../hooks/alphabetEngine.ts'
import { createGame, reduce, type EngineCtx } from '../hooks/gameEngine.ts'
import { createGiftGame, reduceGiftGame, type GiftEngineCtx } from '../hooks/giftEngine.ts'
import type { PartyTeam } from '../types/game.ts'
import {
  browserProfileSignature,
  finalizeAlphabetHistory,
  finalizeCharadesHistory,
  finalizeGiftHistory,
  hydrateAlphabetInProgress,
  hydrateCharadesInProgress,
  hydrateGiftInProgress,
  inProgressAlphabetSignature,
  inProgressCharadesSignature,
  inProgressGiftSignature,
  parseBrowserProfileDoc,
  parseHistoryEntry,
  parseTeamDoc,
  serializeAlphabetInProgress,
  serializeBrowserProfileDoc,
  serializeCharadesInProgress,
  serializeGiftInProgress,
  serializeTeamDoc,
  teamDocSignature,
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

describe('gameStoreModel browser profile and team docs', () => {
  it('round-trips BrowserProfileDoc and TeamDoc with zero undefined values and stable signatures', () => {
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
    const profile1 = serializeBrowserProfileDoc(charades, alphabet, 1000)
    const profile2 = serializeBrowserProfileDoc(charades, alphabet, 2000)
    assertNoUndefined(profile1)
    assert.equal(browserProfileSignature(profile1), browserProfileSignature(profile2))
    const parsedProfile = parseBrowserProfileDoc(profile1)
    assert.ok(parsedProfile)
    assert.deepEqual(parsedProfile.teamIds, ['team-a', 'team-b'])
    assert.equal(parsedProfile.muted, true)
    assert.equal(parsedProfile.charadesSettings.timerSeconds, 45)
    assert.equal(parsedProfile.alphabetSettings.ladderLength, 7)

    const team1 = serializeTeamDoc(teams[0]!, 'browser-1', 1000)
    const team2 = serializeTeamDoc(teams[0]!, 'browser-1', 2000)
    assertNoUndefined(team1)
    assert.equal(teamDocSignature(team1), teamDocSignature(team2))
    const parsedTeam = parseTeamDoc(team1)
    assert.ok(parsedTeam)
    assert.equal(parsedTeam.id, 'team-a')
    assert.equal(parsedTeam.name, 'Coral')
    assert.equal(parsedTeam.color, '#FF5E5B')
    assert.equal(parsedTeam.browserId, 'browser-1')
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
    assert.deepEqual(
      curtainDoc.teamDeckIds?.['team-b'],
      state.teamDecks['team-b']?.map((card) => card.id),
    )
    assert.deepEqual(
      hydratedCurtain.teamDecks['team-b']?.map((card) => card.id),
      state.teamDecks['team-b']?.map((card) => card.id),
    )

    const legacyCharadesDoc = { ...curtainDoc } as Record<string, unknown>
    delete legacyCharadesDoc.teamDeckIds
    const hydratedLegacyCharades = hydrateCharadesInProgress(
      legacyCharadesDoc,
      WORD_PACKS,
      false,
      clock + 1000,
    )
    assert.ok(hydratedLegacyCharades)
    assert.deepEqual(
      hydratedLegacyCharades.teamDecks['team-a']?.map((card) => card.id),
      hydratedLegacyCharades.deck.map((card) => card.id),
    )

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
    assert.equal(expired.teamDecks['team-a']?.at(-1)?.id, topCardId)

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
    assert.equal(doc.roundStartIndex, 0)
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
    assert.equal(active.roundStartIndex, 0)
    assert.deepEqual(active.turnOutcomes, [{ slotIndex: 0, outcome: 'got-it' }])

    // Legacy in-progress docs without streak / turnOutcomes / roundStartIndex hydrate cleanly
    const legacyDoc = { ...doc } as Record<string, unknown>
    delete legacyDoc.streak
    delete legacyDoc.turnOutcomes
    delete legacyDoc.roundStartIndex
    const hydratedLegacy = hydrateAlphabetInProgress(legacyDoc, ALPHABET_WORDS, 30_000)
    assert.ok(hydratedLegacy)
    assert.equal(hydratedLegacy.streak, 0)
    assert.deepEqual(hydratedLegacy.turnOutcomes, [])
    assert.equal(hydratedLegacy.roundStartIndex, 0)

    const randomStart = reduceAlphabet(
      createAlphabet(
        ALPHABET_WORDS,
        { ladderLength: 7, startMode: 'random', timerSeconds: 45, strictMode: false, seenIds: [] },
        teams,
      ),
      { type: 'START_GAME' },
      { words: ALPHABET_WORDS, rand: () => 0.2, now: () => clock },
    )
    const randomDoc = serializeAlphabetInProgress(randomStart, clock)
    assert.ok(randomDoc)
    assert.equal(randomDoc.roundStartIndex, 5)
    const legacyRandom = { ...randomDoc } as Record<string, unknown>
    delete legacyRandom.roundStartIndex
    assert.equal(hydrateAlphabetInProgress(legacyRandom, ALPHABET_WORDS, clock)?.roundStartIndex, 5)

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

    const teamDoc0 = serializeTeamDoc(customTeams[0]!, 'browser-1', 50_000)
    const teamDoc1 = serializeTeamDoc(customTeams[1]!, 'browser-1', 50_000)
    assertNoUndefined(teamDoc0)
    assertNoUndefined(teamDoc1)
    const parsedTeam0 = parseTeamDoc(teamDoc0)
    const parsedTeam1 = parseTeamDoc(teamDoc1)
    assert.ok(parsedTeam0)
    assert.ok(parsedTeam1)
    assert.equal(parsedTeam0.color, '#312E81')
    assert.equal(parsedTeam0.avatar, r2Url)
    assert.equal(parsedTeam1.color, '#F72585')
    assert.equal(parsedTeam1.avatar, 'preset:dragon')

    const profileDoc = serializeBrowserProfileDoc(charades, alphabet, 50_000)
    assertNoUndefined(profileDoc)
    const parsedProfile = parseBrowserProfileDoc(profileDoc)
    assert.ok(parsedProfile)
    assert.deepEqual(parsedProfile.teamIds, ['team-a', 'team-b'])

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

describe('gameStoreModel gifts in-progress and history (8 players)', () => {
  it('round-trips 8-player gift exchange with zero undefined values', () => {
    let seq = 0
    let clock = 80_000
    const ctx: GiftEngineCtx = { rand: () => 0, now: () => (clock += 500), id: () => `g-${++seq}` }
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: `p-${i + 1}`,
      name: `Friend ${i + 1}`,
      color: i % 2 === 0 ? '#D43F3A' : '#4696A9',
      ...(i === 0 ? { avatar: 'preset:fox' } : {}),
    }))
    let state = createGiftGame({ players })
    state = reduceGiftGame(
      state,
      { type: 'SET_SETTINGS', patch: { enableDares: false, enableKeepOrTrade: false, enableRibbonCards: false } },
      ctx,
    )
    state = reduceGiftGame(
      state,
      {
        type: 'ADD_GIFT',
        giverId: 'p-1',
        photoUrl: 'https://blg-team-avatars.thehai-nguyen-dev.workers.dev/avatars/box.webp',
        wrapStyle: 'crimson',
        clue: 'Shakes nicely',
        label: 'Red ribbon box',
      },
      ctx,
    )
    state = reduceGiftGame(
      state,
      { type: 'ADD_GIFT', giverId: 'p-2', wrapStyle: 'teal', clue: 'Soft!', label: 'Teal bag' },
      ctx,
    )
    assert.equal(serializeGiftInProgress(state), null)

    state = reduceGiftGame(state, { type: 'START_GAME' }, ctx)
    state = reduceGiftGame(state, { type: 'SELECT_ACTIVE_PLAYER', playerId: 'p-2' }, ctx)
    state = reduceGiftGame(state, { type: 'TAP_GIFT', giftId: state.gifts[0]!.id }, ctx)
    state = reduceGiftGame(state, { type: 'UNWRAP_GIFT' }, ctx)
    state = reduceGiftGame(
      state,
      { type: 'SET_GIFT_CONTENTS', giftId: state.gifts[0]!.id, contents: 'Warm mug' },
      ctx,
    )
    state = reduceGiftGame(state, { type: 'SUBMIT_GIVER_GUESS', guessedGiverId: 'p-1' }, ctx)
    state = reduceGiftGame(state, { type: 'ADVANCE_TURN' }, ctx)

    const inProg = serializeGiftInProgress(state, clock)
    assert.ok(inProg)
    assertNoUndefined(inProg)
    assert.equal(
      inProgressGiftSignature(inProg),
      inProgressGiftSignature(serializeGiftInProgress(state, clock + 9999)!),
    )

    const hydrated = hydrateGiftInProgress(inProg)
    assert.ok(hydrated)
    assert.equal(hydrated.players.length, 8)
    assert.equal(hydrated.gifts[0]?.revealedContents, 'Warm mug')
    assert.equal(hydrated.gifts[0]?.guessCorrect, true)

    const entry = finalizeGiftHistory(state, clock + 1000)
    assert.ok(entry)
    assertNoUndefined(entry)
    assert.equal(entry.gameType, 'gifts')
    assert.equal(entry.teams.length, 8)

    const parsed = parseHistoryEntry(entry)
    assert.ok(parsed)
    assert.equal(parsed.gameType, 'gifts')
    assert.equal(parsed.giftSummary?.players.length, 8)
    assert.equal(parsed.giftSummary?.gifts.length, 2)
    assert.deepEqual(parsed.giftSummary?.awards.mindReaderIds, ['p-2'])
  })
})

describe('gameStoreModel All in or Die betting round-trip & expired timer settlement', () => {
  it('serializes bet state with zero undefined values, settles expired active bet on hydrate, and handles legacy docs', () => {
    let clock = 100_000
    const cCtx: EngineCtx = { packs: WORD_PACKS, rand: () => 0.1, now: () => clock }
    let state = createGame(WORD_PACKS, {
      teams,
      selectedPackIds: ['everyday'],
      timerSeconds: 60,
      strictMode: false,
      seenIds: [],
      muted: false,
      estimatedRounds: 1,
    })
    state = reduce(state, { type: 'START_GAME' }, cCtx)
    state = reduce(state, { type: 'DECIDE_BET', accept: true }, cCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, cCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, cCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, cCtx)
    state = reduce(state, { type: 'RESOLVE', outcome: 'got-it' }, cCtx) // raw 4 (1+1+2), misses target >= 5 -> floor(4/2)=2

    const doc = serializeCharadesInProgress(state, clock)
    assert.ok(doc)
    assertNoUndefined(doc)
    assert.equal(doc.estimatedRounds, 1)
    assert.equal(doc.targetRounds, 1)
    assert.equal(doc.roundNumber, 1)
    assert.equal(doc.turnBet?.status, 'accepted')

    const expired = hydrateCharadesInProgress(doc, WORD_PACKS, false, clock + 120_000)
    assert.ok(expired)
    assert.equal(expired.phase, 'RECAP')
    assert.equal(expired.teams[0]?.score, 2)

    const hist = finalizeCharadesHistory(expired, clock + 121_000)
    assert.ok(hist)
    assertNoUndefined(hist)
    const parsedHist = parseHistoryEntry(hist)
    assert.ok(parsedHist)
    assert.equal(parsedHist.gameType, 'charades')
    const firstTurn = parsedHist.turns[0]
    assert.ok(firstTurn && 'items' in firstTurn)
    assert.equal(firstTurn.bet?.accepted, true)
    assert.equal(firstTurn.bet?.won, false)
    assert.equal(firstTurn.rawPoints, 4)
    assert.equal(firstTurn.points, 2)

    // Legacy doc without bet/round fields hydrates cleanly
    const legacyDoc = { ...doc } as Record<string, unknown>
    delete legacyDoc.estimatedRounds
    delete legacyDoc.targetRounds
    delete legacyDoc.roundNumber
    delete legacyDoc.scoreAtTurnStart
    delete legacyDoc.turnBet
    const legacyHydrated = hydrateCharadesInProgress(legacyDoc, WORD_PACKS, false, clock + 1000)
    assert.ok(legacyHydrated)
    assert.equal(legacyHydrated.estimatedRounds, 3)
    assert.equal(legacyHydrated.targetRounds, 3)
    assert.equal(legacyHydrated.roundNumber, 1)
    assert.equal(legacyHydrated.turnBet, null)
    assert.equal(legacyHydrated.sideRequestsEnabled, true)
    assert.equal(legacyHydrated.turnSideRequest, null)

    // Alphabet expired-timer bet settlement
    const aCtx: AlphabetCtx = { words: ALPHABET_WORDS, rand: () => 0.1, now: () => clock }
    let aState = createAlphabet(
      ALPHABET_WORDS,
      { ladderLength: 7, startMode: 'A', timerSeconds: 45, strictMode: false, seenIds: [], estimatedRounds: 1 },
      teams,
    )
    aState = reduceAlphabet(aState, { type: 'START_GAME' }, aCtx)
    aState = reduceAlphabet(aState, { type: 'DECIDE_BET', accept: true }, aCtx)
    aState = reduceAlphabet(aState, { type: 'BEGIN_PLAYING' }, aCtx)
    aState = reduceAlphabet(aState, { type: 'RESOLVE', outcome: 'got-it' }, aCtx) // raw 1 -> floor(1/2) = 0
    const aDoc = serializeAlphabetInProgress(aState, clock)
    assert.ok(aDoc)
    assertNoUndefined(aDoc)
    const aExpired = hydrateAlphabetInProgress(aDoc, ALPHABET_WORDS, clock + 120_000)
    assert.ok(aExpired)
    assert.equal(aExpired.phase, 'RECAP')
    assert.equal(aExpired.teams[0]?.score, 0)

    const aHist = finalizeAlphabetHistory(aExpired, clock + 121_000)
    assert.ok(aHist)
    assertNoUndefined(aHist)
  })

  it('round-trips paused and completed side requests with zero undefined values and never expires a paused turn', () => {
    let clock = 200_000
    const cCtx: EngineCtx = { packs: WORD_PACKS, rand: () => 0, now: () => clock }
    let state = createGame(WORD_PACKS, {
      teams,
      selectedPackIds: ['everyday'],
      timerSeconds: 60,
      strictMode: false,
      seenIds: [],
      muted: false,
      sideRequestsEnabled: true,
    })
    state = reduce(state, { type: 'START_GAME' }, cCtx)
    state = reduce(state, { type: 'BEGIN_PLAYING' }, cCtx)
    state = reduce(state, { type: 'TRIGGER_SIDE_REQUEST', remainingMs: 28_000 }, cCtx)

    const pausedDoc = serializeCharadesInProgress(state, clock)
    assert.ok(pausedDoc)
    assertNoUndefined(pausedDoc)
    assert.equal(pausedDoc.turnSideRequest?.status, 'offered')

    // Even far in the future, a paused side request turn must stay in PLAYING
    const hydratedPaused = hydrateCharadesInProgress(pausedDoc, WORD_PACKS, false, clock + 600_000)
    assert.ok(hydratedPaused)
    assert.equal(hydratedPaused.phase, 'PLAYING')
    assert.equal(hydratedPaused.turnEndsAt, null)
    assert.equal(hydratedPaused.turnSideRequest?.pausedRemainingMs, 28_000)

    state = reduce(state, { type: 'ACCEPT_SIDE_REQUEST' }, cCtx)
    state = reduce(state, { type: 'COMPLETE_SIDE_REQUEST', succeeded: true }, cCtx)
    const reward = state.turnSideRequest!.offer.rewardPoints
    state = reduce(state, { type: 'TIME_UP' }, cCtx)

    const hist = finalizeCharadesHistory(state, clock + 5_000)
    assert.ok(hist)
    assertNoUndefined(hist)
    const parsedHist = parseHistoryEntry(hist)
    assert.ok(parsedHist && parsedHist.gameType === 'charades')
    const turn = parsedHist.turns[0]
    assert.ok(turn && 'items' in turn)
    assert.equal(turn.sideRequest?.status, 'completed')
    assert.equal(turn.sideRequest?.awardedPoints, reward)
    assert.equal(turn.points, reward)
  })
})
