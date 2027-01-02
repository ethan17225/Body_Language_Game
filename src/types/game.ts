import type { TurnBetState } from './bet.ts'
import type { TurnSideRequestState } from './sideRequest.ts'
import type { CharadesTurnRecord } from './storage.ts'

export type GamePhase = 'SETUP' | 'CURTAIN' | 'PLAYING' | 'RECAP'

export type Outcome = 'got-it' | 'passed' | 'foul'

export type Difficulty = 'easy' | 'medium' | 'hard'

export interface Team {
  id: string
  name: string
  color: string
  avatar?: string
  score: number
}

/** Names, colors, and pictures shared by both games. Scores stay on each game's own team list. */
export interface PartyTeam {
  id: string
  name: string
  color: string
  avatar?: string
}

export interface WordCard {
  id: string
  text: string
  vi: string
  packId: string
  difficulty: Difficulty
}

export interface WordPack {
  id: string
  name: string
  emoji: string
  description: string
  words: WordCard[]
  isCustom?: boolean
}

export interface GlobalWordPack extends WordPack {
  isCustom: boolean
  order: number
  updatedAt: number
}

export interface CustomPackMeta {
  id: string
  name: string
  emoji: string
  description: string
}

export interface WordOverride {
  text: string
  vi: string
  difficulty: Difficulty
}

export interface WordLibraryData {
  customPacks: CustomPackMeta[]
  addedWords: WordCard[]
  wordOverrides: Record<string, WordOverride>
  deletedWordIds: string[]
}

export interface TurnResultItem {
  card: WordCard
  outcome: Outcome
}

export interface UndoSnap {
  deck: WordCard[]
  seenIds: string[]
  score: number
  streak: number
  turnItems: TurnResultItem[]
}

export interface GameState {
  phase: GamePhase
  gameId: string | null
  startedAt: number | null
  turnEndsAt: number | null
  teams: Team[]
  activeTeamIndex: number
  selectedPackIds: string[]
  timerSeconds: number
  strictMode: boolean
  seenIds: string[]
  deck: WordCard[]
  teamDecks: Record<string, WordCard[]>
  turnItems: TurnResultItem[]
  streak: number
  undo: UndoSnap | null
  muted: boolean
  turnNumber: number
  estimatedRounds: number
  targetRounds: number
  roundNumber: number
  scoreAtTurnStart: number
  turnBet: TurnBetState | null
  sideRequestsEnabled: boolean
  turnSideRequest: TurnSideRequestState | null
  usedSideRequestIds: string[]
  completedTurns: CharadesTurnRecord[]
}

export interface SavedSetup {
  teams: Array<Pick<Team, 'id' | 'name' | 'color' | 'avatar'>>
  selectedPackIds: string[]
  timerSeconds: number
  strictMode: boolean
  seenIds: string[]
  muted: boolean
  estimatedRounds?: number
  sideRequestsEnabled?: boolean
}

export type Action =
  | { type: 'SET_TEAM_NAME'; teamId: string; name: string }
  | { type: 'ADD_TEAM' }
  | { type: 'REMOVE_TEAM'; teamId: string }
  | { type: 'SYNC_TEAMS'; teams: PartyTeam[] }
  | { type: 'TOGGLE_PACK'; packId: string }
  | { type: 'SELECT_PACKS'; packIds: string[] }
  | { type: 'DESELECT_PACK'; packId: string }
  | { type: 'MIX_ALL' }
  | { type: 'SET_TIMER'; seconds: number }
  | { type: 'SET_ESTIMATED_ROUNDS'; rounds: number }
  | { type: 'SET_STRICT'; on: boolean }
  | { type: 'SET_SIDE_REQUESTS'; on: boolean }
  | { type: 'RESET_SEEN' }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'START_GAME' }
  | { type: 'DECIDE_BET'; accept: boolean }
  | { type: 'BEGIN_PLAYING' }
  | { type: 'TRIGGER_SIDE_REQUEST'; remainingMs: number }
  | { type: 'ACCEPT_SIDE_REQUEST' }
  | { type: 'REFUSE_SIDE_REQUEST' }
  | { type: 'START_SIDE_REQUEST_TIMER' }
  | { type: 'RESET_SIDE_REQUEST_TIMER' }
  | { type: 'COMPLETE_SIDE_REQUEST'; succeeded: boolean }
  | { type: 'RESOLVE'; outcome: Outcome }
  | { type: 'UNDO' }
  | { type: 'TIME_UP' }
  | { type: 'SKIP_TURN' }
  | { type: 'TOGGLE_RECAP'; index: number }
  | { type: 'NEXT_TEAM' }
  | { type: 'EXTEND_ROUNDS'; extraRounds: number }
  | { type: 'END_GAME' }
  | { type: 'HYDRATE_SETUP'; saved: Partial<SavedSetup> }
  | { type: 'HYDRATE_IN_PROGRESS'; state: GameState }
