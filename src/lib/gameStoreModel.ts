import {
  DEFAULT_ESTIMATED_ROUNDS,
  deriveRoundNumber,
  settleBetPoints,
  validRounds,
} from './allInBet.ts'
import { isSideRequestBlocking, sideRequestBonusPoints } from './sideRequest.ts'
import {
  ALPHABET,
  alphabetBestStreak,
  alphabetStreakBonus,
  buildAlphabetTurnRecord,
  solvedCount,
} from '../hooks/alphabetEngine.ts'
import {
  DEFAULT_GIFT_SETTINGS,
  MAX_GIFT_PLAYERS,
  MIN_GIFT_PLAYERS,
  computeGiftAwards,
} from '../hooks/giftEngine.ts'
import {
  buildCharadesTurnRecord,
  turnBestStreak,
  turnPoints,
  validTimer,
} from '../hooks/gameEngine.ts'
import { ensureBrowserStorageInitialized } from './browserStorage.ts'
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
  AllInBetOffer,
  AllInBetStatus,
  AllInGoalKind,
  BetTurnSummary,
  TurnBetState,
} from '../types/bet.ts'
import type {
  SideRequestEffort,
  SideRequestStatus,
  SideRequestTurnSummary,
  TurnSideRequestState,
} from '../types/sideRequest.ts'
import { cleanGlobalWordPack, normalizeWordLibrary, parseWordLibrary } from './wordLibrary.ts'
import type {
  GamePhase,
  GameState,
  GlobalWordPack,
  Outcome,
  PartyTeam,
  Team,
  TurnResultItem,
  WordCard,
  WordLibraryData,
  WordPack,
} from '../types/game.ts'
import type {
  ActiveTwist,
  GiftBox,
  GiftGameState,
  GiftPlayer,
  GiftSettings,
  GiftTurnRecord,
  GiftUnwrapContext,
  GiftWrapStyle,
} from '../types/gifts.ts'
import type {
  AlphabetHistorySettings,
  AlphabetTurnRecord,
  BrowserProfileDoc,
  CharadesHistorySettings,
  CharadesTurnRecord,
  GameHistoryEntry,
  GiftHistorySummary,
  GlobalPackDoc,
  InProgressAlphabetDoc,
  InProgressCharadesDoc,
  InProgressGiftsDoc,
  TeamDoc,
  TurnRecord,
  WordLibraryDoc,
} from '../types/storage.ts'

export const CHARADES_IN_PROGRESS_KEY = 'act-guess-in-progress-v1'
export const ALPHABET_IN_PROGRESS_KEY = 'alphabet-dash-in-progress-v1'
export const GIFTS_IN_PROGRESS_KEY = 'gift-tree-in-progress-v1'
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
const BET_KINDS = new Set<AllInGoalKind>(['points', 'streak'])
const BET_STATUSES = new Set<AllInBetStatus>(['pending', 'accepted', 'declined'])
const SIDE_REQUEST_EFFORTS = new Set<SideRequestEffort>([
  'quick',
  'medium',
  'medium-high',
  'high',
])
const SIDE_REQUEST_STATUSES = new Set<SideRequestStatus>([
  'offered',
  'active',
  'completed',
  'failed',
  'refused',
])

function cleanTurnSideRequest(
  sideRequest: TurnSideRequestState | null | undefined,
): TurnSideRequestState | null {
  if (!sideRequest) return null
  return {
    offer: {
      promptId: sideRequest.offer.promptId,
      effort: sideRequest.offer.effort,
      seconds: sideRequest.offer.seconds,
      emoji: sideRequest.offer.emoji,
      titleEn: sideRequest.offer.titleEn,
      titleVi: sideRequest.offer.titleVi,
      descEn: sideRequest.offer.descEn,
      descVi: sideRequest.offer.descVi,
      rewardPoints: sideRequest.offer.rewardPoints,
      rewardReason: sideRequest.offer.rewardReason,
    },
    status: sideRequest.status,
    pausedRemainingMs:
      sideRequest.pausedRemainingMs !== null ? sideRequest.pausedRemainingMs : null,
    challengeEndsAt: sideRequest.challengeEndsAt !== null ? sideRequest.challengeEndsAt : null,
  }
}

function parseTurnSideRequest(raw: unknown): TurnSideRequestState | null {
  if (!isRecord(raw) || !isRecord(raw.offer)) return null
  const offer = raw.offer
  if (
    typeof offer.promptId !== 'string' ||
    typeof offer.effort !== 'string' ||
    !SIDE_REQUEST_EFFORTS.has(offer.effort as SideRequestEffort) ||
    !isFiniteNumber(offer.seconds) ||
    typeof offer.emoji !== 'string' ||
    typeof offer.titleEn !== 'string' ||
    typeof offer.titleVi !== 'string' ||
    typeof offer.descEn !== 'string' ||
    typeof offer.descVi !== 'string' ||
    !isFiniteNumber(offer.rewardPoints) ||
    typeof offer.rewardReason !== 'string' ||
    typeof raw.status !== 'string' ||
    !SIDE_REQUEST_STATUSES.has(raw.status as SideRequestStatus)
  ) {
    return null
  }
  return {
    offer: {
      promptId: offer.promptId,
      effort: offer.effort as SideRequestEffort,
      seconds: Math.max(1, Math.trunc(offer.seconds)),
      emoji: offer.emoji,
      titleEn: offer.titleEn,
      titleVi: offer.titleVi,
      descEn: offer.descEn,
      descVi: offer.descVi,
      rewardPoints: Math.max(0, Math.trunc(offer.rewardPoints)),
      rewardReason: offer.rewardReason,
    },
    status: raw.status as SideRequestStatus,
    pausedRemainingMs: isFiniteNumber(raw.pausedRemainingMs) ? raw.pausedRemainingMs : null,
    challengeEndsAt: isFiniteNumber(raw.challengeEndsAt) ? raw.challengeEndsAt : null,
  }
}

function cleanSideRequestSummary(summary: SideRequestTurnSummary): SideRequestTurnSummary {
  return {
    promptId: summary.promptId,
    emoji: summary.emoji,
    titleEn: summary.titleEn,
    titleVi: summary.titleVi,
    status: summary.status,
    rewardPoints: summary.rewardPoints,
    awardedPoints: summary.awardedPoints,
  }
}

function parseSideRequestSummary(raw: unknown): SideRequestTurnSummary | undefined {
  if (!isRecord(raw)) return undefined
  if (
    typeof raw.promptId !== 'string' ||
    typeof raw.emoji !== 'string' ||
    typeof raw.titleEn !== 'string' ||
    typeof raw.titleVi !== 'string' ||
    (raw.status !== 'completed' && raw.status !== 'failed' && raw.status !== 'refused') ||
    !isFiniteNumber(raw.rewardPoints) ||
    !isFiniteNumber(raw.awardedPoints)
  ) {
    return undefined
  }
  return {
    promptId: raw.promptId,
    emoji: raw.emoji,
    titleEn: raw.titleEn,
    titleVi: raw.titleVi,
    status: raw.status,
    rewardPoints: Math.max(0, Math.trunc(raw.rewardPoints)),
    awardedPoints: Math.max(0, Math.trunc(raw.awardedPoints)),
  }
}

function cleanBetOffer(offer: AllInBetOffer): AllInBetOffer {
  return {
    kind: offer.kind,
    target: offer.target,
    reason: offer.reason,
    deficit: offer.deficit,
    leaderName: offer.leaderName ?? null,
    isLeader: offer.isLeader,
    isTiedForLead: offer.isTiedForLead,
  }
}

function cleanTurnBet(bet: TurnBetState | null): TurnBetState | null {
  if (!bet) return null
  return {
    offer: cleanBetOffer(bet.offer),
    status: bet.status,
  }
}

function cleanBetSummary(summary: BetTurnSummary): BetTurnSummary {
  return {
    kind: summary.kind,
    target: summary.target,
    accepted: summary.accepted,
    won: summary.won,
    rawPoints: summary.rawPoints,
    finalPoints: summary.finalPoints,
    achievedValue: summary.achievedValue,
  }
}

function parseTurnBet(raw: unknown): TurnBetState | null {
  if (!isRecord(raw) || !isRecord(raw.offer)) return null
  const offer = raw.offer
  if (
    typeof offer.kind !== 'string' ||
    !BET_KINDS.has(offer.kind as AllInGoalKind) ||
    !isFiniteNumber(offer.target) ||
    typeof offer.reason !== 'string' ||
    !isFiniteNumber(offer.deficit) ||
    typeof raw.status !== 'string' ||
    !BET_STATUSES.has(raw.status as AllInBetStatus)
  ) {
    return null
  }
  return {
    offer: {
      kind: offer.kind as AllInGoalKind,
      target: Math.max(1, Math.trunc(offer.target)),
      reason: offer.reason,
      deficit: Math.max(0, offer.deficit),
      leaderName: typeof offer.leaderName === 'string' ? offer.leaderName : null,
      isLeader: offer.isLeader === true,
      isTiedForLead: offer.isTiedForLead === true,
    },
    status: raw.status as AllInBetStatus,
  }
}

function parseBetTurnSummary(raw: unknown): BetTurnSummary | undefined {
  if (!isRecord(raw)) return undefined
  if (
    typeof raw.kind !== 'string' ||
    !BET_KINDS.has(raw.kind as AllInGoalKind) ||
    !isFiniteNumber(raw.target) ||
    !isFiniteNumber(raw.rawPoints) ||
    !isFiniteNumber(raw.finalPoints) ||
    !isFiniteNumber(raw.achievedValue)
  ) {
    return undefined
  }
  return {
    kind: raw.kind as AllInGoalKind,
    target: Math.max(1, Math.trunc(raw.target)),
    accepted: raw.accepted === true,
    won: raw.won === true,
    rawPoints: raw.rawPoints,
    finalPoints: raw.finalPoints,
    achievedValue: raw.achievedValue,
  }
}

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
  const bet = parseBetTurnSummary(raw.bet)
  const sideRequest = parseSideRequestSummary(raw.sideRequest)
  return {
    turnNumber: raw.turnNumber,
    teamId: raw.teamId,
    teamName: raw.teamName,
    teamColor: raw.teamColor,
    points: raw.points,
    ...(isFiniteNumber(raw.rawPoints) ? { rawPoints: raw.rawPoints } : {}),
    ...(isFiniteNumber(raw.bestStreak) && raw.bestStreak >= 0
      ? { bestStreak: Math.trunc(raw.bestStreak) }
      : {}),
    streakBonus: isFiniteNumber(raw.streakBonus) && raw.streakBonus >= 0 ? raw.streakBonus : 0,
    ...(bet ? { bet } : {}),
    ...(sideRequest ? { sideRequest } : {}),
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
      ...(typeof slot.vi === 'string' ? { vi: slot.vi } : {}),
      category: slot.category,
      status: slot.status as AlphabetLetterStatus,
    })
  }
  const bet = parseBetTurnSummary(raw.bet)
  const sideRequest = parseSideRequestSummary(raw.sideRequest)
  return {
    turnNumber: raw.turnNumber,
    teamId: raw.teamId,
    teamName: raw.teamName,
    teamColor: raw.teamColor,
    points: raw.points,
    ...(isFiniteNumber(raw.rawPoints) ? { rawPoints: raw.rawPoints } : {}),
    ...(isFiniteNumber(raw.bestStreak) && raw.bestStreak >= 0
      ? { bestStreak: Math.trunc(raw.bestStreak) }
      : {}),
    solved: raw.solved,
    streakBonus: isFiniteNumber(raw.streakBonus) && raw.streakBonus >= 0 ? raw.streakBonus : 0,
    sweepBonus: raw.sweepBonus,
    ladderLength: raw.ladderLength,
    ...(bet ? { bet } : {}),
    ...(sideRequest ? { sideRequest } : {}),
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
          vi: typeof item.word.vi === 'string' ? item.word.vi : '',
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

export function serializeTeamDoc(
  team: PartyTeam,
  browserId: string,
  updatedAt: number = Date.now(),
): TeamDoc {
  const color = normalizeHexColor(team.color) ?? DEFAULT_TEAM_COLORS[0]
  const avatar = normalizeTeamAvatar(team.avatar)
  return withAvatar(
    {
      id: team.id,
      name: team.name.slice(0, 24),
      color,
      browserId,
      updatedAt,
    },
    avatar,
  )
}

export function teamDocSignature(doc: Pick<PartyTeam, 'id' | 'name' | 'color' | 'avatar'>): string {
  const avatar = normalizeTeamAvatar(doc.avatar)
  return JSON.stringify(
    withAvatar(
      {
        id: doc.id,
        name: doc.name,
        color: normalizeHexColor(doc.color) ?? doc.color,
      },
      avatar,
    ),
  )
}

export function parseTeamDoc(raw: unknown): TeamDoc | null {
  if (!isRecord(raw)) return null
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null
  if (typeof raw.name !== 'string') return null
  if (typeof raw.color !== 'string' || raw.color.length === 0) return null
  const color = normalizeHexColor(raw.color) ?? DEFAULT_TEAM_COLORS[0]
  const avatar = normalizeTeamAvatar(raw.avatar)
  const browserId =
    typeof raw.browserId === 'string' && raw.browserId.length > 0 ? raw.browserId : ''
  return withAvatar(
    {
      id: raw.id,
      name: raw.name.slice(0, 24),
      color,
      browserId,
      updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : 0,
    },
    avatar,
  )
}

export function serializeBrowserProfileDoc(
  charades: GameState,
  alphabet: AlphabetState,
  updatedAt: number = Date.now(),
): BrowserProfileDoc {
  return {
    teamIds: charades.teams.map((team) => team.id),
    muted: charades.muted,
    charadesSettings: {
      selectedPackIds: [...charades.selectedPackIds],
      timerSeconds: charades.timerSeconds,
      strictMode: charades.strictMode,
      seenIds: [...charades.seenIds],
      estimatedRounds: charades.estimatedRounds,
      sideRequestsEnabled: charades.sideRequestsEnabled,
    },
    alphabetSettings: {
      ladderLength: alphabet.ladderLength,
      startMode: alphabet.startMode,
      timerSeconds: alphabet.timerSeconds,
      strictMode: alphabet.strictMode,
      seenIds: [...alphabet.seenIds],
      estimatedRounds: alphabet.estimatedRounds,
      sideRequestsEnabled: alphabet.sideRequestsEnabled,
    },
    updatedAt,
  }
}

export function browserProfileSignature(doc: BrowserProfileDoc): string {
  return JSON.stringify({
    teamIds: doc.teamIds,
    muted: doc.muted,
    charadesSettings: doc.charadesSettings,
    alphabetSettings: doc.alphabetSettings,
  })
}

export function parseBrowserProfileDoc(raw: unknown): BrowserProfileDoc | null {
  if (!isRecord(raw)) return null
  const teamIds = parseStringArray(raw.teamIds).filter((id) => id.length > 0)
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
    teamIds,
    muted: typeof raw.muted === 'boolean' ? raw.muted : false,
    charadesSettings: {
      selectedPackIds: parseStringArray(charadesRaw.selectedPackIds),
      timerSeconds,
      strictMode: charadesRaw.strictMode === true,
      seenIds: parseStringArray(charadesRaw.seenIds),
      estimatedRounds: validRounds(charadesRaw.estimatedRounds) ?? DEFAULT_ESTIMATED_ROUNDS,
      sideRequestsEnabled: charadesRaw.sideRequestsEnabled !== false,
    },
    alphabetSettings: {
      ladderLength,
      startMode,
      timerSeconds: alphabetTimer,
      strictMode: alphabetRaw.strictMode === true,
      seenIds: parseStringArray(alphabetRaw.seenIds),
      estimatedRounds: validRounds(alphabetRaw.estimatedRounds) ?? DEFAULT_ESTIMATED_ROUNDS,
      sideRequestsEnabled: alphabetRaw.sideRequestsEnabled !== false,
    },
    updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : 0,
  }
}

export function serializeWordLibraryDoc(
  wordLibrary: WordLibraryData,
  updatedAt: number = Date.now(),
): WordLibraryDoc {
  return {
    wordLibrary: normalizeWordLibrary(wordLibrary),
    updatedAt,
  }
}

export function wordLibraryDocSignature(doc: WordLibraryDoc): string {
  return JSON.stringify(normalizeWordLibrary(doc.wordLibrary))
}

export function parseWordLibraryDoc(raw: unknown): WordLibraryDoc | null {
  if (!isRecord(raw)) return null
  const source = raw.wordLibrary !== undefined ? raw.wordLibrary : raw
  if (!isRecord(source)) return null
  return {
    wordLibrary: parseWordLibrary(source),
    updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : 0,
  }
}

export function serializeGlobalPackDoc(
  pack: GlobalWordPack,
  updatedAt: number = pack.updatedAt,
): GlobalPackDoc {
  const cleaned = cleanGlobalWordPack({ ...pack, updatedAt }, pack.id, pack.order)
  if (!cleaned) {
    return {
      id: pack.id,
      name: pack.name.slice(0, 40),
      emoji: pack.emoji.slice(0, 8) || '✨',
      description: pack.description.slice(0, 80),
      isCustom: pack.isCustom,
      order: pack.order,
      words: [],
      updatedAt,
    }
  }
  return cleaned
}

export function globalPackDocSignature(doc: GlobalPackDoc): string {
  return JSON.stringify({
    id: doc.id,
    name: doc.name,
    emoji: doc.emoji,
    description: doc.description,
    isCustom: doc.isCustom,
    order: doc.order,
    words: doc.words,
  })
}

export function parseGlobalPackDoc(raw: unknown, fallbackId?: string): GlobalPackDoc | null {
  return cleanGlobalWordPack(raw, fallbackId)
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
    teamDeckIds: Object.fromEntries(
      state.teams.map((team, index) => {
        const cards =
          index === state.activeTeamIndex
            ? state.deck
            : (state.teamDecks[team.id] ?? [])
        return [team.id, cards.map((card) => card.id)]
      }),
    ),
    turnItems: state.turnItems.map((item) => ({ cardId: item.card.id, outcome: item.outcome })),
    streak: state.streak,
    turnNumber: state.turnNumber,
    estimatedRounds: state.estimatedRounds,
    targetRounds: state.targetRounds,
    roundNumber: state.roundNumber,
    scoreAtTurnStart: state.scoreAtTurnStart,
    turnBet: cleanTurnBet(state.turnBet),
    sideRequestsEnabled: state.sideRequestsEnabled,
    turnSideRequest: cleanTurnSideRequest(state.turnSideRequest),
    usedSideRequestIds: [...state.usedSideRequestIds],
    completedTurns: state.completedTurns.map((turn) => ({
      turnNumber: turn.turnNumber,
      teamId: turn.teamId,
      teamName: turn.teamName,
      teamColor: turn.teamColor,
      points: turn.points,
      ...(turn.rawPoints !== undefined ? { rawPoints: turn.rawPoints } : {}),
      ...(turn.bestStreak !== undefined ? { bestStreak: turn.bestStreak } : {}),
      streakBonus: turn.streakBonus ?? 0,
      ...(turn.bet ? { bet: cleanBetSummary(turn.bet) } : {}),
      ...(turn.sideRequest ? { sideRequest: cleanSideRequestSummary(turn.sideRequest) } : {}),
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
    teamDeckIds: doc.teamDeckIds ?? null,
    turnItems: doc.turnItems,
    streak: doc.streak,
    turnNumber: doc.turnNumber,
    estimatedRounds: doc.estimatedRounds ?? DEFAULT_ESTIMATED_ROUNDS,
    targetRounds: doc.targetRounds ?? doc.estimatedRounds ?? DEFAULT_ESTIMATED_ROUNDS,
    roundNumber: doc.roundNumber ?? null,
    scoreAtTurnStart: doc.scoreAtTurnStart ?? null,
    turnBet: doc.turnBet ?? null,
    sideRequestsEnabled: doc.sideRequestsEnabled !== false,
    turnSideRequest: doc.turnSideRequest ?? null,
    usedSideRequestIds: doc.usedSideRequestIds ?? [],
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
  const activeTeamId = teams[activeTeamIndex]?.id ?? teams[0]!.id
  const teamDecks: Record<string, WordCard[]> = {}
  if (isRecord(raw.teamDeckIds)) {
    for (const team of teams) {
      const cards: WordCard[] = []
      for (const id of parseStringArray(raw.teamDeckIds[team.id])) {
        const card = cardById.get(id)
        if (card) cards.push(card)
      }
      teamDecks[team.id] = team.id === activeTeamId && cards.length === 0 ? deck : cards
    }
  } else {
    teamDecks[activeTeamId] = deck
  }

  const turnNumber =
    isFiniteNumber(raw.turnNumber) && raw.turnNumber >= 1 ? Math.trunc(raw.turnNumber) : 1
  const estimatedRounds = validRounds(raw.estimatedRounds) ?? DEFAULT_ESTIMATED_ROUNDS
  const targetRounds = validRounds(raw.targetRounds) ?? estimatedRounds
  const roundNumber =
    isFiniteNumber(raw.roundNumber) && raw.roundNumber >= 1
      ? Math.trunc(raw.roundNumber)
      : deriveRoundNumber(turnNumber, teams.length)
  const turnBet = parseTurnBet(raw.turnBet)
  const turnSideRequest = parseTurnSideRequest(raw.turnSideRequest)
  const sideBonus = sideRequestBonusPoints(turnSideRequest)
  const rawTurnPts = turnPoints(turnItems)
  const scoreAtTurnStart = isFiniteNumber(raw.scoreAtTurnStart)
    ? raw.scoreAtTurnStart
    : (teams[activeTeamIndex]?.score ?? 0) - rawTurnPts - sideBonus

  let phase = raw.phase as Exclude<GamePhase, 'SETUP'>
  let turnEndsAt = isFiniteNumber(raw.turnEndsAt) ? raw.turnEndsAt : null
  let finalTeams = teams

  if (
    phase === 'PLAYING' &&
    !isSideRequestBlocking(turnSideRequest) &&
    turnEndsAt !== null &&
    turnEndsAt <= now
  ) {
    const current = deck[0]
    deck = current ? [...deck.slice(1), current] : deck
    teamDecks[activeTeamId] = deck
    if (turnBet?.status === 'accepted') {
      const { finalPoints } = settleBetPoints(rawTurnPts, turnBet, turnBestStreak(turnItems))
      finalTeams = teams.map((entry, idx) =>
        idx === activeTeamIndex ? { ...entry, score: scoreAtTurnStart + finalPoints + sideBonus } : entry,
      )
    }
    phase = 'RECAP'
    turnEndsAt = null
  }

  return {
    phase,
    gameId: typeof raw.gameId === 'string' && raw.gameId.length > 0 ? raw.gameId : null,
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : now,
    turnEndsAt,
    teams: finalTeams,
    activeTeamIndex,
    selectedPackIds,
    timerSeconds,
    strictMode: raw.strictMode === true,
    seenIds,
    deck,
    teamDecks,
    turnItems,
    streak: isFiniteNumber(raw.streak) && raw.streak >= 0 ? Math.trunc(raw.streak) : 0,
    undo: null,
    muted,
    turnNumber,
    estimatedRounds,
    targetRounds,
    roundNumber,
    scoreAtTurnStart,
    turnBet,
    sideRequestsEnabled: raw.sideRequestsEnabled !== false,
    turnSideRequest,
    usedSideRequestIds: parseStringArray(raw.usedSideRequestIds),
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
        vi: slot.word.vi,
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
    roundStartIndex: state.roundStartIndex,
    estimatedRounds: state.estimatedRounds,
    targetRounds: state.targetRounds,
    roundNumber: state.roundNumber,
    turnBet: cleanTurnBet(state.turnBet),
    sideRequestsEnabled: state.sideRequestsEnabled,
    turnSideRequest: cleanTurnSideRequest(state.turnSideRequest),
    usedSideRequestIds: [...state.usedSideRequestIds],
    completedTurns: state.completedTurns.map((turn) => ({
      turnNumber: turn.turnNumber,
      teamId: turn.teamId,
      teamName: turn.teamName,
      teamColor: turn.teamColor,
      points: turn.points,
      ...(turn.rawPoints !== undefined ? { rawPoints: turn.rawPoints } : {}),
      ...(turn.bestStreak !== undefined ? { bestStreak: turn.bestStreak } : {}),
      solved: turn.solved,
      streakBonus: turn.streakBonus ?? 0,
      sweepBonus: turn.sweepBonus,
      ladderLength: turn.ladderLength,
      ...(turn.bet ? { bet: cleanBetSummary(turn.bet) } : {}),
      ...(turn.sideRequest ? { sideRequest: cleanSideRequestSummary(turn.sideRequest) } : {}),
      slots: turn.slots.map((slot) => ({
        letter: slot.letter,
        wordId: slot.wordId,
        word: slot.word,
        ...(typeof slot.vi === 'string' ? { vi: slot.vi } : {}),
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
    roundStartIndex: doc.roundStartIndex ?? null,
    estimatedRounds: doc.estimatedRounds ?? DEFAULT_ESTIMATED_ROUNDS,
    targetRounds: doc.targetRounds ?? doc.estimatedRounds ?? DEFAULT_ESTIMATED_ROUNDS,
    roundNumber: doc.roundNumber ?? null,
    turnBet: doc.turnBet ?? null,
    sideRequestsEnabled: doc.sideRequestsEnabled !== false,
    turnSideRequest: doc.turnSideRequest ?? null,
    usedSideRequestIds: doc.usedSideRequestIds ?? [],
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

  const turnNumber =
    isFiniteNumber(raw.turnNumber) && raw.turnNumber >= 1 ? Math.trunc(raw.turnNumber) : 1
  const estimatedRounds = validRounds(raw.estimatedRounds) ?? DEFAULT_ESTIMATED_ROUNDS
  const targetRounds = validRounds(raw.targetRounds) ?? estimatedRounds
  const roundNumber =
    isFiniteNumber(raw.roundNumber) && raw.roundNumber >= 1
      ? Math.trunc(raw.roundNumber)
      : deriveRoundNumber(turnNumber, teams.length)
  const scoreAtTurnStart = isFiniteNumber(raw.scoreAtTurnStart) ? raw.scoreAtTurnStart : 0
  const sweepBonus: 0 | 3 = raw.sweepBonus === 3 ? 3 : 0
  const turnBet = parseTurnBet(raw.turnBet)
  const turnSideRequest = parseTurnSideRequest(raw.turnSideRequest)
  const sideBonus = sideRequestBonusPoints(turnSideRequest)

  let phase = raw.phase as Exclude<GamePhase, 'SETUP'>
  let turnEndsAt = isFiniteNumber(raw.turnEndsAt) ? raw.turnEndsAt : null
  let finalTeams = teams

  if (
    phase === 'PLAYING' &&
    !isSideRequestBlocking(turnSideRequest) &&
    turnEndsAt !== null &&
    turnEndsAt <= now
  ) {
    if (turnBet?.status === 'accepted') {
      const rawPoints = solvedCount(slots) + alphabetStreakBonus(turnOutcomes) + sweepBonus
      const { finalPoints } = settleBetPoints(
        rawPoints,
        turnBet,
        alphabetBestStreak(turnOutcomes),
      )
      finalTeams = teams.map((entry, idx) =>
        idx === activeTeamIndex ? { ...entry, score: scoreAtTurnStart + finalPoints + sideBonus } : entry,
      )
    }
    phase = 'RECAP'
    turnEndsAt = null
  }

  return {
    phase,
    gameId: typeof raw.gameId === 'string' && raw.gameId.length > 0 ? raw.gameId : null,
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : now,
    turnEndsAt,
    teams: finalTeams,
    activeTeamIndex,
    ladderLength,
    startMode,
    timerSeconds,
    strictMode: raw.strictMode === true,
    seenIds: parseStringArray(raw.seenIds).filter((id) => wordById.has(id)),
    slots,
    scoreAtTurnStart,
    sweepBonus,
    streak: isFiniteNumber(raw.streak) && raw.streak >= 0 ? Math.trunc(raw.streak) : 0,
    turnOutcomes,
    undo: null,
    turnNumber,
    loopSerial: isFiniteNumber(raw.loopSerial) && raw.loopSerial >= 0 ? Math.trunc(raw.loopSerial) : 0,
    roundStartIndex:
      isFiniteNumber(raw.roundStartIndex) &&
      raw.roundStartIndex >= 0 &&
      raw.roundStartIndex < ALPHABET.length
        ? Math.trunc(raw.roundStartIndex)
        : Math.max(0, ALPHABET.indexOf(slots[0]?.letter ?? 'A')),
    estimatedRounds,
    targetRounds,
    roundNumber,
    turnBet,
    sideRequestsEnabled: raw.sideRequestsEnabled !== false,
    turnSideRequest,
    usedSideRequestIds: parseStringArray(raw.usedSideRequestIds),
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
    estimatedRounds: state.estimatedRounds,
    sideRequestsEnabled: state.sideRequestsEnabled,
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
    estimatedRounds: state.estimatedRounds,
    sideRequestsEnabled: state.sideRequestsEnabled,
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
  if (raw.gameType !== 'charades' && raw.gameType !== 'alphabet' && raw.gameType !== 'gifts') {
    return null
  }
  if (!isFiniteNumber(raw.startedAt) || !isFiniteNumber(raw.endedAt)) return null

  if (raw.gameType === 'gifts') {
    const summaryRaw = isRecord(raw.giftSummary) ? raw.giftSummary : null
    if (!summaryRaw) return null
    const players = parseGiftPlayers(summaryRaw.players)
    if (!players) return null
    const gifts = parseGiftBoxes(summaryRaw.gifts)
    const turns = parseGiftTurnRecords(summaryRaw.turns)
    const settings = parseGiftSettings(summaryRaw.settings)
    const awardsRaw = isRecord(summaryRaw.awards) ? summaryRaw.awards : {}
    const giftSummary: GiftHistorySummary = {
      players,
      gifts,
      turns,
      settings,
      awards: {
        mindReaderIds: parseStringArray(awardsRaw.mindReaderIds),
        dareChampionIds: parseStringArray(awardsRaw.dareChampionIds),
        mostTradedGiftId:
          typeof awardsRaw.mostTradedGiftId === 'string' ? awardsRaw.mostTradedGiftId : null,
      },
    }
    const teams: Team[] = players.map((p) =>
      withAvatar(
        { id: p.id, name: p.name, color: p.color, score: p.correctGuesses },
        p.avatar,
      ),
    )
    return {
      id: raw.id,
      gameType: 'gifts',
      startedAt: raw.startedAt,
      endedAt: raw.endedAt,
      teams,
      winnerTeamIds: parseStringArray(raw.winnerTeamIds),
      turnsPlayed: isFiniteNumber(raw.turnsPlayed) ? raw.turnsPlayed : turns.length,
      turns: [],
      settings,
      giftSummary,
    }
  }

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
          ...(validRounds(settingsRaw.estimatedRounds) !== null
            ? { estimatedRounds: validRounds(settingsRaw.estimatedRounds)! }
            : {}),
          ...(typeof settingsRaw.sideRequestsEnabled === 'boolean'
            ? { sideRequestsEnabled: settingsRaw.sideRequestsEnabled }
            : {}),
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
          ...(validRounds(settingsRaw.estimatedRounds) !== null
            ? { estimatedRounds: validRounds(settingsRaw.estimatedRounds)! }
            : {}),
          ...(typeof settingsRaw.sideRequestsEnabled === 'boolean'
            ? { sideRequestsEnabled: settingsRaw.sideRequestsEnabled }
            : {}),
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
  ensureBrowserStorageInitialized()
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

const GIFT_WRAP_STYLE_SET = new Set<GiftWrapStyle>([
  'crimson',
  'teal',
  'gold',
  'pine',
  'berry',
  'gingerbread',
])
const GIFT_ACTIVE_PHASES = new Set<Exclude<GiftGameState['phase'], 'SETUP'>>([
  'PICK_PLAYER',
  'PICK_GIFT',
  'TWIST',
  'UNWRAP',
  'BONUS_PROMPT',
  'FINALE',
])
const GIFT_TWIST_KINDS = new Set<GiftTurnRecord['twistKind']>([
  'dare',
  'keep-or-trade',
  'ribbon',
  'emergency-swap',
  'none',
])

function cleanGiftPlayer(player: GiftPlayer): GiftPlayer {
  const base: GiftPlayer = {
    id: player.id,
    name: player.name.slice(0, 24),
    color: normalizeHexColor(player.color) ?? DEFAULT_TEAM_COLORS[0],
    correctGuesses: player.correctGuesses,
    totalGuesses: player.totalGuesses,
    daresCompleted: player.daresCompleted,
    daresSkipped: player.daresSkipped,
    giftsClaimedCount: player.giftsClaimedCount,
  }
  const avatar = normalizeTeamAvatar(player.avatar)
  return avatar ? { ...base, avatar } : base
}

function cleanGiftBox(gift: GiftBox): GiftBox {
  const base: GiftBox = {
    id: gift.id,
    number: gift.number,
    giverId: gift.giverId,
    wrapStyle: GIFT_WRAP_STYLE_SET.has(gift.wrapStyle) ? gift.wrapStyle : 'crimson',
    clue: gift.clue.slice(0, 100),
    label: gift.label.slice(0, 40),
    revealedContents: gift.revealedContents.slice(0, 80),
    status: gift.status === 'opened' ? 'opened' : 'wrapped',
    ownerId: gift.ownerId,
    shielded: gift.shielded === true,
    swapCount: gift.swapCount,
    guessedGiverId: gift.guessedGiverId,
    guessCorrect: gift.guessCorrect,
  }
  const photoUrl = normalizeTeamAvatar(gift.photoUrl)
  return photoUrl ? { ...base, photoUrl } : base
}

function parseGiftPlayers(raw: unknown): GiftPlayer[] | null {
  if (!Array.isArray(raw)) return null
  const out: GiftPlayer[] = []
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || item.id.length === 0) return null
    if (typeof item.name !== 'string') return null
    const color =
      normalizeHexColor(item.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    const avatar = normalizeTeamAvatar(item.avatar)
    const base: GiftPlayer = {
      id: item.id,
      name: item.name.slice(0, 24),
      color,
      correctGuesses: isFiniteNumber(item.correctGuesses) ? Math.max(0, Math.trunc(item.correctGuesses)) : 0,
      totalGuesses: isFiniteNumber(item.totalGuesses) ? Math.max(0, Math.trunc(item.totalGuesses)) : 0,
      daresCompleted: isFiniteNumber(item.daresCompleted) ? Math.max(0, Math.trunc(item.daresCompleted)) : 0,
      daresSkipped: isFiniteNumber(item.daresSkipped) ? Math.max(0, Math.trunc(item.daresSkipped)) : 0,
      giftsClaimedCount: isFiniteNumber(item.giftsClaimedCount)
        ? Math.max(0, Math.trunc(item.giftsClaimedCount))
        : 0,
    }
    out.push(avatar ? { ...base, avatar } : base)
  }
  if (out.length < MIN_GIFT_PLAYERS || out.length > MAX_GIFT_PLAYERS) return null
  return out
}

function parseGiftBoxes(raw: unknown): GiftBox[] {
  if (!Array.isArray(raw)) return []
  const out: GiftBox[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (typeof item.id !== 'string' || item.id.length === 0) continue
    if (!isFiniteNumber(item.number)) continue
    const wrapStyle: GiftWrapStyle = GIFT_WRAP_STYLE_SET.has(item.wrapStyle as GiftWrapStyle)
      ? (item.wrapStyle as GiftWrapStyle)
      : 'crimson'
    const base: GiftBox = {
      id: item.id,
      number: Math.trunc(item.number),
      giverId: typeof item.giverId === 'string' && item.giverId.length > 0 ? item.giverId : null,
      wrapStyle,
      clue: typeof item.clue === 'string' ? item.clue.slice(0, 100) : '',
      label: typeof item.label === 'string' ? item.label.slice(0, 40) : '',
      revealedContents:
        typeof item.revealedContents === 'string' ? item.revealedContents.slice(0, 80) : '',
      status: item.status === 'opened' ? 'opened' : 'wrapped',
      ownerId: typeof item.ownerId === 'string' && item.ownerId.length > 0 ? item.ownerId : null,
      shielded: item.shielded === true,
      swapCount: isFiniteNumber(item.swapCount) ? Math.max(0, Math.trunc(item.swapCount)) : 0,
      guessedGiverId:
        typeof item.guessedGiverId === 'string' && item.guessedGiverId.length > 0
          ? item.guessedGiverId
          : null,
      guessCorrect: typeof item.guessCorrect === 'boolean' ? item.guessCorrect : null,
    }
    const photoUrl = normalizeTeamAvatar(item.photoUrl)
    out.push(photoUrl ? { ...base, photoUrl } : base)
  }
  return out
}

function parseGiftSettings(raw: unknown): GiftSettings {
  if (!isRecord(raw)) return { ...DEFAULT_GIFT_SETTINGS }
  return {
    defaultPickerMode: raw.defaultPickerMode === 'hot-potato' ? 'hot-potato' : 'spin',
    dareVibe: raw.dareVibe === 'spicy' ? 'spicy' : 'cozy',
    enableDares: raw.enableDares !== false,
    enableKeepOrTrade: raw.enableKeepOrTrade !== false,
    enableRibbonCards: raw.enableRibbonCards !== false,
    enableGuessGiver: raw.enableGuessGiver !== false,
  }
}

function parseGiftTurnRecords(raw: unknown): GiftTurnRecord[] {
  if (!Array.isArray(raw)) return []
  const out: GiftTurnRecord[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (
      !isFiniteNumber(item.turnNumber) ||
      typeof item.playerId !== 'string' ||
      typeof item.playerName !== 'string' ||
      typeof item.giftId !== 'string'
    ) {
      continue
    }
    const twistKind = GIFT_TWIST_KINDS.has(item.twistKind as GiftTurnRecord['twistKind'])
      ? (item.twistKind as GiftTurnRecord['twistKind'])
      : 'none'
    out.push({
      turnNumber: Math.trunc(item.turnNumber),
      roundNumber: isFiniteNumber(item.roundNumber) ? Math.max(1, Math.trunc(item.roundNumber)) : 1,
      playerId: item.playerId,
      playerName: item.playerName,
      playerColor: normalizeHexColor(item.playerColor) ?? DEFAULT_TEAM_COLORS[0],
      giftId: item.giftId,
      giftNumber: isFiniteNumber(item.giftNumber) ? Math.trunc(item.giftNumber) : 0,
      giverId: typeof item.giverId === 'string' && item.giverId.length > 0 ? item.giverId : null,
      giverName: typeof item.giverName === 'string' ? item.giverName : 'Santa Bonus',
      twistKind,
      twistSummary: typeof item.twistSummary === 'string' ? item.twistSummary : '',
      guessedGiverId:
        typeof item.guessedGiverId === 'string' && item.guessedGiverId.length > 0
          ? item.guessedGiverId
          : null,
      guessCorrect: typeof item.guessCorrect === 'boolean' ? item.guessCorrect : null,
      revealedContents: typeof item.revealedContents === 'string' ? item.revealedContents : '',
    })
  }
  return out
}

function parseActiveTwist(raw: unknown): ActiveTwist | null {
  if (!isRecord(raw) || typeof raw.kind !== 'string') return null
  if (raw.kind === 'dare' && isRecord(raw.prompt)) {
    const p = raw.prompt
    if (
      typeof p.id !== 'string' ||
      typeof p.en !== 'string' ||
      typeof p.vi !== 'string' ||
      typeof p.emoji !== 'string'
    ) {
      return null
    }
    const status =
      raw.status === 'done' || raw.status === 'skipped' ? raw.status : 'pending'
    return {
      kind: 'dare',
      prompt: {
        id: p.id,
        vibe: p.vibe === 'spicy' ? 'spicy' : 'cozy',
        en: p.en,
        vi: p.vi,
        emoji: p.emoji,
        seconds: isFiniteNumber(p.seconds) ? Math.max(5, Math.trunc(p.seconds)) : 15,
      },
      status,
    }
  }
  if (raw.kind === 'keep-or-trade') {
    const actionTaken =
      raw.actionTaken === 'kept' ||
      raw.actionTaken === 'swapped-wrapped' ||
      raw.actionTaken === 'stole-opened'
        ? raw.actionTaken
        : null
    return {
      kind: 'keep-or-trade',
      resolved: raw.resolved === true,
      actionTaken,
    }
  }
  if (raw.kind === 'ribbon') {
    const fate =
      raw.fate === 'frost-shield' ||
      raw.fate === 'santas-choice' ||
      raw.fate === 'golden-peek' ||
      raw.fate === 'gift-shuffle' ||
      raw.fate === 'pass-circle'
        ? raw.fate
        : null
    if (!fate || typeof raw.titleEn !== 'string' || typeof raw.titleVi !== 'string') return null
    return {
      kind: 'ribbon',
      fate,
      titleEn: raw.titleEn,
      titleVi: raw.titleVi,
      descEn: typeof raw.descEn === 'string' ? raw.descEn : '',
      descVi: typeof raw.descVi === 'string' ? raw.descVi : '',
      resolved: raw.resolved === true,
    }
  }
  if (raw.kind === 'emergency-swap') {
    return {
      kind: 'emergency-swap',
      resolved: raw.resolved === true,
    }
  }
  return null
}

function parseUnwrapContext(raw: unknown): GiftUnwrapContext | null {
  if (!isRecord(raw) || typeof raw.unwrapperId !== 'string') return null
  const step =
    raw.step === 'guess' || raw.step === 'revealed' ? raw.step : 'ready'
  return {
    unwrapperId: raw.unwrapperId,
    stolenByPlayerId:
      typeof raw.stolenByPlayerId === 'string' && raw.stolenByPlayerId.length > 0
        ? raw.stolenByPlayerId
        : null,
    stolenGiftId:
      typeof raw.stolenGiftId === 'string' && raw.stolenGiftId.length > 0
        ? raw.stolenGiftId
        : null,
    step,
  }
}

export function serializeGiftInProgress(
  state: GiftGameState,
  updatedAt: number = Date.now(),
): InProgressGiftsDoc | null {
  if (state.phase === 'SETUP' || state.phase === 'FINALE') return null
  return {
    gameId: state.gameId ?? `gifts-${state.startedAt ?? updatedAt}`,
    gameType: 'gifts',
    phase: state.phase,
    startedAt: state.startedAt ?? updatedAt,
    updatedAt,
    roundNumber: state.roundNumber,
    turnNumber: state.turnNumber,
    pickerMode: state.pickerMode,
    settings: { ...state.settings },
    players: state.players.map(cleanGiftPlayer),
    gifts: state.gifts.map(cleanGiftBox),
    activePlayerId: state.activePlayerId,
    nextPlayerOverrideId: state.nextPlayerOverrideId,
    pendingGiftId: state.pendingGiftId,
    activeTwist: state.activeTwist,
    lastTwistKind: state.lastTwistKind,
    usedDareIds: [...state.usedDareIds],
    unwrapContext: state.unwrapContext ? { ...state.unwrapContext } : null,
    completedTurns: state.completedTurns.map((t) => ({ ...t })),
    lastBanner: state.lastBanner,
  }
}

export function inProgressGiftSignature(doc: InProgressGiftsDoc): string {
  return JSON.stringify({
    gameId: doc.gameId,
    gameType: doc.gameType,
    phase: doc.phase,
    startedAt: doc.startedAt,
    roundNumber: doc.roundNumber,
    turnNumber: doc.turnNumber,
    pickerMode: doc.pickerMode,
    settings: doc.settings,
    players: doc.players,
    gifts: doc.gifts,
    activePlayerId: doc.activePlayerId,
    nextPlayerOverrideId: doc.nextPlayerOverrideId,
    pendingGiftId: doc.pendingGiftId,
    activeTwist: doc.activeTwist,
    lastTwistKind: doc.lastTwistKind,
    usedDareIds: doc.usedDareIds,
    unwrapContext: doc.unwrapContext,
    completedTurns: doc.completedTurns,
    lastBanner: doc.lastBanner,
  })
}

export function hydrateGiftInProgress(raw: unknown): GiftGameState | null {
  if (!isRecord(raw) || raw.gameType !== 'gifts') return null
  if (
    typeof raw.phase !== 'string' ||
    !GIFT_ACTIVE_PHASES.has(raw.phase as Exclude<GiftGameState['phase'], 'SETUP'>)
  ) {
    return null
  }
  const players = parseGiftPlayers(raw.players)
  if (!players) return null
  const gifts = parseGiftBoxes(raw.gifts)
  if (gifts.length === 0) return null
  const settings = parseGiftSettings(raw.settings)

  return {
    phase: raw.phase as Exclude<GiftGameState['phase'], 'SETUP'>,
    gameId: typeof raw.gameId === 'string' && raw.gameId.length > 0 ? raw.gameId : null,
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : Date.now(),
    roundNumber: isFiniteNumber(raw.roundNumber) ? Math.max(1, Math.trunc(raw.roundNumber)) : 1,
    turnNumber: isFiniteNumber(raw.turnNumber) ? Math.max(1, Math.trunc(raw.turnNumber)) : 1,
    pickerMode: raw.pickerMode === 'hot-potato' ? 'hot-potato' : 'spin',
    settings,
    players,
    gifts,
    activePlayerId:
      typeof raw.activePlayerId === 'string' && raw.activePlayerId.length > 0
        ? raw.activePlayerId
        : null,
    nextPlayerOverrideId:
      typeof raw.nextPlayerOverrideId === 'string' && raw.nextPlayerOverrideId.length > 0
        ? raw.nextPlayerOverrideId
        : null,
    pendingGiftId:
      typeof raw.pendingGiftId === 'string' && raw.pendingGiftId.length > 0
        ? raw.pendingGiftId
        : null,
    activeTwist: parseActiveTwist(raw.activeTwist),
    lastTwistKind:
      raw.lastTwistKind === 'dare' ||
      raw.lastTwistKind === 'keep-or-trade' ||
      raw.lastTwistKind === 'ribbon' ||
      raw.lastTwistKind === 'emergency-swap'
        ? raw.lastTwistKind
        : null,
    usedDareIds: parseStringArray(raw.usedDareIds),
    unwrapContext: parseUnwrapContext(raw.unwrapContext),
    completedTurns: parseGiftTurnRecords(raw.completedTurns),
    lastBanner: typeof raw.lastBanner === 'string' ? raw.lastBanner : null,
  }
}

export function finalizeGiftHistory(
  state: GiftGameState,
  now: number = Date.now(),
): GameHistoryEntry | null {
  if (state.phase === 'SETUP' || state.completedTurns.length === 0) return null
  const players = state.players.map(cleanGiftPlayer)
  const gifts = state.gifts.map(cleanGiftBox)
  const awards = computeGiftAwards({ players, gifts })
  const teams: Team[] = players.map((p) =>
    withAvatar(
      { id: p.id, name: p.name, color: p.color, score: p.correctGuesses },
      p.avatar,
    ),
  )
  return {
    id: state.gameId ?? crypto.randomUUID(),
    gameType: 'gifts',
    startedAt: state.startedAt ?? now,
    endedAt: now,
    teams,
    winnerTeamIds: awards.mindReaders.map((p) => p.id),
    turnsPlayed: state.completedTurns.length,
    turns: [],
    settings: { ...state.settings },
    giftSummary: {
      players,
      gifts,
      turns: state.completedTurns.map((t) => ({ ...t })),
      settings: { ...state.settings },
      awards: {
        mindReaderIds: awards.mindReaders.map((p) => p.id),
        dareChampionIds: awards.dareChampions.map((p) => p.id),
        mostTradedGiftId: awards.mostTradedGift?.id ?? null,
      },
    },
  }
}

export function loadLocalInProgressGifts(): GiftGameState | null {
  return hydrateGiftInProgress(readLocalJson(GIFTS_IN_PROGRESS_KEY))
}

export function saveLocalInProgressGifts(state: GiftGameState): void {
  if (typeof localStorage === 'undefined') return
  try {
    const serialized = serializeGiftInProgress(state)
    if (!serialized) localStorage.removeItem(GIFTS_IN_PROGRESS_KEY)
    else localStorage.setItem(GIFTS_IN_PROGRESS_KEY, JSON.stringify(serialized))
  } catch {
    // Ignore storage quota or private mode failures.
  }
}
