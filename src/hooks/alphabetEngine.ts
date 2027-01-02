import {
  DEFAULT_ESTIMATED_ROUNDS,
  computeAllInBetOffer,
  settleBetPoints,
  validRounds,
} from '../lib/allInBet.ts'
import { ensureBrowserStorageInitialized } from '../lib/browserStorage.ts'
import { streakBonusFor, streakPointsFor } from '../lib/fireStreakConfig.ts'
import {
  MIN_SIDE_REQUEST_TIMER_SECONDS,
  createSideRequestOffer,
  isSideRequestBlocking,
  sideRequestBonusPoints,
  toSideRequestSummary,
} from '../lib/sideRequest.ts'
import { normalizeTeamAvatar } from '../lib/teamAvatars.ts'
import { DEFAULT_TEAM_COLORS, normalizeHexColor } from '../lib/teamTheme.ts'
import { activeTeam, applyPartyTeams } from './gameEngine.ts'
import type { TurnBetState } from '../types/bet.ts'
import type {
  AlphabetAction,
  AlphabetLetterStatus,
  AlphabetSaved,
  AlphabetSettings,
  AlphabetState,
  AlphabetTurnOutcome,
  AlphabetTurnSlot,
  AlphabetWord,
} from '../types/alphabet.ts'
import type { PartyTeam, Team } from '../types/game.ts'
import type { AlphabetTurnRecord } from '../types/storage.ts'

export const ALPHABET_SEEN_KEY = 'alphabet_seen_ids'
export const ALPHABET_SETTINGS_KEY = 'alphabet-dash-v1'
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

const LADDERS = [7, 10, 26] as const
const TIMERS = [45, 60, 90, 120] as const
const PRESET_TIMER: Record<AlphabetSettings['ladderLength'], AlphabetSettings['timerSeconds']> = {
  7: 45,
  10: 60,
  26: 120,
}

export interface AlphabetCtx {
  words: readonly AlphabetWord[]
  rand: () => number
  now?: () => number
}

export function canStartAlphabet(teams: readonly { name: string }[]): boolean {
  return teams.length >= 2 && teams.every((team) => team.name.trim().length > 0)
}

export function solvedCount(slots: readonly { status: AlphabetLetterStatus }[]): number {
  return slots.reduce((sum, slot) => sum + (slot.status === 'got-it' ? 1 : 0), 0)
}

export function alphabetStreakBonus(outcomes: readonly AlphabetTurnOutcome[]): number {
  let streak = 0
  let bonus = 0
  for (const entry of outcomes) {
    if (entry.outcome === 'got-it') {
      streak += 1
      bonus += streakBonusFor(streak)
    } else {
      streak = 0
    }
  }
  return bonus
}

export function alphabetBestStreak(outcomes: readonly AlphabetTurnOutcome[]): number {
  let best = 0
  let cur = 0
  for (const entry of outcomes) {
    if (entry.outcome === 'got-it') {
      cur += 1
      if (cur > best) best = cur
    } else {
      cur = 0
    }
  }
  return best
}

export function alphabetCurrentStreak(outcomes: readonly AlphabetTurnOutcome[]): number {
  let streak = 0
  for (let i = outcomes.length - 1; i >= 0; i -= 1) {
    if (outcomes[i]?.outcome === 'got-it') streak += 1
    else break
  }
  return streak
}

export function alphabetSlotPoints(
  slots: readonly AlphabetTurnSlot[],
  outcomes: readonly AlphabetTurnOutcome[],
): number[] {
  const bySlot = new Array<number>(slots.length).fill(0)
  let streak = 0
  for (const entry of outcomes) {
    if (entry.outcome === 'got-it') {
      streak += 1
      if (entry.slotIndex >= 0 && entry.slotIndex < bySlot.length) {
        bySlot[entry.slotIndex] = streakPointsFor(streak)
      }
    } else {
      streak = 0
      if (entry.slotIndex >= 0 && entry.slotIndex < bySlot.length) {
        bySlot[entry.slotIndex] = 0
      }
    }
  }
  return slots.map((slot, index) => {
    if (slot.status !== 'got-it') return 0
    const recorded = bySlot[index] ?? 0
    return recorded > 0 ? recorded : 1
  })
}

export function alphabetTurnPoints(
  state: Pick<AlphabetState, 'slots' | 'turnOutcomes' | 'sweepBonus'>,
): number {
  return solvedCount(state.slots) + alphabetStreakBonus(state.turnOutcomes) + state.sweepBonus
}

export function buildAlphabetTurnRecord(state: AlphabetState): AlphabetTurnRecord {
  const team = activeTeam(state)
  const solved = solvedCount(state.slots)
  const streakBonus = alphabetStreakBonus(state.turnOutcomes)
  const rawPoints = solved + streakBonus + state.sweepBonus
  const bestStreak = alphabetBestStreak(state.turnOutcomes)
  const { finalPoints, summary } = settleBetPoints(rawPoints, state.turnBet, bestStreak)
  const sideBonus = sideRequestBonusPoints(state.turnSideRequest)
  const sideSummary = toSideRequestSummary(state.turnSideRequest)
  return {
    turnNumber: state.turnNumber,
    teamId: team.id,
    teamName: team.name,
    teamColor: team.color,
    points: finalPoints + sideBonus,
    rawPoints,
    bestStreak,
    solved,
    streakBonus,
    sweepBonus: state.sweepBonus,
    ladderLength: state.ladderLength,
    ...(summary && summary.accepted ? { bet: summary } : {}),
    ...(sideSummary ? { sideRequest: sideSummary } : {}),
    slots: state.slots.map((slot) => ({
      letter: slot.letter,
      wordId: slot.word.id,
      word: slot.word.word,
      vi: slot.word.vi,
      category: slot.word.category,
      status: slot.status,
    })),
  }
}

function maybeCreateAlphabetBetOffer(
  teams: readonly Team[],
  activeTeamId: string,
  roundNumber: number,
  targetRounds: number,
  completedTurns: readonly AlphabetTurnRecord[],
  timerSeconds: number,
  ladderLength: AlphabetSettings['ladderLength'],
  rand: () => number,
): TurnBetState | null {
  if (roundNumber !== targetRounds) return null
  return {
    offer: computeAllInBetOffer({
      gameType: 'alphabet',
      teams,
      activeTeamId,
      completedTurns,
      timerSeconds,
      ladderLength,
      rand,
    }),
    status: 'pending',
  }
}

export function sweepBonusFor(slots: readonly AlphabetTurnSlot[]): 0 | 3 {
  if (slots.length === 0) return 0
  return slots.every((slot) => slot.status === 'got-it') ? 3 : 0
}

export function completingSweep(slots: readonly AlphabetTurnSlot[]): boolean {
  let open = 0
  for (const slot of slots) {
    if (slot.status === 'got-it') continue
    if (slot.status !== 'current') return false
    open += 1
  }
  return open === 1
}

export function ladderLabel(slots: readonly { letter: string }[]): string {
  const first = slots[0]?.letter
  const last = slots[slots.length - 1]?.letter
  if (!first || !last) return 'A → Z'
  return `${first} → ${last}`
}

export function unseenAlphabetCount(seenIds: readonly string[], words: readonly AlphabetWord[]): number {
  const seen = new Set(seenIds)
  return words.filter((word) => !seen.has(word.id)).length
}

export function ladderLetters(start: number, length: number): string[] {
  return Array.from({ length }, (_, index) => ALPHABET[(start + index) % ALPHABET.length] ?? 'A')
}

function isLadder(value: unknown): value is AlphabetSettings['ladderLength'] {
  return LADDERS.some((length) => length === value)
}

function isTimer(value: unknown): value is AlphabetSettings['timerSeconds'] {
  return TIMERS.some((seconds) => seconds === value)
}

function isStart(value: unknown): value is AlphabetSettings['startMode'] {
  return value === 'random' || value === 'A'
}

function ladderStart(length: AlphabetSettings['ladderLength'], startMode: AlphabetSettings['startMode'], rand: () => number): number {
  if (length === 26 || startMode === 'A') return 0
  return Math.floor(rand() * ALPHABET.length) % ALPHABET.length
}

function pickForLetter(
  letter: string,
  seenIds: readonly string[],
  words: readonly AlphabetWord[],
  rand: () => number,
): AlphabetWord {
  const pool = words.filter((word) => word.letter === letter)
  const unseen = pool.filter((word) => !seenIds.includes(word.id))
  const source = unseen.length > 0 ? unseen : pool
  const picked = source[Math.min(source.length - 1, Math.floor(rand() * source.length))]
  // shortcut: a missing letter shows itself, upgrade if a letter is ever dropped from the bank
  return (
    picked ?? {
      id: `missing-${letter}`,
      letter,
      word: letter,
      vi: letter,
      category: 'Object',
      difficulty: 'easy',
    }
  )
}

function buildLadder(
  start: number,
  state: Pick<AlphabetState, 'ladderLength' | 'seenIds'>,
  ctx: AlphabetCtx,
): AlphabetTurnSlot[] {
  return ladderLetters(start, state.ladderLength).map((letter, index) => ({
    letter,
    word: pickForLetter(letter, state.seenIds, ctx.words, ctx.rand),
    status: index === 0 ? 'current' : 'upcoming',
  }))
}

function reveal(seenIds: readonly string[], wordId: string): string[] {
  return seenIds.includes(wordId) ? [...seenIds] : [...seenIds, wordId]
}

function scoredTeams(
  state: AlphabetState,
  slots: readonly AlphabetTurnSlot[],
  turnOutcomes: readonly AlphabetTurnOutcome[],
  sweep: 0 | 3,
): Team[] {
  const total =
    solvedCount(slots) +
    alphabetStreakBonus(turnOutcomes) +
    sweep +
    sideRequestBonusPoints(state.turnSideRequest)
  return state.teams.map((team, index) =>
    index === state.activeTeamIndex ? { ...team, score: state.scoreAtTurnStart + total } : team,
  )
}

function settledAlphabetTeams(
  state: AlphabetState,
  slots: readonly AlphabetTurnSlot[],
  turnOutcomes: readonly AlphabetTurnOutcome[],
  sweep: 0 | 3,
): Team[] {
  const rawPoints = solvedCount(slots) + alphabetStreakBonus(turnOutcomes) + sweep
  const bestStreak = alphabetBestStreak(turnOutcomes)
  const { finalPoints } = settleBetPoints(rawPoints, state.turnBet, bestStreak)
  const sideBonus = sideRequestBonusPoints(state.turnSideRequest)
  return state.teams.map((team, index) =>
    index === state.activeTeamIndex
      ? { ...team, score: state.scoreAtTurnStart + finalPoints + sideBonus }
      : team,
  )
}

function advanceToNextAlphabetTeam(
  state: AlphabetState,
  ctx: AlphabetCtx,
  targetRoundsOverride?: number,
): AlphabetState {
  const settledTeams = settledAlphabetTeams(state, state.slots, state.turnOutcomes, state.sweepBonus)
  const completedTurns = [...state.completedTurns, buildAlphabetTurnRecord(state)]
  const activeTeamIndex = (state.activeTeamIndex + 1) % settledTeams.length
  const nextTeam = settledTeams[activeTeamIndex]
  const roundStartIndex =
    activeTeamIndex === 0
      ? ladderStart(state.ladderLength, state.startMode, ctx.rand)
      : state.roundStartIndex
  const nextRoundNumber = activeTeamIndex === 0 ? state.roundNumber + 1 : state.roundNumber
  const nextTargetRounds = targetRoundsOverride ?? state.targetRounds
  return {
    ...state,
    phase: 'CURTAIN',
    turnEndsAt: null,
    teams: settledTeams,
    activeTeamIndex,
    turnNumber: state.turnNumber + 1,
    roundNumber: nextRoundNumber,
    targetRounds: nextTargetRounds,
    roundStartIndex,
    slots: buildLadder(roundStartIndex, state, ctx),
    scoreAtTurnStart: nextTeam?.score ?? 0,
    turnBet: nextTeam
      ? maybeCreateAlphabetBetOffer(
          settledTeams,
          nextTeam.id,
          nextRoundNumber,
          nextTargetRounds,
          completedTurns,
          state.timerSeconds,
          state.ladderLength,
          ctx.rand,
        )
      : null,
    sweepBonus: 0,
    streak: 0,
    turnOutcomes: [],
    undo: null,
    loopSerial: 0,
    turnSideRequest: null,
    completedTurns,
  }
}

function nextStatus(status: AlphabetLetterStatus, strict: boolean): AlphabetLetterStatus {
  const order: AlphabetLetterStatus[] = strict ? ['got-it', 'passed', 'foul'] : ['got-it', 'passed']
  const index = order.indexOf(status)
  if (index < 0) return 'got-it'
  return order[(index + 1) % order.length] ?? 'got-it'
}

function advanceSlots(
  slots: readonly AlphabetTurnSlot[],
  index: number,
  status: 'got-it' | 'passed' | 'foul',
): { slots: AlphabetTurnSlot[]; looped: boolean } {
  const marked = slots.map((slot, slotIndex) => (slotIndex === index ? { ...slot, status } : slot))
  let nextIndex = marked.findIndex((slot, slotIndex) => slotIndex > index && slot.status === 'upcoming')
  if (nextIndex < 0) nextIndex = marked.findIndex((slot) => slot.status === 'upcoming')
  let looped = false
  if (nextIndex < 0) {
    // Passed letters stay on the ribbon and return, earliest first, once the streak is done.
    nextIndex = marked.findIndex((slot) => slot.status === 'passed')
    looped = nextIndex >= 0 && nextIndex !== index
  }
  if (nextIndex < 0) return { slots: marked, looped: false }
  return {
    looped,
    slots: marked.map((slot, slotIndex) =>
      slotIndex === nextIndex ? { ...slot, status: 'current' } : slot,
    ),
  }
}

function defaultTeams(): PartyTeam[] {
  return [
    { id: `team-${crypto.randomUUID()}`, name: 'Crimson', color: DEFAULT_TEAM_COLORS[0] },
    { id: `team-${crypto.randomUUID()}`, name: 'Glacier', color: DEFAULT_TEAM_COLORS[1] },
  ]
}

function readJson(key: string): unknown {
  if (typeof localStorage === 'undefined') return null
  ensureBrowserStorageInitialized()
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function loadAlphabetSaved(knownIds: ReadonlySet<string>): Partial<AlphabetSaved> | null {
  const settings = readJson(ALPHABET_SETTINGS_KEY)
  const seen = readJson(ALPHABET_SEEN_KEY)
  const fromSettings =
    settings && typeof settings === 'object' ? (settings as Partial<AlphabetSaved>) : {}
  const seenIds = Array.isArray(seen)
    ? seen.filter((id): id is string => typeof id === 'string' && knownIds.has(id))
    : []
  if (!settings && seenIds.length === 0) return null
  return { ...fromSettings, seenIds }
}

export function toAlphabetSaved(state: AlphabetState): AlphabetSaved {
  return {
    ladderLength: state.ladderLength,
    startMode: state.startMode,
    timerSeconds: state.timerSeconds,
    strictMode: state.strictMode,
    seenIds: state.seenIds,
    estimatedRounds: state.estimatedRounds,
    sideRequestsEnabled: state.sideRequestsEnabled,
  }
}

export function createAlphabet(
  words: readonly AlphabetWord[],
  saved: Partial<AlphabetSaved> | null,
  teams: readonly PartyTeam[],
): AlphabetState {
  const known = new Set(words.map((word) => word.id))
  const ladderLength = isLadder(saved?.ladderLength) ? saved.ladderLength : 10
  let startMode = isStart(saved?.startMode) ? saved.startMode : 'random'
  if (ladderLength === 26) startMode = 'A'
  const roster = (teams.length >= 2 ? teams.slice(0, 4) : defaultTeams()).map((team, index) => {
    const color =
      normalizeHexColor(team.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    const avatar = normalizeTeamAvatar(team.avatar)
    const base: Team = {
      id: team.id,
      name: team.name.slice(0, 24),
      color,
      score: 0,
    }
    return avatar ? { ...base, avatar } : base
  })
  const estimatedRounds = validRounds(saved?.estimatedRounds) ?? DEFAULT_ESTIMATED_ROUNDS
  return {
    phase: 'SETUP',
    gameId: null,
    startedAt: null,
    turnEndsAt: null,
    teams: roster,
    activeTeamIndex: 0,
    ladderLength,
    startMode,
    timerSeconds: isTimer(saved?.timerSeconds) ? saved.timerSeconds : 60,
    strictMode: saved?.strictMode === true,
    seenIds: (saved?.seenIds ?? []).filter((id) => known.has(id)),
    slots: [],
    scoreAtTurnStart: 0,
    sweepBonus: 0,
    streak: 0,
    turnOutcomes: [],
    undo: null,
    turnNumber: 1,
    loopSerial: 0,
    roundStartIndex: 0,
    estimatedRounds,
    targetRounds: estimatedRounds,
    roundNumber: 1,
    turnBet: null,
    sideRequestsEnabled: saved?.sideRequestsEnabled !== false,
    turnSideRequest: null,
    usedSideRequestIds: [],
    completedTurns: [],
  }
}

export function reduceAlphabet(state: AlphabetState, action: AlphabetAction, ctx: AlphabetCtx): AlphabetState {
  switch (action.type) {
    case 'SYNC_TEAMS': {
      const merged = applyPartyTeams(state.teams, action.teams, state.activeTeamIndex)
      if (!merged) return state
      return { ...state, teams: merged.teams, activeTeamIndex: merged.activeTeamIndex }
    }
    case 'SET_LADDER': {
      if (state.phase !== 'SETUP' || !isLadder(action.length)) return state
      const timerSeconds = PRESET_TIMER[action.length]
      const startMode = action.length === 26 ? 'A' : state.startMode
      if (
        state.ladderLength === action.length &&
        state.timerSeconds === timerSeconds &&
        state.startMode === startMode
      ) {
        return state
      }
      return { ...state, ladderLength: action.length, timerSeconds, startMode }
    }
    case 'SET_START': {
      if (state.phase !== 'SETUP' || state.ladderLength === 26 || !isStart(action.mode)) return state
      if (state.startMode === action.mode) return state
      return { ...state, startMode: action.mode }
    }
    case 'SET_TIMER': {
      if (state.phase !== 'SETUP' || !isTimer(action.seconds) || action.seconds === state.timerSeconds) {
        return state
      }
      return { ...state, timerSeconds: action.seconds }
    }
    case 'SET_ESTIMATED_ROUNDS': {
      if (state.phase !== 'SETUP') return state
      const rounds = validRounds(action.rounds)
      if (rounds === null || rounds === state.estimatedRounds) return state
      return { ...state, estimatedRounds: rounds, targetRounds: rounds }
    }
    case 'SET_STRICT': {
      if (state.phase !== 'SETUP' || state.strictMode === action.on) return state
      return { ...state, strictMode: action.on }
    }
    case 'SET_SIDE_REQUESTS': {
      if (state.phase !== 'SETUP' || state.sideRequestsEnabled === action.on) return state
      return { ...state, sideRequestsEnabled: action.on }
    }
    case 'RESET_SEEN': {
      if (state.phase !== 'SETUP' || state.seenIds.length === 0) return state
      return { ...state, seenIds: [] }
    }
    case 'START_GAME': {
      if (state.phase !== 'SETUP' || !canStartAlphabet(state.teams)) return state
      const roundStartIndex = ladderStart(state.ladderLength, state.startMode, ctx.rand)
      const teams = state.teams.map((team) => ({ ...team, name: team.name.trim(), score: 0 }))
      const firstTeam = teams[0]
      const targetRounds = state.estimatedRounds
      return {
        ...state,
        gameId: crypto.randomUUID(),
        startedAt: (ctx.now ?? Date.now)(),
        turnEndsAt: null,
        teams,
        phase: 'CURTAIN',
        activeTeamIndex: 0,
        turnNumber: 1,
        roundNumber: 1,
        targetRounds,
        roundStartIndex,
        slots: buildLadder(roundStartIndex, state, ctx),
        scoreAtTurnStart: 0,
        turnBet: firstTeam
          ? maybeCreateAlphabetBetOffer(
              teams,
              firstTeam.id,
              1,
              targetRounds,
              [],
              state.timerSeconds,
              state.ladderLength,
              ctx.rand,
            )
          : null,
        sweepBonus: 0,
        streak: 0,
        turnOutcomes: [],
        undo: null,
        loopSerial: 0,
        turnSideRequest: null,
        usedSideRequestIds: [],
        completedTurns: [],
      }
    }
    case 'DECIDE_BET': {
      if (state.phase !== 'CURTAIN' || !state.turnBet) return state
      const status = action.accept ? 'accepted' : 'declined'
      if (state.turnBet.status === status) return state
      return {
        ...state,
        turnBet: { ...state.turnBet, status },
      }
    }
    case 'BEGIN_PLAYING': {
      if (state.phase !== 'CURTAIN') return state
      const current = state.slots.find((slot) => slot.status === 'current')
      if (!current) return state
      const now = (ctx.now ?? Date.now)()
      return {
        ...state,
        phase: 'PLAYING',
        turnEndsAt: now + state.timerSeconds * 1000,
        seenIds: reveal(state.seenIds, current.word.id),
        scoreAtTurnStart: activeTeam(state).score,
        turnBet:
          state.turnBet && state.turnBet.status === 'pending'
            ? { ...state.turnBet, status: 'declined' }
            : state.turnBet,
      }
    }
    case 'TRIGGER_SIDE_REQUEST': {
      if (
        state.phase !== 'PLAYING' ||
        !state.sideRequestsEnabled ||
        state.timerSeconds < MIN_SIDE_REQUEST_TIMER_SECONDS ||
        state.turnSideRequest !== null
      ) {
        return state
      }
      const team = activeTeam(state)
      const { offer, nextUsedIds } = createSideRequestOffer({
        gameType: 'alphabet',
        teams: state.teams,
        activeTeamId: team.id,
        completedTurns: state.completedTurns,
        timerSeconds: state.timerSeconds,
        ladderLength: state.ladderLength,
        usedPromptIds: state.usedSideRequestIds,
        rand: ctx.rand,
      })
      return {
        ...state,
        turnEndsAt: null,
        undo: null,
        usedSideRequestIds: nextUsedIds,
        turnSideRequest: {
          offer,
          status: 'offered',
          pausedRemainingMs: Math.max(1000, Math.round(action.remainingMs)),
          challengeEndsAt: null,
        },
      }
    }
    case 'ACCEPT_SIDE_REQUEST': {
      if (state.phase !== 'PLAYING' || state.turnSideRequest?.status !== 'offered') return state
      return {
        ...state,
        turnSideRequest: {
          ...state.turnSideRequest,
          status: 'active',
          challengeEndsAt: null,
        },
      }
    }
    case 'REFUSE_SIDE_REQUEST': {
      if (state.phase !== 'PLAYING' || state.turnSideRequest?.status !== 'offered') return state
      const now = (ctx.now ?? Date.now)()
      const resumeMs = Math.max(
        1000,
        state.turnSideRequest.pausedRemainingMs ?? Math.round(state.timerSeconds * 500),
      )
      return {
        ...state,
        turnEndsAt: now + resumeMs,
        turnSideRequest: {
          ...state.turnSideRequest,
          status: 'refused',
          pausedRemainingMs: null,
          challengeEndsAt: null,
        },
      }
    }
    case 'START_SIDE_REQUEST_TIMER': {
      if (state.phase !== 'PLAYING' || state.turnSideRequest?.status !== 'active') return state
      const now = (ctx.now ?? Date.now)()
      return {
        ...state,
        turnSideRequest: {
          ...state.turnSideRequest,
          challengeEndsAt: now + state.turnSideRequest.offer.seconds * 1000,
        },
      }
    }
    case 'RESET_SIDE_REQUEST_TIMER': {
      if (state.phase !== 'PLAYING' || state.turnSideRequest?.status !== 'active') return state
      return {
        ...state,
        turnSideRequest: {
          ...state.turnSideRequest,
          challengeEndsAt: null,
        },
      }
    }
    case 'COMPLETE_SIDE_REQUEST': {
      if (state.phase !== 'PLAYING' || state.turnSideRequest?.status !== 'active') return state
      const now = (ctx.now ?? Date.now)()
      const resumeMs = Math.max(
        1000,
        state.turnSideRequest.pausedRemainingMs ?? Math.round(state.timerSeconds * 500),
      )
      const nextSideRequest = {
        ...state.turnSideRequest,
        status: action.succeeded ? ('completed' as const) : ('failed' as const),
        pausedRemainingMs: null,
        challengeEndsAt: null,
      }
      const nextState = {
        ...state,
        turnEndsAt: now + resumeMs,
        turnSideRequest: nextSideRequest,
      }
      return {
        ...nextState,
        teams: scoredTeams(nextState, nextState.slots, nextState.turnOutcomes, nextState.sweepBonus),
      }
    }
    case 'RESOLVE': {
      if (state.phase !== 'PLAYING' || isSideRequestBlocking(state.turnSideRequest)) return state
      if (action.outcome === 'foul' && !state.strictMode) return state
      const index = state.slots.findIndex((slot) => slot.status === 'current')
      const team = state.teams[state.activeTeamIndex]
      if (index < 0 || !team) return state
      const undo = {
        slots: state.slots,
        seenIds: state.seenIds,
        score: team.score,
        sweepBonus: state.sweepBonus,
        streak: state.streak,
        turnOutcomes: state.turnOutcomes,
        loopSerial: state.loopSerial,
      }
      const nextStreak = action.outcome === 'got-it' ? state.streak + 1 : 0
      const turnOutcomes: AlphabetTurnOutcome[] = [
        ...state.turnOutcomes,
        { slotIndex: index, outcome: action.outcome },
      ]
      const moved = advanceSlots(state.slots, index, action.outcome)
      const current = moved.slots.find((slot) => slot.status === 'current')
      const seenIds = current ? reveal(state.seenIds, current.word.id) : state.seenIds
      const sweep = sweepBonusFor(moved.slots)
      const playing = moved.slots.some((slot) => slot.status === 'current')
      return {
        ...state,
        slots: moved.slots,
        seenIds,
        sweepBonus: sweep,
        streak: nextStreak,
        turnOutcomes,
        teams: playing
          ? scoredTeams(state, moved.slots, turnOutcomes, sweep)
          : settledAlphabetTeams(state, moved.slots, turnOutcomes, sweep),
        undo: playing ? undo : null,
        loopSerial: moved.looped ? state.loopSerial + 1 : state.loopSerial,
        phase: playing ? 'PLAYING' : 'RECAP',
        turnEndsAt: playing ? state.turnEndsAt : null,
      }
    }
    case 'UNDO': {
      if (state.phase !== 'PLAYING' || !state.undo || isSideRequestBlocking(state.turnSideRequest)) {
        return state
      }
      const snap = state.undo
      return {
        ...state,
        slots: snap.slots,
        seenIds: snap.seenIds,
        sweepBonus: snap.sweepBonus,
        streak: snap.streak,
        turnOutcomes: snap.turnOutcomes,
        loopSerial: snap.loopSerial,
        undo: null,
        teams: state.teams.map((team, index) =>
          index === state.activeTeamIndex ? { ...team, score: snap.score } : team,
        ),
      }
    }
    case 'TIME_UP': {
      if (state.phase !== 'PLAYING' || isSideRequestBlocking(state.turnSideRequest)) return state
      return {
        ...state,
        phase: 'RECAP',
        turnEndsAt: null,
        undo: null,
        teams: settledAlphabetTeams(state, state.slots, state.turnOutcomes, state.sweepBonus),
      }
    }
    case 'SKIP_TURN': {
      if (state.phase !== 'PLAYING' || state.teams.length === 0) return state
      return advanceToNextAlphabetTeam(state, ctx)
    }
    case 'TOGGLE_RECAP': {
      if (state.phase !== 'RECAP') return state
      const slot = state.slots[action.index]
      if (!slot) return state
      const prevStatus = slot.status
      const status = nextStatus(prevStatus, state.strictMode)
      if (status === prevStatus) return state
      const slots = state.slots.map((entry, index) => (index === action.index ? { ...entry, status } : entry))
      let turnOutcomes = state.turnOutcomes
      if (status === 'got-it' || status === 'passed' || status === 'foul') {
        if (prevStatus === 'current' || prevStatus === 'upcoming') {
          turnOutcomes = [...state.turnOutcomes, { slotIndex: action.index, outcome: status }]
        } else {
          let lastIdx = -1
          for (let i = state.turnOutcomes.length - 1; i >= 0; i -= 1) {
            if (state.turnOutcomes[i]?.slotIndex === action.index) {
              lastIdx = i
              break
            }
          }
          if (lastIdx >= 0) {
            turnOutcomes = state.turnOutcomes.map((entry, idx) =>
              idx === lastIdx ? { ...entry, outcome: status } : entry,
            )
          } else {
            turnOutcomes = [...state.turnOutcomes, { slotIndex: action.index, outcome: status }]
          }
        }
      }
      const sweep = sweepBonusFor(slots)
      const streak = alphabetCurrentStreak(turnOutcomes)
      return {
        ...state,
        slots,
        turnOutcomes,
        streak,
        sweepBonus: sweep,
        teams: settledAlphabetTeams(state, slots, turnOutcomes, sweep),
      }
    }
    case 'NEXT_TEAM': {
      if (state.phase !== 'RECAP' || state.teams.length === 0) return state
      return advanceToNextAlphabetTeam(state, ctx)
    }
    case 'EXTEND_ROUNDS': {
      if (state.phase !== 'RECAP' || state.teams.length === 0) return state
      const rawExtra = Number.isFinite(action.extraRounds) ? Math.round(action.extraRounds) : 0
      const extra = Math.max(1, Math.min(10, rawExtra))
      const nextTargetRounds = state.roundNumber + extra
      return advanceToNextAlphabetTeam(state, ctx, nextTargetRounds)
    }
    case 'END_GAME':
      return {
        ...state,
        phase: 'SETUP',
        gameId: null,
        startedAt: null,
        turnEndsAt: null,
        teams: state.teams.map((team) => ({ ...team, score: 0 })),
        activeTeamIndex: 0,
        slots: [],
        scoreAtTurnStart: 0,
        sweepBonus: 0,
        streak: 0,
        turnOutcomes: [],
        undo: null,
        turnNumber: 1,
        loopSerial: 0,
        roundStartIndex: 0,
        roundNumber: 1,
        targetRounds: state.estimatedRounds,
        turnBet: null,
        turnSideRequest: null,
        usedSideRequestIds: [],
        completedTurns: [],
      }
    case 'HYDRATE_SETUP': {
      if (state.phase === 'SETUP') {
        const teams =
          action.teams ??
          state.teams.map(({ id, name, color, avatar }) =>
            avatar ? { id, name, color, avatar } : { id, name, color },
          )
        return createAlphabet(ctx.words, action.saved, teams)
      }
      if (!action.teams) return state
      const merged = applyPartyTeams(state.teams, action.teams, state.activeTeamIndex)
      if (!merged) return state
      return { ...state, teams: merged.teams, activeTeamIndex: merged.activeTeamIndex }
    }
    case 'HYDRATE_IN_PROGRESS':
      return action.state
    default: {
      const unreachable: never = action
      return unreachable
    }
  }
}
