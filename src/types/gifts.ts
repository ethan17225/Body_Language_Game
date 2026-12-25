import type { PartyTeam } from './game.ts'

export type GiftWrapStyle =
  | 'crimson'
  | 'teal'
  | 'gold'
  | 'pine'
  | 'berry'
  | 'gingerbread'

export type GiftPickerMode = 'spin' | 'hot-potato'

export type GiftDareVibe = 'cozy' | 'spicy'

export type GiftPhase =
  | 'SETUP'
  | 'PICK_PLAYER'
  | 'PICK_GIFT'
  | 'TWIST'
  | 'UNWRAP'
  | 'BONUS_PROMPT'
  | 'FINALE'

export type RibbonFateKind =
  | 'frost-shield'
  | 'santas-choice'
  | 'golden-peek'
  | 'gift-shuffle'
  | 'pass-circle'

export interface GiftPlayer {
  id: string
  name: string
  color: string
  avatar?: string
  correctGuesses: number
  totalGuesses: number
  daresCompleted: number
  daresSkipped: number
  giftsClaimedCount: number
}

export interface GiftBox {
  id: string
  number: number
  giverId: string | null
  photoUrl?: string
  wrapStyle: GiftWrapStyle
  clue: string
  label: string
  revealedContents: string
  status: 'wrapped' | 'opened'
  ownerId: string | null
  shielded: boolean
  swapCount: number
  guessedGiverId: string | null
  guessCorrect: boolean | null
}

export interface GiftSettings {
  defaultPickerMode: GiftPickerMode
  dareVibe: GiftDareVibe
  enableDares: boolean
  enableKeepOrTrade: boolean
  enableRibbonCards: boolean
  enableGuessGiver: boolean
}

export interface GiftDarePrompt {
  id: string
  vibe: GiftDareVibe
  en: string
  vi: string
  emoji: string
  seconds: number
}

export type ActiveTwist =
  | {
      kind: 'dare'
      prompt: GiftDarePrompt
      status: 'pending' | 'done' | 'skipped'
    }
  | {
      kind: 'keep-or-trade'
      resolved: boolean
      actionTaken: 'kept' | 'swapped-wrapped' | 'stole-opened' | null
    }
  | {
      kind: 'ribbon'
      fate: RibbonFateKind
      titleEn: string
      titleVi: string
      descEn: string
      descVi: string
      resolved: boolean
    }
  | {
      kind: 'emergency-swap'
      resolved: boolean
    }

export interface GiftUnwrapContext {
  unwrapperId: string
  stolenByPlayerId: string | null
  stolenGiftId: string | null
  step: 'ready' | 'guess' | 'revealed'
}

export interface GiftTurnRecord {
  turnNumber: number
  roundNumber: number
  playerId: string
  playerName: string
  playerColor: string
  giftId: string
  giftNumber: number
  giverId: string | null
  giverName: string
  twistKind: ActiveTwist['kind'] | 'none'
  twistSummary: string
  guessedGiverId: string | null
  guessCorrect: boolean | null
  revealedContents: string
}

export interface GiftSavedSetup {
  players: Array<{
    id: string
    name: string
    color: string
    avatar?: string
  }>
  settings: GiftSettings
}

export interface GiftGameState {
  phase: GiftPhase
  gameId: string | null
  startedAt: number | null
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

export type GiftAction =
  | { type: 'ADD_PLAYER' }
  | { type: 'REMOVE_PLAYER'; playerId: string }
  | { type: 'RENAME_PLAYER'; playerId: string; name: string }
  | {
      type: 'UPDATE_PLAYER'
      playerId: string
      patch: { name?: string; color?: string; avatar?: string | null }
    }
  | { type: 'IMPORT_PARTY_TEAMS'; teams: readonly PartyTeam[] }
  | {
      type: 'ADD_GIFT'
      giverId: string | null
      photoUrl?: string
      wrapStyle: GiftWrapStyle
      clue: string
      label: string
    }
  | { type: 'REMOVE_GIFT'; giftId: string }
  | { type: 'CLEAR_GIFTS' }
  | { type: 'SET_SETTINGS'; patch: Partial<GiftSettings> }
  | { type: 'START_GAME' }
  | { type: 'SET_PICKER_MODE'; mode: GiftPickerMode }
  | { type: 'SELECT_ACTIVE_PLAYER'; playerId: string }
  | { type: 'TAP_GIFT'; giftId: string }
  | { type: 'RESOLVE_DARE'; status: 'done' | 'skipped' }
  | { type: 'KEEP_GIFT' }
  | { type: 'SWAP_WRAPPED_GIFT'; targetGiftId: string }
  | { type: 'STEAL_OPENED_GIFT'; targetGiftId: string }
  | {
      type: 'RESOLVE_RIBBON'
      choice?:
        | { action: 'ack' }
        | { action: 'santas-choice'; nextPlayerId: string }
        | { action: 'gift-shuffle'; firstGiftId: string; secondGiftId: string }
        | { action: 'pass-circle'; direction: 'left' | 'right' }
    }
  | { type: 'RESOLVE_EMERGENCY_SWAP'; targetGiftId: string }
  | { type: 'FORCE_UNWRAP_OWN' }
  | { type: 'UNWRAP_GIFT' }
  | { type: 'SET_GIFT_CONTENTS'; giftId: string; contents: string }
  | { type: 'SUBMIT_GIVER_GUESS'; guessedGiverId: string | null }
  | { type: 'ADVANCE_TURN' }
  | { type: 'START_BONUS_ROUND' }
  | { type: 'FINISH_GAME' }
  | { type: 'PLAY_AGAIN' }
  | { type: 'END_GAME' }
  | { type: 'HYDRATE_IN_PROGRESS'; state: GiftGameState }
