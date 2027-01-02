import { CATEGORY_BLITZ_TOPICS, SIDE_REQUEST_PROMPTS } from '../data/sideRequests.ts'
import type { Team } from '../types/game.ts'
import type {
  SideRequestEffort,
  SideRequestOffer,
  SideRequestTurnSummary,
  TurnSideRequestState,
} from '../types/sideRequest.ts'

export const MIN_SIDE_REQUEST_TIMER_SECONDS = 10

const EFFORT_BASE: Record<SideRequestEffort, number> = {
  quick: 2,
  medium: 3,
  'medium-high': 4,
  high: 5,
}

const EFFORT_SHARE: Record<SideRequestEffort, number> = {
  quick: 0.25,
  medium: 0.35,
  'medium-high': 0.45,
  high: 0.58,
}

export interface SideRequestPaceSample {
  points: number
  rawPoints?: number
  sideRequest?: { awardedPoints: number }
}

export interface ComputeSideRequestRewardInput {
  effort: SideRequestEffort
  gameType: 'charades' | 'alphabet'
  teams: readonly Team[]
  activeTeamId: string
  completedTurns: readonly SideRequestPaceSample[]
  timerSeconds: number
  ladderLength?: 7 | 10 | 26
}

export interface CreateSideRequestOfferInput {
  gameType: 'charades' | 'alphabet'
  teams: readonly Team[]
  activeTeamId: string
  completedTurns: readonly SideRequestPaceSample[]
  timerSeconds: number
  ladderLength?: 7 | 10 | 26
  usedPromptIds: readonly string[]
  rand: () => number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function pickIndex(length: number, rand: () => number): number {
  if (length <= 1) return 0
  const r = Number.isFinite(rand()) ? Math.max(0, Math.min(0.999999, rand())) : 0
  return Math.floor(r * length)
}

export function computeSideRequestReward(input: ComputeSideRequestRewardInput): {
  rewardPoints: number
  rewardReason: string
} {
  const { effort, gameType, teams, activeTeamId, completedTurns, timerSeconds, ladderLength } = input
  const safeTimer = Math.max(1, Number.isFinite(timerSeconds) ? timerSeconds : 60)
  const L = ladderLength ?? 10

  const priorPts =
    gameType === 'alphabet'
      ? clamp(Math.min(safeTimer / 9, L * 0.72), 4, Math.max(4, L * 1.1))
      : clamp(safeTimer / 8.5, 4, 24)

  const samples = completedTurns.map((t) =>
    Math.max(0, t.rawPoints ?? t.points - (t.sideRequest?.awardedPoints ?? 0)),
  )
  const roomAvgPts =
    samples.length > 0 ? samples.reduce((sum, v) => sum + v, 0) / samples.length : priorPts
  const weight = Math.min(1, completedTurns.length / Math.max(2, teams.length * 1.5))
  const expectedTurnPts = weight * roomAvgPts + (1 - weight) * priorPts

  const baseScaled = 0.45 * EFFORT_BASE[effort] + 0.55 * (expectedTurnPts * EFFORT_SHARE[effort])

  const leaderScore = teams.length > 0 ? Math.max(...teams.map((t) => t.score)) : 0
  const activeScore = teams.find((t) => t.id === activeTeamId)?.score ?? 0
  const deficit = Math.max(0, leaderScore - activeScore)
  const comebackBonus =
    deficit <= 0
      ? 0
      : deficit >= Math.max(6, Math.round(expectedTurnPts))
        ? 2
        : deficit >= 3
          ? 1
          : 0

  const minPts = effort === 'high' ? 3 : effort === 'medium-high' ? 2 : 1
  const maxPts = Math.min(12, Math.max(EFFORT_BASE[effort] + 2, Math.round(expectedTurnPts * 0.7)))
  const rewardPoints = clamp(Math.round(baseScaled) + comebackBonus, minPts, maxPts)

  const rewardReason =
    comebackBonus > 0
      ? `Includes +${comebackBonus} comeback boost`
      : effort === 'high'
        ? 'Full stamina bonus · scaled to match pace'
        : effort === 'medium-high'
          ? 'High-effort bonus · scaled to match pace'
          : `Scaled to your ${safeTimer}s round pace`

  return { rewardPoints, rewardReason }
}

export function createSideRequestOffer(input: CreateSideRequestOfferInput): {
  offer: SideRequestOffer
  nextUsedIds: string[]
} {
  const { usedPromptIds, rand } = input
  const usedSet = new Set(usedPromptIds)
  let pool = SIDE_REQUEST_PROMPTS.filter((prompt) => !usedSet.has(prompt.id))
  let recycling = false

  if (pool.length === 0) {
    recycling = true
    const lastUsed = usedPromptIds[usedPromptIds.length - 1]
    pool =
      SIDE_REQUEST_PROMPTS.length > 1 && lastUsed
        ? SIDE_REQUEST_PROMPTS.filter((prompt) => prompt.id !== lastUsed)
        : [...SIDE_REQUEST_PROMPTS]
  }

  const picked = pool[pickIndex(pool.length, rand)] ?? SIDE_REQUEST_PROMPTS[0]!
  const nextUsedIds = recycling ? [picked.id] : [...usedPromptIds, picked.id]

  let descEn = picked.descEn
  let descVi = picked.descVi
  if (picked.id === 'category-blitz') {
    const topic = CATEGORY_BLITZ_TOPICS[pickIndex(CATEGORY_BLITZ_TOPICS.length, rand)]!
    descEn = `Name 10 items in this category within 20 seconds without repeating: ${topic.en}.`
    descVi = `Kể tên 10 thứ thuộc chủ đề này trong 20 giây không lặp lại: ${topic.vi}.`
  }

  const { rewardPoints, rewardReason } = computeSideRequestReward({
    effort: picked.effort,
    gameType: input.gameType,
    teams: input.teams,
    activeTeamId: input.activeTeamId,
    completedTurns: input.completedTurns,
    timerSeconds: input.timerSeconds,
    ladderLength: input.ladderLength,
  })

  return {
    offer: {
      promptId: picked.id,
      effort: picked.effort,
      seconds: picked.seconds,
      emoji: picked.emoji,
      titleEn: picked.titleEn,
      titleVi: picked.titleVi,
      descEn,
      descVi,
      rewardPoints,
      rewardReason,
    },
    nextUsedIds,
  }
}

export function sideRequestBonusPoints(
  sideRequest: TurnSideRequestState | null | undefined,
): number {
  return sideRequest?.status === 'completed' ? sideRequest.offer.rewardPoints : 0
}

export function isSideRequestBlocking(
  sideRequest: TurnSideRequestState | null | undefined,
): boolean {
  return sideRequest != null && (sideRequest.status === 'offered' || sideRequest.status === 'active')
}

export function toSideRequestSummary(
  sideRequest: TurnSideRequestState | null | undefined,
): SideRequestTurnSummary | undefined {
  if (!sideRequest) return undefined
  if (
    sideRequest.status !== 'completed' &&
    sideRequest.status !== 'failed' &&
    sideRequest.status !== 'refused'
  ) {
    return undefined
  }
  return {
    promptId: sideRequest.offer.promptId,
    emoji: sideRequest.offer.emoji,
    titleEn: sideRequest.offer.titleEn,
    titleVi: sideRequest.offer.titleVi,
    status: sideRequest.status,
    rewardPoints: sideRequest.offer.rewardPoints,
    awardedPoints: sideRequest.status === 'completed' ? sideRequest.offer.rewardPoints : 0,
  }
}
