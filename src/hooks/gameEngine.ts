import {
  DEFAULT_ESTIMATED_ROUNDS,
  bestStreakFromOutcomes,
  computeAllInBetOffer,
  settleBetPoints,
  validRounds,
} from '../lib/allInBet.ts'
import {
  createStarterTeams,
  ensureBrowserStorageInitialized,
  loadKnownTeams,
  toPartyTeams,
} from '../lib/browserStorage.ts'
import { streakBonusFor, streakPointsFor } from '../lib/fireStreakConfig.ts'
import {
  MIN_SIDE_REQUEST_TIMER_SECONDS,
  createSideRequestOffer,
  isSideRequestBlocking,
  sideRequestBonusPoints,
  toSideRequestSummary,
} from '../lib/sideRequest.ts'
import { normalizeTeamAvatar } from '../lib/teamAvatars.ts'
import { DEFAULT_TEAM_COLORS, TEAM_COLOR_PRESETS, normalizeHexColor } from '../lib/teamTheme.ts'
import type { TurnBetState } from '../types/bet.ts'
import type {
  Action,
  Difficulty,
  GameState,
  Outcome,
  SavedSetup,
  PartyTeam,
  Team,
  TurnResultItem,
  UndoSnap,
  WordCard,
  WordPack,
} from '../types/game.ts'
import type { CharadesTurnRecord } from '../types/storage.ts'

export const STORAGE_KEY = 'act-guess-v1'

/** Distance past which a slow release counts. A flick can commit sooner. */
export const SWIPE_PX = 100
/** px/s. Higher than a toast flick so a slow release does not skip a scored word. */
export const FLICK_PX_PER_SEC = 700
export const FLICK_MIN_PX = 24
export const MIN_TIMER_SECONDS = 1
export const MAX_TIMER_SECONDS = 9999

const DEFAULT_NAMES = ['Crimson', 'Glacier', 'Gold', 'Pine']

function withOptionalAvatar<T extends { id: string; name: string; color: string }>(
  team: T,
  avatar: string | undefined,
): T & { avatar?: string } {
  return avatar ? { ...team, avatar } : team
}

function pickNextTeamColor(teams: readonly { color: string }[]): string {
  const used = new Set(
    teams
      .map((team) => normalizeHexColor(team.color))
      .filter((color): color is string => color !== null),
  )
  const fromDefaults = DEFAULT_TEAM_COLORS.find((color) => !used.has(color))
  if (fromDefaults) return fromDefaults
  const fromPresets = TEAM_COLOR_PRESETS.find((preset) => !used.has(preset.hex))
  if (fromPresets) return fromPresets.hex
  return DEFAULT_TEAM_COLORS[teams.length % DEFAULT_TEAM_COLORS.length] ?? DEFAULT_TEAM_COLORS[0]
}

function pickDefaultNameForColor(color: string, index: number): string {
  const defaultIdx = DEFAULT_TEAM_COLORS.indexOf(color as (typeof DEFAULT_TEAM_COLORS)[number])
  if (defaultIdx >= 0 && DEFAULT_NAMES[defaultIdx]) return DEFAULT_NAMES[defaultIdx]
  const preset = TEAM_COLOR_PRESETS.find((entry) => entry.hex === color)
  if (preset) return preset.name
  return DEFAULT_NAMES[index % DEFAULT_NAMES.length] ?? 'Team'
}

export interface EngineCtx {
  packs: readonly WordPack[]
  rand: () => number
  now?: () => number
}

export function points(outcome: Outcome, streak: number = 1): number {
  if (outcome === 'got-it') return streakPointsFor(streak)
  if (outcome === 'foul') return -1
  return 0
}

export function turnItemPoints(items: readonly Pick<TurnResultItem, 'outcome'>[]): number[] {
  let streak = 0
  return items.map((item) => {
    if (item.outcome === 'got-it') {
      streak += 1
      return streakPointsFor(streak)
    }
    streak = 0
    return points(item.outcome)
  })
}

export function turnPoints(items: readonly Pick<TurnResultItem, 'outcome'>[]): number {
  return turnItemPoints(items).reduce((sum, value) => sum + value, 0)
}

export function turnStreakBonus(items: readonly Pick<TurnResultItem, 'outcome'>[]): number {
  let streak = 0
  let bonus = 0
  for (const item of items) {
    if (item.outcome === 'got-it') {
      streak += 1
      bonus += streakBonusFor(streak)
    } else {
      streak = 0
    }
  }
  return bonus
}

export function turnBestStreak(items: readonly Pick<TurnResultItem, 'outcome'>[]): number {
  return bestStreakFromOutcomes(items)
}

export function buildCharadesTurnRecord(state: GameState): CharadesTurnRecord {
  const team = activeTeam(state)
  const rawPoints = turnPoints(state.turnItems)
  const bestStreak = turnBestStreak(state.turnItems)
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
    streakBonus: turnStreakBonus(state.turnItems),
    ...(summary && summary.accepted ? { bet: summary } : {}),
    ...(sideSummary ? { sideRequest: sideSummary } : {}),
    items: state.turnItems.map((item) => ({
      cardId: item.card.id,
      text: item.card.text,
      vi: item.card.vi,
      outcome: item.outcome,
    })),
  }
}

function maybeCreateCharadesBetOffer(
  teams: readonly Team[],
  activeTeamId: string,
  roundNumber: number,
  targetRounds: number,
  completedTurns: readonly CharadesTurnRecord[],
  timerSeconds: number,
  rand: () => number,
): TurnBetState | null {
  if (roundNumber !== targetRounds) return null
  return {
    offer: computeAllInBetOffer({
      gameType: 'charades',
      teams,
      activeTeamId,
      completedTurns,
      timerSeconds,
      rand,
    }),
    status: 'pending',
  }
}

export function chooseSwipe(offsetX: number, velocityX: number): 'got-it' | 'passed' | null {
  // A fast reversal beats a large offset, so dragging out and flicking back cancels.
  if (Math.abs(velocityX) > FLICK_PX_PER_SEC && Math.abs(offsetX) >= FLICK_MIN_PX) {
    return velocityX > 0 ? 'got-it' : 'passed'
  }
  if (offsetX > SWIPE_PX) return 'got-it'
  if (offsetX < -SWIPE_PX) return 'passed'
  return null
}

export function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const next = items.slice()
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rand() * (index + 1))
    const current = next[index]
    const other = next[swapIndex]
    if (current === undefined || other === undefined) continue
    next[index] = other
    next[swapIndex] = current
  }
  return next
}

export function cardsForPacks(packIds: readonly string[], packs: readonly WordPack[]): WordCard[] {
  const selected = new Set(packIds)
  return packs.flatMap((pack) => (selected.has(pack.id) ? pack.words : []))
}

export function unseenCount(
  packIds: readonly string[],
  seenIds: readonly string[],
  packs: readonly WordPack[],
): number {
  const seen = new Set(seenIds)
  return cardsForPacks(packIds, packs).filter((card) => !seen.has(card.id)).length
}

export function canStart(state: GameState, packs?: readonly WordPack[]): boolean {
  if (
    state.teams.length < 2 ||
    !state.teams.every((team) => team.name.trim().length > 0) ||
    state.selectedPackIds.length === 0
  ) {
    return false
  }
  if (packs) {
    return cardsForPacks(state.selectedPackIds, packs).length > 0
  }
  return true
}

export function activeTeam(state: { teams: readonly Team[]; activeTeamIndex: number }): Team {
  return (
    state.teams[state.activeTeamIndex] ??
    state.teams[0] ?? {
      id: 'team-fallback',
      name: 'Crimson',
      color: DEFAULT_TEAM_COLORS[0],
      score: 0,
    }
  )
}

export function loadPartyTeams(): PartyTeam[] {
  if (typeof localStorage !== 'undefined') {
    return toPartyTeams(loadKnownTeams())
  }
  return savedTeams(loadSaved()).map(({ id, name, color, avatar }) =>
    withOptionalAvatar({ id, name, color }, avatar),
  )
}

export function renamePartyTeam(teams: readonly PartyTeam[], teamId: string, name: string): PartyTeam[] {
  return updatePartyTeam(teams, teamId, { name })
}

export function updatePartyTeam(
  teams: readonly PartyTeam[],
  teamId: string,
  patch: { name?: string; color?: string; avatar?: string | null },
): PartyTeam[] {
  const current = teams.find((team) => team.id === teamId)
  if (!current) return teams as PartyTeam[]

  const nextName = patch.name !== undefined ? patch.name.slice(0, 24) : current.name
  const nextColor =
    patch.color !== undefined
      ? (normalizeHexColor(patch.color) ?? current.color)
      : current.color
  let nextAvatar = current.avatar
  if (patch.avatar === null) {
    nextAvatar = undefined
  } else if (patch.avatar !== undefined) {
    nextAvatar = normalizeTeamAvatar(patch.avatar)
  }

  if (
    nextName === current.name &&
    nextColor === current.color &&
    nextAvatar === current.avatar
  ) {
    return teams as PartyTeam[]
  }

  return teams.map((team) => {
    if (team.id !== teamId) return team
    return withOptionalAvatar({ id: team.id, name: nextName, color: nextColor }, nextAvatar)
  })
}

export function addPartyTeam(teams: readonly PartyTeam[]): PartyTeam[] {
  if (teams.length >= 4) return teams as PartyTeam[]
  const color = pickNextTeamColor(teams)
  return [
    ...teams,
    {
      id: `team-${crypto.randomUUID()}`,
      name: pickDefaultNameForColor(color, teams.length),
      color,
    },
  ]
}

export function removePartyTeam(teams: readonly PartyTeam[], teamId: string): PartyTeam[] {
  if (teams.length <= 2) return teams as PartyTeam[]
  const next = teams.filter((team) => team.id !== teamId)
  return next.length === teams.length ? (teams as PartyTeam[]) : next
}

export function reorderPartyTeams(
  teams: readonly PartyTeam[],
  fromIndex: number,
  toIndex: number,
): PartyTeam[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= teams.length ||
    toIndex >= teams.length
  ) {
    return teams as PartyTeam[]
  }
  const next = teams.slice()
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return teams as PartyTeam[]
  next.splice(toIndex, 0, moved)
  return next
}

/** Keeps each game's scores while the shared roster changes. Null means nothing to apply. */
export function applyPartyTeams(
  existing: readonly Team[],
  incoming: readonly PartyTeam[],
  activeTeamIndex: number,
): { teams: Team[]; activeTeamIndex: number } | null {
  if (incoming.length < 2 || incoming.length > 4) return null
  const previous = new Map(existing.map((team) => [team.id, team]))
  const activeId = existing[activeTeamIndex]?.id
  const teams: Team[] = []
  for (const [index, team] of incoming.entries()) {
    if (typeof team.id !== 'string' || team.id.length === 0 || typeof team.name !== 'string') return null
    const color =
      normalizeHexColor(team.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    if (!color) return null
    const avatar = normalizeTeamAvatar(team.avatar)
    const prior = previous.get(team.id)
    teams.push(
      withOptionalAvatar(
        {
          id: team.id,
          name: team.name.slice(0, 24),
          color,
          score: prior?.score ?? 0,
        },
        avatar,
      ),
    )
  }
  let nextIndex = activeId ? teams.findIndex((team) => team.id === activeId) : activeTeamIndex
  if (nextIndex < 0) nextIndex = Math.min(Math.max(activeTeamIndex, 0), teams.length - 1)
  const changed =
    nextIndex !== activeTeamIndex ||
    teams.length !== existing.length ||
    teams.some((team, index) => {
      const current = existing[index]
      return (
        current === undefined ||
        current.id !== team.id ||
        current.name !== team.name ||
        current.color !== team.color ||
        current.avatar !== team.avatar ||
        current.score !== team.score
      )
    })
  if (!changed) return null
  return { teams, activeTeamIndex: nextIndex }
}

export function toSaved(state: GameState): SavedSetup {
  return {
    teams: state.teams.map(({ id, name, color, avatar }) =>
      withOptionalAvatar({ id, name, color }, avatar),
    ),
    selectedPackIds: state.selectedPackIds,
    timerSeconds: state.timerSeconds,
    strictMode: state.strictMode,
    seenIds: state.seenIds,
    muted: state.muted,
    estimatedRounds: state.estimatedRounds,
    sideRequestsEnabled: state.sideRequestsEnabled,
  }
}

export function loadSaved(): Partial<SavedSetup> | null {
  if (typeof localStorage === 'undefined') return null
  ensureBrowserStorageInitialized()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as Partial<SavedSetup>
  } catch {
    return null
  }
}

function defaultTeams(): Team[] {
  if (typeof localStorage !== 'undefined') {
    return loadKnownTeams().map(({ id, name, color, avatar }) =>
      withOptionalAvatar({ id, name, color, score: 0 }, avatar),
    )
  }
  return createStarterTeams().map(({ id, name, color, avatar }) =>
    withOptionalAvatar({ id, name, color, score: 0 }, avatar),
  )
}

function defaultMuted(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function savedTeams(saved: Partial<SavedSetup> | null): Team[] {
  const incoming = saved?.teams
  if (!Array.isArray(incoming)) return defaultTeams()
  const cleaned = incoming.flatMap((team, index) => {
    if (!team || typeof team.id !== 'string' || typeof team.name !== 'string') return []
    const color =
      normalizeHexColor(team.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    if (!color) return []
    const avatar = normalizeTeamAvatar(team.avatar)
    return [withOptionalAvatar({ id: team.id, name: team.name.slice(0, 24), color, score: 0 }, avatar)]
  })
  if (cleaned.length < 2) return defaultTeams()
  return cleaned.slice(0, 4)
}

export function validTimer(value: unknown): number | null {
  const seconds = typeof value === 'number' ? Math.round(value) : Number.NaN
  if (!Number.isFinite(seconds) || seconds < MIN_TIMER_SECONDS || seconds > MAX_TIMER_SECONDS) return null
  return seconds
}

export function createGame(packs: readonly WordPack[], saved: Partial<SavedSetup> | null): GameState {
  const knownPacks = new Set(packs.map((pack) => pack.id))
  const wordIds = new Set(packs.flatMap((pack) => pack.words.map((word) => word.id)))
  let selectedPackIds = (saved?.selectedPackIds ?? []).filter((id) => knownPacks.has(id))
  if (selectedPackIds.length === 0) selectedPackIds = packs.map((pack) => pack.id)
  const timerSeconds = validTimer(saved?.timerSeconds) ?? 60
  const estimatedRounds = validRounds(saved?.estimatedRounds) ?? DEFAULT_ESTIMATED_ROUNDS
  return {
    phase: 'SETUP',
    gameId: null,
    startedAt: null,
    turnEndsAt: null,
    teams: savedTeams(saved),
    activeTeamIndex: 0,
    selectedPackIds,
    timerSeconds,
    strictMode: saved?.strictMode === true,
    seenIds: (saved?.seenIds ?? []).filter((id) => typeof id === 'string' && wordIds.has(id)),
    deck: [],
    teamDecks: {},
    turnItems: [],
    streak: 0,
    undo: null,
    muted: typeof saved?.muted === 'boolean' ? saved.muted : defaultMuted(),
    turnNumber: 1,
    estimatedRounds,
    targetRounds: estimatedRounds,
    roundNumber: 1,
    scoreAtTurnStart: 0,
    turnBet: null,
    sideRequestsEnabled: saved?.sideRequestsEnabled !== false,
    turnSideRequest: null,
    usedSideRequestIds: [],
    completedTurns: [],
  }
}

const DIFFICULTY_ORDER: readonly Difficulty[] = ['easy', 'medium', 'hard']

function otherTeamCardIds(
  teamDecks: Readonly<Record<string, WordCard[]>>,
  excludeTeamId: string,
): Set<string> {
  const held = new Set<string>()
  for (const [id, cards] of Object.entries(teamDecks)) {
    if (id === excludeTeamId) continue
    for (const card of cards) held.add(card.id)
  }
  return held
}

function drawPersonalDeck(
  cards: readonly WordCard[],
  teamDecks: Readonly<Record<string, WordCard[]>>,
  teamId: string,
  rand: () => number,
): WordCard[] {
  const held = otherTeamCardIds(teamDecks, teamId)
  const pool = cards.filter((card) => !held.has(card.id))
  return shuffle(pool.length > 0 ? pool : cards, rand)
}

export function allocateTeamDecks(
  cards: readonly WordCard[],
  seenIds: readonly string[],
  teams: readonly Pick<Team, 'id'>[],
  rand: () => number,
): { teamDecks: Record<string, WordCard[]>; seenIds: string[] } {
  const teamDecks: Record<string, WordCard[]> = {}
  for (const team of teams) teamDecks[team.id] = []
  if (teams.length === 0 || cards.length === 0) {
    return { teamDecks, seenIds: [...seenIds] }
  }

  const selectedIds = new Set(cards.map((card) => card.id))
  const clearedSeenIds = seenIds.filter((id) => !selectedIds.has(id))

  if (cards.length < teams.length) {
    for (const team of teams) {
      teamDecks[team.id] = shuffle(cards, rand)
    }
    return { teamDecks, seenIds: clearedSeenIds }
  }

  const seen = new Set(seenIds)
  const unseen = cards.filter((card) => !seen.has(card.id))
  const useUnseen = unseen.length >= teams.length
  const pool = useUnseen ? unseen : cards
  const nextSeenIds = useUnseen ? [...seenIds] : clearedSeenIds

  const packOrder: string[] = []
  const byStratum = new Map<string, WordCard[]>()
  for (const card of pool) {
    if (!packOrder.includes(card.packId)) packOrder.push(card.packId)
    const key = `${card.packId}\0${card.difficulty}`
    const list = byStratum.get(key)
    if (list) list.push(card)
    else byStratum.set(key, [card])
  }

  const stratified: WordCard[] = []
  for (const packId of packOrder) {
    for (const difficulty of DIFFICULTY_ORDER) {
      const bucket = byStratum.get(`${packId}\0${difficulty}`)
      if (bucket && bucket.length > 0) {
        stratified.push(...shuffle(bucket, rand))
      }
    }
  }

  const perTeam = Math.floor(stratified.length / teams.length)
  const totalToDeal = perTeam * teams.length
  const buckets = teams.map(() => [] as WordCard[])
  for (let index = 0; index < totalToDeal; index += 1) {
    const card = stratified[index]
    const bucket = buckets[index % teams.length]
    if (card && bucket) bucket.push(card)
  }

  for (let index = 0; index < teams.length; index += 1) {
    const team = teams[index]
    const bucket = buckets[index]
    if (team && bucket) {
      teamDecks[team.id] = shuffle(bucket, rand)
    }
  }

  return { teamDecks, seenIds: nextSeenIds }
}

export function teamDeckCount(
  state: Pick<GameState, 'teams' | 'activeTeamIndex' | 'deck' | 'teamDecks'>,
  teamId: string,
): number {
  const current = activeTeam(state)
  if (teamId === current.id) return state.deck.length
  return state.teamDecks[teamId]?.length ?? 0
}

function scoreTeams(state: GameState, score: number): Team[] {
  return state.teams.map((team, index) =>
    index === state.activeTeamIndex ? { ...team, score } : team,
  )
}

function syncTeamDecks(
  state: GameState,
  teams: readonly Team[],
  nextActiveIndex: number,
): { teamDecks: Record<string, WordCard[]>; deck: WordCard[] } {
  const prevActive = activeTeam(state)
  const teamDecks: Record<string, WordCard[]> = {}
  for (const team of teams) {
    teamDecks[team.id] =
      team.id === prevActive.id ? state.deck : (state.teamDecks[team.id] ?? [])
  }
  const nextActive = teams[nextActiveIndex]
  return {
    teamDecks,
    deck: nextActive ? (teamDecks[nextActive.id] ?? []) : state.deck,
  }
}

function settleActiveCharadesTeams(state: GameState): Team[] {
  const rawPoints = turnPoints(state.turnItems)
  const bestStreak = turnBestStreak(state.turnItems)
  const { finalPoints } = settleBetPoints(rawPoints, state.turnBet, bestStreak)
  const sideBonus = sideRequestBonusPoints(state.turnSideRequest)
  return scoreTeams(state, state.scoreAtTurnStart + finalPoints + sideBonus)
}

function advanceToNextTeam(
  state: GameState,
  deck: WordCard[],
  ctx: EngineCtx,
  targetRoundsOverride?: number,
): GameState {
  const settledTeams = settleActiveCharadesTeams(state)
  const current = activeTeam({ teams: settledTeams, activeTeamIndex: state.activeTeamIndex })
  const completedTurns = [...state.completedTurns, buildCharadesTurnRecord(state)]
  const nextTeamIndex = (state.activeTeamIndex + 1) % settledTeams.length
  const nextTeam = settledTeams[nextTeamIndex]
  const nextRoundNumber = nextTeamIndex === 0 ? state.roundNumber + 1 : state.roundNumber
  const nextTargetRounds = targetRoundsOverride ?? state.targetRounds
  const teamDecks: Record<string, WordCard[]> = {
    ...state.teamDecks,
    [current.id]: deck,
  }
  const nextDeck = nextTeam ? (teamDecks[nextTeam.id] ?? []) : []
  return {
    ...state,
    phase: 'CURTAIN',
    turnEndsAt: null,
    teams: settledTeams,
    deck: nextDeck,
    teamDecks,
    activeTeamIndex: nextTeamIndex,
    turnNumber: state.turnNumber + 1,
    roundNumber: nextRoundNumber,
    targetRounds: nextTargetRounds,
    scoreAtTurnStart: nextTeam?.score ?? 0,
    turnBet: nextTeam
      ? maybeCreateCharadesBetOffer(
          settledTeams,
          nextTeam.id,
          nextRoundNumber,
          nextTargetRounds,
          completedTurns,
          state.timerSeconds,
          ctx.rand,
        )
      : null,
    turnItems: [],
    streak: 0,
    undo: null,
    turnSideRequest: null,
    completedTurns,
  }
}

export function reduce(state: GameState, action: Action, ctx: EngineCtx): GameState {
  switch (action.type) {
    case 'SET_TEAM_NAME': {
      if (state.phase !== 'SETUP') return state
      const name = action.name.slice(0, 24)
      const current = state.teams.find((team) => team.id === action.teamId)
      if (!current || current.name === name) return state
      return {
        ...state,
        teams: state.teams.map((team) => (team.id === action.teamId ? { ...team, name } : team)),
      }
    }
    case 'ADD_TEAM': {
      if (state.phase !== 'SETUP' || state.teams.length >= 4) return state
      const color = pickNextTeamColor(state.teams)
      const team: Team = {
        id: `team-${crypto.randomUUID()}`,
        name: pickDefaultNameForColor(color, state.teams.length),
        color,
        score: 0,
      }
      return { ...state, teams: [...state.teams, team] }
    }
    case 'REMOVE_TEAM': {
      if (state.phase !== 'SETUP' || state.teams.length <= 2) return state
      const teams = state.teams.filter((team) => team.id !== action.teamId)
      if (teams.length === state.teams.length) return state
      return { ...state, teams }
    }
    case 'SYNC_TEAMS': {
      const merged = applyPartyTeams(state.teams, action.teams, state.activeTeamIndex)
      if (!merged) return state
      if (state.phase === 'SETUP') {
        return { ...state, teams: merged.teams, activeTeamIndex: merged.activeTeamIndex }
      }
      const synced = syncTeamDecks(state, merged.teams, merged.activeTeamIndex)
      return {
        ...state,
        teams: merged.teams,
        activeTeamIndex: merged.activeTeamIndex,
        teamDecks: synced.teamDecks,
        deck: synced.deck,
      }
    }
    case 'TOGGLE_PACK': {
      if (state.phase !== 'SETUP') return state
      if (!ctx.packs.some((pack) => pack.id === action.packId)) return state
      const has = state.selectedPackIds.includes(action.packId)
      return {
        ...state,
        selectedPackIds: has
          ? state.selectedPackIds.filter((id) => id !== action.packId)
          : [...state.selectedPackIds, action.packId],
      }
    }
    case 'SELECT_PACKS': {
      if (state.phase !== 'SETUP') return state
      const valid = new Set(ctx.packs.map((pack) => pack.id))
      const additions = action.packIds.filter(
        (id) => valid.has(id) && !state.selectedPackIds.includes(id),
      )
      if (additions.length === 0) return state
      return { ...state, selectedPackIds: [...state.selectedPackIds, ...additions] }
    }
    case 'DESELECT_PACK': {
      if (state.phase !== 'SETUP') return state
      if (!state.selectedPackIds.includes(action.packId)) return state
      return {
        ...state,
        selectedPackIds: state.selectedPackIds.filter((id) => id !== action.packId),
      }
    }
    case 'MIX_ALL': {
      if (state.phase !== 'SETUP') return state
      const selectedPackIds = ctx.packs.map((pack) => pack.id)
      const same =
        selectedPackIds.length === state.selectedPackIds.length &&
        selectedPackIds.every((id) => state.selectedPackIds.includes(id))
      if (same) return state
      return { ...state, selectedPackIds }
    }
    case 'SET_TIMER': {
      if (state.phase !== 'SETUP') return state
      const seconds = validTimer(action.seconds)
      if (seconds === null || seconds === state.timerSeconds) return state
      return { ...state, timerSeconds: seconds }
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
    case 'SET_MUTED': {
      if (state.muted === action.muted) return state
      return { ...state, muted: action.muted }
    }
    case 'START_GAME': {
      if (state.phase !== 'SETUP' || !canStart(state, ctx.packs)) return state
      const teams = state.teams.map((team) => ({ ...team, name: team.name.trim(), score: 0 }))
      const drawn = allocateTeamDecks(
        cardsForPacks(state.selectedPackIds, ctx.packs),
        state.seenIds,
        teams,
        ctx.rand,
      )
      const firstTeam = teams[0]
      const targetRounds = state.estimatedRounds
      return {
        ...state,
        gameId: crypto.randomUUID(),
        startedAt: (ctx.now ?? Date.now)(),
        turnEndsAt: null,
        teams,
        seenIds: drawn.seenIds,
        teamDecks: drawn.teamDecks,
        deck: firstTeam ? (drawn.teamDecks[firstTeam.id] ?? []) : [],
        phase: 'CURTAIN',
        activeTeamIndex: 0,
        turnNumber: 1,
        roundNumber: 1,
        targetRounds,
        scoreAtTurnStart: 0,
        turnBet: firstTeam
          ? maybeCreateCharadesBetOffer(
              teams,
              firstTeam.id,
              1,
              targetRounds,
              [],
              state.timerSeconds,
              ctx.rand,
            )
          : null,
        turnItems: [],
        streak: 0,
        undo: null,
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
      const team = activeTeam(state)
      let deck = state.deck
      let teamDecks = state.teamDecks
      if (deck.length === 0) {
        const pool = cardsForPacks(state.selectedPackIds, ctx.packs)
        deck = drawPersonalDeck(pool, teamDecks, team.id, ctx.rand)
        teamDecks = { ...teamDecks, [team.id]: deck }
      }
      if (deck.length === 0) return state
      const now = (ctx.now ?? Date.now)()
      return {
        ...state,
        phase: 'PLAYING',
        turnEndsAt: now + state.timerSeconds * 1000,
        deck,
        teamDecks,
        scoreAtTurnStart: team.score,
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
        gameType: 'charades',
        teams: state.teams,
        activeTeamId: team.id,
        completedTurns: state.completedTurns,
        timerSeconds: state.timerSeconds,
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
      const nextScore =
        state.scoreAtTurnStart + turnPoints(state.turnItems) + sideRequestBonusPoints(nextSideRequest)
      return {
        ...state,
        turnEndsAt: now + resumeMs,
        turnSideRequest: nextSideRequest,
        teams: scoreTeams(state, nextScore),
      }
    }
    case 'RESOLVE': {
      if (state.phase !== 'PLAYING' || isSideRequestBlocking(state.turnSideRequest)) return state
      if (action.outcome === 'foul' && !state.strictMode) return state
      const card = state.deck[0]
      const team = state.teams[state.activeTeamIndex]
      if (!card || !team) return state
      const undo: UndoSnap = {
        deck: state.deck,
        seenIds: state.seenIds,
        score: team.score,
        streak: state.streak,
        turnItems: state.turnItems,
      }
      let deck = state.deck.slice(1)
      let seenIds = state.seenIds.includes(card.id) ? state.seenIds : [...state.seenIds, card.id]
      if (deck.length === 0) {
        const pool = cardsForPacks(state.selectedPackIds, ctx.packs)
        const selected = new Set(pool.map((entry) => entry.id))
        const held = otherTeamCardIds(state.teamDecks, team.id)
        const available = pool.filter((entry) => entry.id !== card.id && !held.has(entry.id))
        const fallback = pool.filter((entry) => entry.id !== card.id)
        const rest = shuffle(available.length > 0 ? available : fallback, ctx.rand)
        deck = rest.length > 0 ? [...rest, card] : [card]
        seenIds = state.seenIds.filter((id) => !selected.has(id))
      }
      const nextStreak = action.outcome === 'got-it' ? state.streak + 1 : 0
      const earned = action.outcome === 'got-it' ? streakPointsFor(nextStreak) : points(action.outcome)
      return {
        ...state,
        deck,
        teamDecks: { ...state.teamDecks, [team.id]: deck },
        seenIds,
        undo,
        streak: nextStreak,
        turnItems: [...state.turnItems, { card, outcome: action.outcome }],
        teams: state.teams.map((entry, index) =>
          index === state.activeTeamIndex
            ? { ...entry, score: entry.score + earned }
            : entry,
        ),
      }
    }
    case 'UNDO': {
      if (state.phase !== 'PLAYING' || !state.undo || isSideRequestBlocking(state.turnSideRequest)) {
        return state
      }
      const snap = state.undo
      const team = activeTeam(state)
      return {
        ...state,
        deck: snap.deck,
        teamDecks: { ...state.teamDecks, [team.id]: snap.deck },
        seenIds: snap.seenIds,
        streak: snap.streak,
        turnItems: snap.turnItems,
        undo: null,
        teams: scoreTeams(state, snap.score),
      }
    }
    case 'TIME_UP': {
      if (state.phase !== 'PLAYING' || isSideRequestBlocking(state.turnSideRequest)) return state
      const current = state.deck[0]
      const team = activeTeam(state)
      // Park the unplayed card at the bottom so the next actor does not open on it.
      const deck = current ? [...state.deck.slice(1), current] : state.deck
      return {
        ...state,
        phase: 'RECAP',
        turnEndsAt: null,
        undo: null,
        deck,
        teamDecks: { ...state.teamDecks, [team.id]: deck },
        teams: settleActiveCharadesTeams(state),
      }
    }
    case 'SKIP_TURN': {
      if (state.phase !== 'PLAYING') return state
      const current = state.deck[0]
      const deck = current ? [...state.deck.slice(1), current] : state.deck
      return advanceToNextTeam(state, deck, ctx)
    }
    case 'TOGGLE_RECAP': {
      if (state.phase !== 'RECAP') return state
      const item = state.turnItems[action.index]
      if (!item) return state
      const cycle: Outcome[] = state.strictMode
        ? ['got-it', 'passed', 'foul']
        : ['got-it', 'passed']
      const currentIndex = Math.max(0, cycle.indexOf(item.outcome))
      const next = cycle[(currentIndex + 1) % cycle.length]
      if (!next || next === item.outcome) return state
      const nextTurnItems = state.turnItems.map((entry, index) =>
        index === action.index ? { ...entry, outcome: next } : entry,
      )
      const rawPoints = turnPoints(nextTurnItems)
      const bestStreak = turnBestStreak(nextTurnItems)
      const { finalPoints } = settleBetPoints(rawPoints, state.turnBet, bestStreak)
      const sideBonus = sideRequestBonusPoints(state.turnSideRequest)
      return {
        ...state,
        turnItems: nextTurnItems,
        teams: scoreTeams(state, state.scoreAtTurnStart + finalPoints + sideBonus),
      }
    }
    case 'NEXT_TEAM': {
      if (state.phase !== 'RECAP') return state
      return advanceToNextTeam(state, state.deck, ctx)
    }
    case 'EXTEND_ROUNDS': {
      if (state.phase !== 'RECAP') return state
      const rawExtra = Number.isFinite(action.extraRounds) ? Math.round(action.extraRounds) : 0
      const extra = Math.max(1, Math.min(10, rawExtra))
      const nextTargetRounds = state.roundNumber + extra
      return advanceToNextTeam(state, state.deck, ctx, nextTargetRounds)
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
        deck: [],
        teamDecks: {},
        turnItems: [],
        streak: 0,
        undo: null,
        turnNumber: 1,
        roundNumber: 1,
        targetRounds: state.estimatedRounds,
        scoreAtTurnStart: 0,
        turnBet: null,
        turnSideRequest: null,
        usedSideRequestIds: [],
        completedTurns: [],
      }
    case 'HYDRATE_SETUP': {
      if (state.phase === 'SETUP') return createGame(ctx.packs, action.saved)
      const incomingTeams = action.saved.teams
      const merged = Array.isArray(incomingTeams)
        ? applyPartyTeams(state.teams, incomingTeams, state.activeTeamIndex)
        : null
      const muted = typeof action.saved.muted === 'boolean' ? action.saved.muted : state.muted
      if (!merged && muted === state.muted) return state
      if (!merged) return { ...state, muted }
      const synced = syncTeamDecks(state, merged.teams, merged.activeTeamIndex)
      return {
        ...state,
        teams: merged.teams,
        activeTeamIndex: merged.activeTeamIndex,
        teamDecks: synced.teamDecks,
        deck: synced.deck,
        muted,
      }
    }
    case 'HYDRATE_IN_PROGRESS':
      return { ...action.state, muted: state.muted }
    default: {
      const unreachable: never = action
      return unreachable
    }
  }
}
