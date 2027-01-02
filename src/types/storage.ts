import type {
  AlphabetLetterStatus,
  AlphabetSettings,
  AlphabetTurnOutcome,
  AlphabetTurnSlot,
} from './alphabet.ts'
import type { BetTurnSummary, TurnBetState } from './bet.ts'
import type { GamePhase, Outcome, Team, WordCard, WordLibraryData } from './game.ts'
import type { SideRequestTurnSummary, TurnSideRequestState } from './sideRequest.ts'
import type {
  ActiveTwist,
  GiftBox,
  GiftGameState,
  GiftPickerMode,
  GiftPlayer,
  GiftSettings,
  GiftTurnRecord,
  GiftUnwrapContext,
} from './gifts.ts'

export type GameType = 'charades' | 'alphabet' | 'gifts'

export type SyncStatus = 'connecting' | 'synced' | 'error'

export interface CharadesTurnItemRecord {
  cardId: string
  text: string
  vi: string
  outcome: Outcome
}

export interface CharadesTurnRecord {
  turnNumber: number
  teamId: string
  teamName: string
  teamColor: string
  points: number
  rawPoints?: number
  bestStreak?: number
  streakBonus?: number
  bet?: BetTurnSummary
  sideRequest?: SideRequestTurnSummary
  items: CharadesTurnItemRecord[]
}

export interface AlphabetTurnSlotRecord {
  letter: string
  wordId: string
  word: string
  vi?: string
  category: string
  status: AlphabetLetterStatus
}

export interface AlphabetTurnRecord {
  turnNumber: number
  teamId: string
  teamName: string
  teamColor: string
  points: number
  rawPoints?: number
  bestStreak?: number
  solved: number
  streakBonus?: number
  sweepBonus: 0 | 3
  ladderLength: number
  bet?: BetTurnSummary
  sideRequest?: SideRequestTurnSummary
  slots: AlphabetTurnSlotRecord[]
}

export type TurnRecord = CharadesTurnRecord | AlphabetTurnRecord

export interface CharadesHistorySettings {
  selectedPackIds: string[]
  timerSeconds: number
  strictMode: boolean
  estimatedRounds?: number
  sideRequestsEnabled?: boolean
}

export interface AlphabetHistorySettings {
  ladderLength: AlphabetSettings['ladderLength']
  startMode: AlphabetSettings['startMode']
  timerSeconds: AlphabetSettings['timerSeconds']
  strictMode: boolean
  estimatedRounds?: number
  sideRequestsEnabled?: boolean
}

export type GiftHistorySettings = GiftSettings

export interface GiftHistorySummary {
  players: GiftPlayer[]
  gifts: GiftBox[]
  turns: GiftTurnRecord[]
  settings: GiftSettings
  awards: {
    mindReaderIds: string[]
    dareChampionIds: string[]
    mostTradedGiftId: string | null
  }
}

export interface GameHistoryEntry {
  id: string
  gameType: GameType
  startedAt: number
  endedAt: number
  teams: Team[]
  winnerTeamIds: string[]
  turnsPlayed: number
  turns: TurnRecord[]
  settings: CharadesHistorySettings | AlphabetHistorySettings | GiftHistorySettings
  giftSummary?: GiftHistorySummary
}

export interface TeamDoc {
  id: string
  name: string
  color: string
  avatar?: string
  browserId: string
  updatedAt: number
}

export interface BrowserProfileDoc {
  teamIds: string[]
  muted: boolean
  charadesSettings: {
    selectedPackIds: string[]
    timerSeconds: number
    strictMode: boolean
    seenIds: string[]
    estimatedRounds?: number
    sideRequestsEnabled?: boolean
  }
  alphabetSettings: {
    ladderLength: AlphabetSettings['ladderLength']
    startMode: AlphabetSettings['startMode']
    timerSeconds: AlphabetSettings['timerSeconds']
    strictMode: boolean
    seenIds: string[]
    estimatedRounds?: number
    sideRequestsEnabled?: boolean
  }
  updatedAt: number
}

export interface WordLibraryDoc {
  wordLibrary: WordLibraryData
  updatedAt: number
}

export interface GlobalPackDoc {
  id: string
  name: string
  emoji: string
  description: string
  isCustom: boolean
  order: number
  words: WordCard[]
  updatedAt: number
}

export interface InProgressCharadesDoc {
  gameId: string
  gameType: 'charades'
  phase: Exclude<GamePhase, 'SETUP'>
  startedAt: number
  updatedAt: number
  turnEndsAt: number | null
  teams: Team[]
  activeTeamIndex: number
  selectedPackIds: string[]
  timerSeconds: number
  strictMode: boolean
  seenIds: string[]
  deckIds: string[]
  teamDeckIds?: Record<string, string[]>
  turnItems: Array<{ cardId: string; outcome: Outcome }>
  streak: number
  turnNumber: number
  estimatedRounds?: number
  targetRounds?: number
  roundNumber?: number
  scoreAtTurnStart?: number
  turnBet?: TurnBetState | null
  sideRequestsEnabled?: boolean
  turnSideRequest?: TurnSideRequestState | null
  usedSideRequestIds?: string[]
  completedTurns: CharadesTurnRecord[]
}

export interface InProgressAlphabetDoc {
  gameId: string
  gameType: 'alphabet'
  phase: Exclude<GamePhase, 'SETUP'>
  startedAt: number
  updatedAt: number
  turnEndsAt: number | null
  teams: Team[]
  activeTeamIndex: number
  ladderLength: AlphabetSettings['ladderLength']
  startMode: AlphabetSettings['startMode']
  timerSeconds: AlphabetSettings['timerSeconds']
  strictMode: boolean
  seenIds: string[]
  slots: AlphabetTurnSlot[]
  scoreAtTurnStart: number
  sweepBonus: 0 | 3
  streak: number
  turnOutcomes: AlphabetTurnOutcome[]
  turnNumber: number
  loopSerial: number
  roundStartIndex?: number
  estimatedRounds?: number
  targetRounds?: number
  roundNumber?: number
  turnBet?: TurnBetState | null
  sideRequestsEnabled?: boolean
  turnSideRequest?: TurnSideRequestState | null
  usedSideRequestIds?: string[]
  completedTurns: AlphabetTurnRecord[]
}

export interface InProgressGiftsDoc {
  gameId: string
  gameType: 'gifts'
  phase: Exclude<GiftGameState['phase'], 'SETUP'>
  startedAt: number
  updatedAt: number
  roundNumber: number
  turnNumber: number
  pickerMode: GiftPickerMode
  settings: GiftSettings
  players: GiftPlayer[]
  gifts: GiftBox[]
  activePlayerId: string | null
  nextPlayerOverrideId: string | null
  pendingGiftId: string | null
  activeTwist: ActiveTwist | null
  lastTwistKind: ActiveTwist['kind'] | null
  usedDareIds: string[]
  unwrapContext: GiftUnwrapContext | null
  completedTurns: GiftTurnRecord[]
  lastBanner: string | null
}
