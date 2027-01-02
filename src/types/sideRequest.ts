export type SideRequestEffort = 'quick' | 'medium' | 'medium-high' | 'high'

export interface SideRequestPrompt {
  id: string
  effort: SideRequestEffort
  seconds: number
  emoji: string
  titleEn: string
  titleVi: string
  descEn: string
  descVi: string
}

export type SideRequestStatus = 'offered' | 'active' | 'completed' | 'failed' | 'refused'

export interface SideRequestOffer {
  promptId: string
  effort: SideRequestEffort
  seconds: number
  emoji: string
  titleEn: string
  titleVi: string
  descEn: string
  descVi: string
  rewardPoints: number
  rewardReason: string
}

export interface TurnSideRequestState {
  offer: SideRequestOffer
  status: SideRequestStatus
  pausedRemainingMs: number | null
  challengeEndsAt: number | null
}

export interface SideRequestTurnSummary {
  promptId: string
  emoji: string
  titleEn: string
  titleVi: string
  status: 'completed' | 'failed' | 'refused'
  rewardPoints: number
  awardedPoints: number
}
