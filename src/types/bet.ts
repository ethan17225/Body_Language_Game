export type AllInGoalKind = 'points' | 'streak'

export interface AllInBetOffer {
  kind: AllInGoalKind
  target: number
  reason: string
  deficit: number
  leaderName: string | null
  isLeader: boolean
  isTiedForLead: boolean
}

export type AllInBetStatus = 'pending' | 'accepted' | 'declined'

export interface TurnBetState {
  offer: AllInBetOffer
  status: AllInBetStatus
}

export interface BetTurnSummary {
  kind: AllInGoalKind
  target: number
  accepted: boolean
  won: boolean
  rawPoints: number
  finalPoints: number
  achievedValue: number
}
