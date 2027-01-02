import type { TurnBetState } from './bet.ts'
import type { Difficulty, GamePhase, Outcome, PartyTeam, Team } from './game.ts'
import type { TurnSideRequestState } from './sideRequest.ts'
import type { AlphabetTurnRecord } from './storage.ts'

export type AlphabetLetterStatus = 'upcoming' | 'current' | 'got-it' | 'passed' | 'foul'

export interface AlphabetWord {
  id: string
  letter: string
  word: string
  vi: string
  category: string
  difficulty: Difficulty
}

export interface AlphabetTurnSlot {
  letter: string
  word: AlphabetWord
  status: AlphabetLetterStatus
}

export interface AlphabetSettings {
  ladderLength: 7 | 10 | 26
  startMode: 'random' | 'A'
  timerSeconds: 45 | 60 | 90 | 120
  strictMode: boolean
}

export interface AlphabetSaved extends AlphabetSettings {
  seenIds: string[]
  estimatedRounds?: number
  sideRequestsEnabled?: boolean
}

export interface AlphabetTurnOutcome {
  slotIndex: number
  outcome: Outcome
}

export interface AlphabetUndo {
  slots: AlphabetTurnSlot[]
  seenIds: string[]
  score: number
  sweepBonus: 0 | 3
  streak: number
  turnOutcomes: AlphabetTurnOutcome[]
  loopSerial: number
}

export interface AlphabetState extends AlphabetSettings {
  phase: GamePhase
  gameId: string | null
  startedAt: number | null
  turnEndsAt: number | null
  teams: Team[]
  activeTeamIndex: number
  seenIds: string[]
  slots: AlphabetTurnSlot[]
  scoreAtTurnStart: number
  sweepBonus: 0 | 3
  streak: number
  turnOutcomes: AlphabetTurnOutcome[]
  undo: AlphabetUndo | null
  turnNumber: number
  loopSerial: number
  roundStartIndex: number
  estimatedRounds: number
  targetRounds: number
  roundNumber: number
  turnBet: TurnBetState | null
  sideRequestsEnabled: boolean
  turnSideRequest: TurnSideRequestState | null
  usedSideRequestIds: string[]
  completedTurns: AlphabetTurnRecord[]
}

export type AlphabetAction =
  | { type: 'SYNC_TEAMS'; teams: PartyTeam[] }
  | { type: 'SET_LADDER'; length: AlphabetSettings['ladderLength'] }
  | { type: 'SET_START'; mode: AlphabetSettings['startMode'] }
  | { type: 'SET_TIMER'; seconds: AlphabetSettings['timerSeconds'] }
  | { type: 'SET_ESTIMATED_ROUNDS'; rounds: number }
  | { type: 'SET_STRICT'; on: boolean }
  | { type: 'SET_SIDE_REQUESTS'; on: boolean }
  | { type: 'RESET_SEEN' }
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
  | { type: 'HYDRATE_SETUP'; saved: Partial<AlphabetSaved>; teams?: PartyTeam[] }
  | { type: 'HYDRATE_IN_PROGRESS'; state: AlphabetState }
