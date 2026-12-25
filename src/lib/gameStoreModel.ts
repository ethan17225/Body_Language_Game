import { buildAlphabetTurnRecord } from '../hooks/alphabetEngine.ts'
import { buildCharadesTurnRecord, validTimer } from '../hooks/gameEngine.ts'
import { normalizeTeamAvatar } from './teamAvatars.ts'
import { DEFAULT_TEAM_COLORS, normalizeHexColor } from './teamTheme.ts'
import type {
  AlphabetLetterStatus,
  AlphabetSettings,
  AlphabetState,
  AlphabetTurnOutcome,
  AlphabetTurnSlot,
  AlphabetWord,
} from '../types/alphabet.ts'
import type {
  GamePhase,
  GameState,
  Outcome,
  PartyTeam,
  Team,
  TurnResultItem,
  WordCard,
  WordPack,
} from '../types/game.ts'
import type {
  AlphabetHistorySettings,
  AlphabetTurnRecord,
  CharadesHistorySettings,
  CharadesTurnRecord,
  GameHistoryEntry,
  InProgressAlphabetDoc,
  InProgressCharadesDoc,
  TeamsDoc,
  TurnRecord,
} from '../types/storage.ts'

export const CHARADES_IN_PROGRESS_KEY = 'act-guess-in-progress-v1'
export const ALPHABET_IN_PROGRESS_KEY = 'alphabet-dash-in-progress-v1'
export const HISTORY_CACHE_KEY = 'party-game-history-v1'

const OUTCOMES = new Set<Outcome>(['got-it', 'passed', 'foul'])
const ALPHABET_STATUSES = new Set<AlphabetLetterStatus>([
  'upcoming',
  'current',
  'got-it',
  'passed',
  'foul',
])
const LADDERS = new Set<AlphabetSettings['ladderLength']>([7, 10, 26])
const ALPHABET_TIMERS = new Set<AlphabetSettings['timerSeconds']>([45, 60, 90, 120])
const ACTIVE_PHASES = new Set<Exclude<GamePhase, 'SETUP'>>(['CURTAIN', 'PLAYING', 'RECAP'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function withAvatar<T extends { id: string; name: string; color: string }>(
  team: T,
  avatar: string | undefined,
): T & { avatar?: string } {
  return avatar ? { ...team, avatar } : team
}

function parsePartyTeams(raw: unknown): PartyTeam[] | null {
  if (!Array.isArray(raw)) return null
  const out: PartyTeam[] = []
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || item.id.length === 0) return null
    if (typeof item.name !== 'string') return null
    if (typeof item.color !== 'string' || item.color.length === 0) return null
    const color =
      normalizeHexColor(item.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    const avatar = normalizeTeamAvatar(item.avatar)
    out.push(withAvatar({ id: item.id, name: item.name.slice(0, 24), color }, avatar))
  }
  if (out.length < 2 || out.length > 4) return null
  return out
}

function parseTeams(raw: unknown): Team[] | null {
  if (!Array.isArray(raw)) return null
  const out: Team[] = []
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || item.id.length === 0) return null
    if (typeof item.name !== 'string') return null
    if (typeof item.color !== 'string' || item.color.length === 0) return null
    if (!isFiniteNumber(item.score)) return null
    const color =
      normalizeHexColor(item.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    const avatar = normalizeTeamAvatar(item.avatar)
    out.push(withAvatar({ id: item.id, name: item.name.slice(0, 24), color, score: item.score }, avatar))
  }
  if (out.length < 2 || out.length > 4) return null
  return out
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is string => typeof item === 'string')
}

function parseCharadesTurnRecord(raw: unknown): CharadesTurnRecord | null {
  if (!isRecord(raw)) return null
  if (
    !isFiniteNumber(raw.turnNumber) ||
    typeof raw.teamId !== 'string' ||
    typeof raw.teamName !== 'string' ||
    typeof raw.teamColor !== 'string' ||
    !isFiniteNumber(raw.points) ||
    !Array.isArray(raw.items)
  ) {
    return null
  }
  const items: CharadesTurnRecord['items'] = []
  for (const item of raw.items) {
    if (!isRecord(item)) continue
    if (
      typeof item.cardId !== 'string' ||
      typeof item.text !== 'string' ||
      typeof item.vi !== 'string' ||
      typeof item.outcome !== 'string' ||
      !OUTCOMES.has(item.outcome as Outcome)
    ) {
      continue
    }
    items.push({
      cardId: item.cardId,
      text: item.text,
      vi: item.vi,
      outcome: item.outcome as Outcome,
    })
  }
  return {
    turnNumber: raw.turnNumber,
    teamId: raw.teamId,
    teamName: raw.teamName,
    teamColor: raw.teamColor,
    points: raw.points,
    streakBonus: isFiniteNumber(raw.streakBonus) && raw.streakBonus >= 0 ? raw.streakBonus : 0,
    items,
  }
}

function parseAlphabetTurnRecord(raw: unknown): AlphabetTurnRecord | null {
  if (!isRecord(raw)) return null
  if (
    !isFiniteNumber(raw.turnNumber) ||
    typeof raw.teamId !== 'string' ||
    typeof raw.teamName !== 'string' ||
    typeof raw.teamColor !== 'string' ||
    !isFiniteNumber(raw.points) ||
    !isFiniteNumber(raw.solved) ||
    (raw.sweepBonus !== 0 && raw.sweepBonus !== 3) ||
    !isFiniteNumber(raw.ladderLength) ||
    !Array.isArray(raw.slots)
  ) {
    return null
  }
  const slots: AlphabetTurnRecord['slots'] = []
  for (const slot of raw.slots) {
    if (!isRecord(slot)) continue
    if (
      typeof slot.letter !== 'string' ||
      typeof slot.wordId !== 'string' ||
      typeof slot.word !== 'string' ||
      typeof slot.category !== 'string' ||
      typeof slot.status !== 'string' ||
      !ALPHABET_STATUSES.has(slot.status as AlphabetLetterStatus)
    ) {
      continue
    }
    slots.push({
      letter: slot.letter,
      wordId: slot.wordId,
      word: slot.word,
      category: slot.category,
      status: slot.status as AlphabetLetterStatus,
    })
  }
  return {
    turnNumber: raw.turnNumber,
    teamId: raw.teamId,
    teamName: raw.teamName,
    teamColor: raw.teamColor,
    points: raw.points,
    solved: raw.solved,
    streakBonus: isFiniteNumber(raw.streakBonus) && raw.streakBonus >= 0 ? raw.streakBonus : 0,
    sweepBonus: raw.sweepBonus,
    ladderLength: raw.ladderLength,
    slots,
  }
}

function parseAlphabetSlots(raw: unknown, wordById: ReadonlyMap<string, AlphabetWord>): AlphabetTurnSlot[] {
  if (!Array.isArray(raw)) return []
  const slots: AlphabetTurnSlot[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (
      typeof item.letter !== 'string' ||
      typeof item.status !== 'string' ||
      !ALPHABET_STATUSES.has(item.status as AlphabetLetterStatus) ||
      !isRecord(item.word)
    ) {
      continue
    }
    const wordId = typeof item.word.id === 'string' ? item.word.id : ''
    const canonical = wordById.get(wordId)
    if (canonical) {
      slots.push({
        letter: item.letter,
        word: canonical,
        status: item.status as AlphabetLetterStatus,
      })
      continue
    }
    if (
      typeof item.word.id === 'string' &&
      typeof item.word.letter === 'string' &&
      typeof item.word.word === 'string' &&
      typeof item.word.category === 'string' &&
      (item.word.difficulty === 'easy' ||
        item.word.difficulty === 'medium' ||
        item.word.difficulty === 'hard')
    ) {
      slots.push({
        letter: item.letter,
        word: {
          id: item.word.id,
          letter: item.word.letter,
          word: item.word.word,
          category: item.word.category,
          difficulty: item.word.difficulty,
        },
        status: item.status as AlphabetLetterStatus,
      })
    }
  }
  return slots
}

function computeWinnerTeamIds(teams: readonly Team[]): string[] {
  if (teams.length === 0) return []
  const maxScore = Math.max(...teams.map((team) => team.score))
  return teams.filter((team) => team.score === maxScore).map((team) => team.id)
}

export function serializeTeamsDoc(
  charades: GameState,
  alphabet: AlphabetState,
  updatedAt: number = Date.now(),
): TeamsDoc {
  return {
    teams: charades.teams.map(({ id, name, color, avatar }) =>
      withAvatar({ id, name, color }, normalizeTeamAvatar(avatar)),
    ),
    muted: charades.muted,
    charadesSettings: {
      selectedPackIds: [...charades.selectedPackIds],
      timerSeconds: charades.timerSeconds,
      strictMode: charades.strictMode,
      seenIds: [...charades.seenIds],
    },
    alphabetSettings: {
      ladderLength: alphabet.ladderLength,
      startMode: alphabet.startMode,
      timerSeconds: alphabet.timerSeconds,
      strictMode: alphabet.strictMode,
      seenIds: [...alphabet.seenIds],
    },
    updatedAt,
  }
}

export function teamsDocSignature(doc: TeamsDoc): string {
  return JSON.stringify({
    teams: doc.teams,
    muted: doc.muted,
    charadesSettings: doc.charadesSettings,
    alphabetSettings: doc.alphabetSettings,
  })
}

export function parseTeamsDoc(raw: unknown): TeamsDoc | null {
  if (!isRecord(raw)) return null
  const teams = parsePartyTeams(raw.teams)
  if (!teams) return null
  const charadesRaw = isRecord(raw.charadesSettings) ? raw.charadesSettings : {}
  const alphabetRaw = isRecord(raw.alphabetSettings) ? raw.alphabetSettings : {}
  const timerSeconds = validTimer(charadesRaw.timerSeconds) ?? 60
  const ladderLength = LADDERS.has(alphabetRaw.ladderLength as AlphabetSettings['ladderLength'])
    ? (alphabetRaw.ladderLength as AlphabetSettings['ladderLength'])
    : 10
  const startMode: AlphabetSettings['startMode'] =
    ladderLength === 26 || alphabetRaw.startMode === 'A' ? 'A' : 'random'
  const alphabetTimer = ALPHABET_TIMERS.has(alphabetRaw.timerSeconds as AlphabetSettings['timerSeconds'])
    ? (alphabetRaw.timerSeconds as AlphabetSettings['timerSeconds'])
    : 60

  return {
    teams,
    muted: typeof raw.muted === 'boolean' ? raw.muted : false,
    charadesSettings: {
      selectedPackIds: parseStringArray(charadesRaw.selectedPackIds),
      timerSeconds,
      strictMode: charadesRaw.strictMode === true,
      seenIds: parseStringArray(charadesRaw.seenIds),
    },
    alphabetSettings: {
      ladderLength,
      startMode,
      timerSeconds: alphabetTimer,
      strictMode: alphabetRaw.strictMode === true,
      seenIds: parseStringArray(alphabetRaw.seenIds),
    },
    updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : 0,
  }
}

export function serializeCharadesInProgress(
  state: GameState,
  updatedAt: number = Date.now(),
): InProgressCharadesDoc | null {
  if (state.phase === 'SETUP') return null
  return {
    gameId: state.gameId ?? `charades-${state.startedAt ?? updatedAt}`,
    gameType: 'charades',
    phase: state.phase,
    startedAt: state.startedAt ?? updatedAt,
    updatedAt,
    turnEndsAt: state.turnEndsAt,
    teams: state.teams.map(({ id, name, color, avatar, score }) =>
      withAvatar({ id, name, color, score }, normalizeTeamAvatar(avatar)),
    ),
    activeTeamIndex: state.activeTeamIndex,
    selectedPackIds: [...state.selectedPackIds],
    timerSeconds: state.timerSeconds,
    strictMode: state.strictMode,
    seenIds: [...state.seenIds],
    deckIds: state.deck.map((card) => card.id),
    turnItems: state.turnItems.map((item) => ({ cardId: item.card.id, outcome: item.outcome })),
    streak: state.streak,
    turnNumber: state.turnNumber,
    completedTurns: state.completedTurns.map((turn) => ({
      turnNumber: turn.turnNumber,
      teamId: turn.teamId,
      teamName: turn.teamName,
      teamColor: turn.teamColor,
      points: turn.points,
      streakBonus: turn.streakBonus ?? 0,
      items: turn.items.map((item) => ({
        cardId: item.cardId,
        text: item.text,
        vi: item.vi,
        outcome: item.outcome,
      })),
    })),
  }
}

export function inProgressCharadesSignature(doc: InProgressCharadesDoc): string {
  return JSON.stringify({
    gameId: doc.gameId,
    gameType: doc.gameType,
    phase: doc.phase,
    startedAt: doc.startedAt,
    turnEndsAt: doc.turnEndsAt,
    teams: doc.teams,
    activeTeamIndex: doc.activeTeamIndex,
    selectedPackIds: doc.selectedPackIds,
    timerSeconds: doc.timerSeconds,
    strictMode: doc.strictMode,
    seenIds: doc.seenIds,
    deckIds: doc.deckIds,
    turnItems: doc.turnItems,
    streak: doc.streak,
    turnNumber: doc.turnNumber,
    completedTurns: doc.completedTurns,
  })
}

export function hydrateCharadesInProgress(
  raw: unknown,
  packs: readonly WordPack[],
  muted: boolean,
  now: number = Date.now(),
): GameState | null {
  if (!isRecord(raw)) return null
  if (raw.gameType !== 'charades') return null
  if (typeof raw.phase !== 'string' || !ACTIVE_PHASES.has(raw.phase as Exclude<GamePhase, 'SETUP'>)) {
    return null
  }
  const teams = parseTeams(raw.teams)
  if (!teams) return null

  const knownPacks = new Set(packs.map((pack) => pack.id))
  const cardById = new Map<string, WordCard>()
  for (const pack of packs) {
    for (const card of pack.words) {
      cardById.set(card.id, card)
    }
  }

  let selectedPackIds = parseStringArray(raw.selectedPackIds).filter((id) => knownPacks.has(id))
  if (selectedPackIds.length === 0) selectedPackIds = packs.map((pack) => pack.id)
  const timerSeconds = validTimer(raw.timerSeconds) ?? 60
  const seenIds = parseStringArray(raw.seenIds).filter((id) => cardById.has(id))

  let deck: WordCard[] = []
  for (const id of parseStringArray(raw.deckIds)) {
    const card = cardById.get(id)
    if (card) deck.push(card)
  }

  const turnItems: TurnResultItem[] = []
  if (Array.isArray(raw.turnItems)) {
    for (const entry of raw.turnItems) {
      if (!isRecord(entry)) continue
      if (typeof entry.cardId !== 'string' || typeof entry.outcome !== 'string') continue
      if (!OUTCOMES.has(entry.outcome as Outcome)) continue
      const card = cardById.get(entry.cardId)
      if (!card) continue
      turnItems.push({ card, outcome: entry.outcome as Outcome })
    }
  }

  const completedTurns: CharadesTurnRecord[] = []
  if (Array.isArray(raw.completedTurns)) {
    for (const turn of raw.completedTurns) {
      const parsed = parseCharadesTurnRecord(turn)
      if (parsed) completedTurns.push(parsed)
    }
  }

  const activeTeamIndex = isFiniteNumber(raw.activeTeamIndex)
    ? Math.min(Math.max(Math.trunc(raw.activeTeamIndex), 0), teams.length - 1)
    : 0
  let phase = raw.phase as Exclude<GamePhase, 'SETUP'>
  let turnEndsAt = isFiniteNumber(raw.turnEndsAt) ? raw.turnEndsAt : null

  if (phase === 'PLAYING' && turnEndsAt !== null && turnEndsAt <= now) {
    const current = deck[0]
    deck = current ? [...deck.slice(1), current] : deck
    phase = 'RECAP'
    turnEndsAt = null
  }

  return {
    phase,
    gameId: typeof raw.gameId === 'string' && raw.gameId.length > 0 ? raw.gameId : null,
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : now,
    turnEndsAt,
    teams,
    activeTeamIndex,
    selectedPackIds,
    timerSeconds,
    strictMode: raw.strictMode === true,
    seenIds,
    deck,
    turnItems,
    streak: isFiniteNumber(raw.streak) && raw.streak >= 0 ? Math.trunc(raw.streak) : 0,
    undo: null,
    muted,
    turnNumber: isFiniteNumber(raw.turnNumber) && raw.turnNumber >= 1 ? Math.trunc(raw.turnNumber) : 1,
    completedTurns,
  }
}

export function serializeAlphabetInProgress(
  state: AlphabetState,
  updatedAt: number = Date.now(),
): InProgressAlphabetDoc | null {
  if (state.phase === 'SETUP') return null
  return {
    gameId: state.gameId ?? `alphabet-${state.startedAt ?? updatedAt}`,
    gameType: 'alphabet',
    phase: state.phase,
    startedAt: state.startedAt ?? updatedAt,
    updatedAt,
    turnEndsAt: state.turnEndsAt,
    teams: state.teams.map(({ id, name, color, avatar, score }) =>
      withAvatar({ id, name, color, score }, normalizeTeamAvatar(avatar)),
    ),
    activeTeamIndex: state.activeTeamIndex,
    ladderLength: state.ladderLength,
    startMode: state.startMode,
    timerSeconds: state.timerSeconds,
    strictMode: state.strictMode,
    seenIds: [...state.seenIds],
    slots: state.slots.map((slot) => ({
      letter: slot.letter,
      word: {
        id: slot.word.id,
        letter: slot.word.letter,
        word: slot.word.word,
        category: slot.word.category,
        difficulty: slot.word.difficulty,
      },
      status: slot.status,
    })),
    scoreAtTurnStart: state.scoreAtTurnStart,
    sweepBonus: state.sweepBonus,
    streak: state.streak,
    turnOutcomes: state.turnOutcomes.map(({ slotIndex, outcome }) => ({ slotIndex, outcome })),
    turnNumber: state.turnNumber,
    loopSerial: state.loopSerial,
    completedTurns: state.completedTurns.map((turn) => ({
      turnNumber: turn.turnNumber,
      teamId: turn.teamId,
      teamName: turn.teamName,
      teamColor: turn.teamColor,
      points: turn.points,
      solved: turn.solved,
      streakBonus: turn.streakBonus ?? 0,
      sweepBonus: turn.sweepBonus,
      ladderLength: turn.ladderLength,
      slots: turn.slots.map((slot) => ({
        letter: slot.letter,
        wordId: slot.wordId,
        word: slot.word,
        category: slot.category,
        status: slot.status,
      })),
    })),
  }
}

export function inProgressAlphabetSignature(doc: InProgressAlphabetDoc): string {
  return JSON.stringify({
    gameId: doc.gameId,
    gameType: doc.gameType,
    phase: doc.phase,
    startedAt: doc.startedAt,
    turnEndsAt: doc.turnEndsAt,
    teams: doc.teams,
    activeTeamIndex: doc.activeTeamIndex,
    ladderLength: doc.ladderLength,
    startMode: doc.startMode,
    timerSeconds: doc.timerSeconds,
    strictMode: doc.strictMode,
    seenIds: doc.seenIds,
    slots: doc.slots,
    scoreAtTurnStart: doc.scoreAtTurnStart,
    sweepBonus: doc.sweepBonus,
    streak: doc.streak,
    turnOutcomes: doc.turnOutcomes,
    turnNumber: doc.turnNumber,
    loopSerial: doc.loopSerial,
    completedTurns: doc.completedTurns,
  })
}

export function hydrateAlphabetInProgress(
  raw: unknown,
  words: readonly AlphabetWord[],
  now: number = Date.now(),
): AlphabetState | null {
  if (!isRecord(raw)) return null
  if (raw.gameType !== 'alphabet') return null
  if (typeof raw.phase !== 'string' || !ACTIVE_PHASES.has(raw.phase as Exclude<GamePhase, 'SETUP'>)) {
    return null
  }
  const teams = parseTeams(raw.teams)
  if (!teams) return null

  const wordById = new Map(words.map((word) => [word.id, word]))
  const slots = parseAlphabetSlots(raw.slots, wordById)
  if (slots.length === 0) return null

  const ladderLength = LADDERS.has(raw.ladderLength as AlphabetSettings['ladderLength'])
    ? (raw.ladderLength as AlphabetSettings['ladderLength'])
    : 10
  const startMode: AlphabetSettings['startMode'] =
    ladderLength === 26 || raw.startMode === 'A' ? 'A' : 'random'
  const timerSeconds = ALPHABET_TIMERS.has(raw.timerSeconds as AlphabetSettings['timerSeconds'])
    ? (raw.timerSeconds as AlphabetSettings['timerSeconds'])
    : 60

  const completedTurns: AlphabetTurnRecord[] = []
  if (Array.isArray(raw.completedTurns)) {
    for (const turn of raw.completedTurns) {
      const parsed = parseAlphabetTurnRecord(turn)
      if (parsed) completedTurns.push(parsed)
    }
  }

  const activeTeamIndex = isFiniteNumber(raw.activeTeamIndex)
    ? Math.min(Math.max(Math.trunc(raw.activeTeamIndex), 0), teams.length - 1)
    : 0
  let phase = raw.phase as Exclude<GamePhase, 'SETUP'>
  let turnEndsAt = isFiniteNumber(raw.turnEndsAt) ? raw.turnEndsAt : null

  if (phase === 'PLAYING' && turnEndsAt !== null && turnEndsAt <= now) {
    phase = 'RECAP'
    turnEndsAt = null
  }

  const turnOutcomes: AlphabetTurnOutcome[] = []
  if (Array.isArray(raw.turnOutcomes)) {
    for (const entry of raw.turnOutcomes) {
      if (!isRecord(entry)) continue
      if (
        !isFiniteNumber(entry.slotIndex) ||
        entry.slotIndex < 0 ||
        entry.slotIndex >= slots.length ||
        typeof entry.outcome !== 'string' ||
        !OUTCOMES.has(entry.outcome as Outcome)
      ) {
        continue
      }
      turnOutcomes.push({
        slotIndex: Math.trunc(entry.slotIndex),
        outcome: entry.outcome as Outcome,
      })
    }
  }

  return {
    phase,
    gameId: typeof raw.gameId === 'string' && raw.gameId.length > 0 ? raw.gameId : null,
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : now,
    turnEndsAt,
    teams,
    activeTeamIndex,
    ladderLength,
    startMode,
    timerSeconds,
    strictMode: raw.strictMode === true,
    seenIds: parseStringArray(raw.seenIds).filter((id) => wordById.has(id)),
    slots,
    scoreAtTurnStart: isFiniteNumber(raw.scoreAtTurnStart) ? raw.scoreAtTurnStart : 0,
    sweepBonus: raw.sweepBonus === 3 ? 3 : 0,
    streak: isFiniteNumber(raw.streak) && raw.streak >= 0 ? Math.trunc(raw.streak) : 0,
    turnOutcomes,
    undo: null,
    turnNumber: isFiniteNumber(raw.turnNumber) && raw.turnNumber >= 1 ? Math.trunc(raw.turnNumber) : 1,
    loopSerial: isFiniteNumber(raw.loopSerial) && raw.loopSerial >= 0 ? Math.trunc(raw.loopSerial) : 0,
    completedTurns,
  }
}

export function finalizeCharadesHistory(
  state: GameState,
  now: number = Date.now(),
): GameHistoryEntry | null {
  if (state.phase === 'SETUP') return null
  const turns: CharadesTurnRecord[] =
    state.phase === 'RECAP'
      ? [...state.completedTurns, buildCharadesTurnRecord(state)]
      : [...state.completedTurns]
  if (turns.length === 0) return null
  const teams = state.teams.map(({ id, name, color, avatar, score }) =>
    withAvatar({ id, name, color, score }, normalizeTeamAvatar(avatar)),
  )
  const settings: CharadesHistorySettings = {
    selectedPackIds: [...state.selectedPackIds],
    timerSeconds: state.timerSeconds,
    strictMode: state.strictMode,
  }
  return {
    id: state.gameId ?? crypto.randomUUID(),
    gameType: 'charades',
    startedAt: state.startedAt ?? now,
    endedAt: now,
    teams,
    winnerTeamIds: computeWinnerTeamIds(teams),
    turnsPlayed: turns.length,
    turns,
    settings,
  }
}

export function finalizeAlphabetHistory(
  state: AlphabetState,
  now: number = Date.now(),
): GameHistoryEntry | null {
  if (state.phase === 'SETUP') return null
  const turns: AlphabetTurnRecord[] =
    state.phase === 'RECAP'
      ? [...state.completedTurns, buildAlphabetTurnRecord(state)]
      : [...state.completedTurns]
  if (turns.length === 0) return null
  const teams = state.teams.map(({ id, name, color, avatar, score }) =>
    withAvatar({ id, name, color, score }, normalizeTeamAvatar(avatar)),
  )
  const settings: AlphabetHistorySettings = {
    ladderLength: state.ladderLength,
    startMode: state.startMode,
    timerSeconds: state.timerSeconds,
    strictMode: state.strictMode,
  }
  return {
    id: state.gameId ?? crypto.randomUUID(),
    gameType: 'alphabet',
    startedAt: state.startedAt ?? now,
    endedAt: now,
    teams,
    winnerTeamIds: computeWinnerTeamIds(teams),
    turnsPlayed: turns.length,
    turns,
    settings,
  }
}

export function parseHistoryEntry(raw: unknown): GameHistoryEntry | null {
  if (!isRecord(raw)) return null
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null
  if (raw.gameType !== 'charades' && raw.gameType !== 'alphabet') return null
  if (!isFiniteNumber(raw.startedAt) || !isFiniteNumber(raw.endedAt)) return null
  const teams = parseTeams(raw.teams)
  if (!teams) return null
  const settingsRaw = isRecord(raw.settings) ? raw.settings : {}
  const turns: TurnRecord[] = []
  if (Array.isArray(raw.turns)) {
    for (const turn of raw.turns) {
      const parsed =
        raw.gameType === 'charades'
          ? parseCharadesTurnRecord(turn)
          : parseAlphabetTurnRecord(turn)
      if (parsed) turns.push(parsed)
    }
  }
  const settings: CharadesHistorySettings | AlphabetHistorySettings =
    raw.gameType === 'charades'
      ? {
          selectedPackIds: parseStringArray(settingsRaw.selectedPackIds),
          timerSeconds: validTimer(settingsRaw.timerSeconds) ?? 60,
          strictMode: settingsRaw.strictMode === true,
        }
      : {
          ladderLength: LADDERS.has(settingsRaw.ladderLength as AlphabetSettings['ladderLength'])
            ? (settingsRaw.ladderLength as AlphabetSettings['ladderLength'])
            : 10,
          startMode: settingsRaw.startMode === 'A' ? 'A' : 'random',
          timerSeconds: ALPHABET_TIMERS.has(
            settingsRaw.timerSeconds as AlphabetSettings['timerSeconds'],
          )
            ? (settingsRaw.timerSeconds as AlphabetSettings['timerSeconds'])
            : 60,
          strictMode: settingsRaw.strictMode === true,
        }
  return {
    id: raw.id,
    gameType: raw.gameType,
    startedAt: raw.startedAt,
    endedAt: raw.endedAt,
    teams,
    winnerTeamIds: parseStringArray(raw.winnerTeamIds),
    turnsPlayed: isFiniteNumber(raw.turnsPlayed) ? raw.turnsPlayed : turns.length,
    turns,
    settings,
  }
}

function readLocalJson(key: string): unknown {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function loadLocalInProgressCharades(
  packs: readonly WordPack[],
  muted: boolean,
  now: number = Date.now(),
): GameState | null {
  return hydrateCharadesInProgress(readLocalJson(CHARADES_IN_PROGRESS_KEY), packs, muted, now)
}

export function saveLocalInProgressCharades(state: GameState): void {
  if (typeof localStorage === 'undefined') return
  try {
    const serialized = serializeCharadesInProgress(state)
    if (!serialized) localStorage.removeItem(CHARADES_IN_PROGRESS_KEY)
    else localStorage.setItem(CHARADES_IN_PROGRESS_KEY, JSON.stringify(serialized))
  } catch {
    // Ignore storage quota or private mode failures.
  }
}

export function loadLocalInProgressAlphabet(
  words: readonly AlphabetWord[],
  now: number = Date.now(),
): AlphabetState | null {
  return hydrateAlphabetInProgress(readLocalJson(ALPHABET_IN_PROGRESS_KEY), words, now)
}

export function saveLocalInProgressAlphabet(state: AlphabetState): void {
  if (typeof localStorage === 'undefined') return
  try {
    const serialized = serializeAlphabetInProgress(state)
    if (!serialized) localStorage.removeItem(ALPHABET_IN_PROGRESS_KEY)
    else localStorage.setItem(ALPHABET_IN_PROGRESS_KEY, JSON.stringify(serialized))
  } catch {
    // Ignore storage quota or private mode failures.
  }
}

export function loadLocalHistory(): GameHistoryEntry[] {
  const raw = readLocalJson(HISTORY_CACHE_KEY)
  if (!Array.isArray(raw)) return []
  const out: GameHistoryEntry[] = []
  for (const item of raw) {
    const parsed = parseHistoryEntry(item)
    if (parsed) out.push(parsed)
  }
  return out
}

export function saveLocalHistory(entries: readonly GameHistoryEntry[]): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(HISTORY_CACHE_KEY, JSON.stringify(entries))
  } catch {
    // Ignore storage quota or private mode failures.
  }
}
