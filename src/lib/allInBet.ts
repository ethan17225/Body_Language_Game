import type { AllInBetOffer, AllInGoalKind, BetTurnSummary, TurnBetState } from '../types/bet.ts'
import type { Outcome, Team } from '../types/game.ts'

export const DEFAULT_ESTIMATED_ROUNDS = 3
export const MIN_ROUNDS = 1
export const MAX_ROUNDS = 20
export const ROUND_PRESETS = [2, 3, 4, 5] as const

export interface HistoricalTurnSample {
  teamId: string
  points: number
  rawPoints?: number
  bestStreak?: number
  streakBonus?: number
  solved?: number
  items?: readonly { outcome: Outcome }[]
}

export interface ComputeAllInBetInput {
  gameType: 'charades' | 'alphabet'
  teams: readonly Team[]
  activeTeamId: string
  completedTurns: readonly HistoricalTurnSample[]
  timerSeconds: number
  ladderLength?: 7 | 10 | 26
  rand: () => number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function validRounds(value: unknown): number | null {
  const num = typeof value === 'number' ? Math.round(value) : Number.NaN
  if (!Number.isFinite(num) || num < MIN_ROUNDS || num > MAX_ROUNDS) return null
  return num
}

export function deriveRoundNumber(turnNumber: number, teamCount: number): number {
  const safeTeams = Math.max(1, teamCount)
  return Math.floor(Math.max(0, turnNumber - 1) / safeTeams) + 1
}

export function isFinalRound(roundNumber: number, targetRounds: number): boolean {
  return roundNumber === targetRounds
}

export function isLastTurnOfFinalRound(
  roundNumber: number,
  targetRounds: number,
  activeTeamIndex: number,
  teamCount: number,
): boolean {
  return roundNumber === targetRounds && activeTeamIndex === Math.max(0, teamCount - 1)
}

export function bestStreakFromOutcomes(outcomes: readonly { outcome: Outcome }[]): number {
  let best = 0
  let cur = 0
  for (const entry of outcomes) {
    if (entry.outcome === 'got-it') {
      cur += 1
      if (cur > best) best = cur
    } else {
      cur = 0
    }
  }
  return best
}

export function estimateHistoricalBestStreak(turn: HistoricalTurnSample): number {
  if (typeof turn.bestStreak === 'number' && Number.isFinite(turn.bestStreak) && turn.bestStreak >= 0) {
    return Math.trunc(turn.bestStreak)
  }
  if (Array.isArray(turn.items)) {
    return bestStreakFromOutcomes(turn.items)
  }
  const streakBonus =
    typeof turn.streakBonus === 'number' && Number.isFinite(turn.streakBonus) ? turn.streakBonus : 0
  if (streakBonus >= 6) return 5
  if (streakBonus >= 3) return 4
  if (streakBonus >= 1) return 3
  const solved = typeof turn.solved === 'number' && Number.isFinite(turn.solved) ? turn.solved : 0
  return Math.min(2, Math.max(0, Math.trunc(solved)))
}

function mean(values: readonly number[], fallback: number): number {
  if (values.length === 0) return fallback
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

export function computeAllInBetOffer(input: ComputeAllInBetInput): AllInBetOffer {
  const { gameType, teams, activeTeamId, completedTurns, timerSeconds, ladderLength, rand } = input
  const safeTimer = Math.max(1, Number.isFinite(timerSeconds) ? timerSeconds : 60)
  const L = ladderLength ?? 10

  const leaderScore = teams.length > 0 ? Math.max(...teams.map((t) => t.score)) : 0
  const leaders = teams.filter((t) => t.score === leaderScore)
  const active = teams.find((t) => t.id === activeTeamId)
  const deficit = Math.max(0, leaderScore - (active?.score ?? 0))
  const isLeader = deficit === 0 && leaders.length === 1
  const isTiedForLead = deficit === 0 && leaders.length > 1
  const leaderName = deficit > 0 ? (leaders[0]?.name ?? null) : null

  const priorPts =
    gameType === 'alphabet'
      ? clamp(Math.round(Math.min(safeTimer / 9, L * 0.72)), 4, Math.max(4, Math.floor(L * 1.1)))
      : clamp(Math.round(safeTimer / 8.5), 4, 24)
  const priorStreak =
    gameType === 'alphabet'
      ? clamp(
          Math.round(Math.min(safeTimer / 18, L * 0.38)),
          2,
          Math.max(2, Math.min(6, Math.floor(L * 0.55))),
        )
      : clamp(Math.round(safeTimer / 20), 2, 6)

  const weight = Math.min(1, completedTurns.length / Math.max(2, teams.length * 1.5))

  const allRawPts = completedTurns.map((t) => Math.max(0, t.rawPoints ?? t.points))
  const teamRawPts = completedTurns
    .filter((t) => t.teamId === activeTeamId)
    .map((t) => Math.max(0, t.rawPoints ?? t.points))
  const roomAvgPts = mean(allRawPts, priorPts)
  const teamAvgPts = mean(teamRawPts, roomAvgPts)
  const blendedPts = teamRawPts.length > 0 ? 0.55 * roomAvgPts + 0.45 * teamAvgPts : roomAvgPts
  const expectedPts = weight * blendedPts + (1 - weight) * priorPts

  const allStreaks = completedTurns.map((t) => estimateHistoricalBestStreak(t))
  const teamStreaks = completedTurns
    .filter((t) => t.teamId === activeTeamId)
    .map((t) => estimateHistoricalBestStreak(t))
  const roomAvgStreak = mean(allStreaks, priorStreak)
  const teamAvgStreak = mean(teamStreaks, roomAvgStreak)
  const blendedStreak =
    teamStreaks.length > 0 ? 0.55 * roomAvgStreak + 0.45 * teamAvgStreak : roomAvgStreak
  const expectedStreak = weight * blendedStreak + (1 - weight) * priorStreak

  const ptsMult = deficit > 0 ? 1.18 : isTiedForLead ? 1.22 : 1.3
  let pts = Math.round(expectedPts * ptsMult)
  if (deficit > 0) {
    const comebackTarget = Math.ceil((deficit + 1) / 2)
    if (
      comebackTarget >= Math.round(expectedPts * 1.05) &&
      comebackTarget <= Math.round(expectedPts * 1.38)
    ) {
      pts = Math.round(0.5 * pts + 0.5 * comebackTarget)
    }
  }
  const minPts = safeTimer < 25 ? 3 : 4
  const maxPts =
    gameType === 'alphabet'
      ? Math.max(minPts, Math.floor(L * 1.35))
      : Math.max(minPts, Math.round(Math.max(expectedPts * 1.65, safeTimer / 3)))
  const pointsTarget = clamp(pts, minPts, maxPts)

  const streakBump = deficit > 0 ? 0.85 : isTiedForLead ? 1.05 : 1.35
  const minStreak = safeTimer < 25 ? 2 : 3
  const maxStreak =
    gameType === 'alphabet'
      ? Math.max(minStreak, Math.min(8, Math.floor(L * 0.7)))
      : Math.max(minStreak, Math.min(8, Math.floor(safeTimer / 8)))
  const streakTarget = clamp(Math.round(expectedStreak + streakBump), minStreak, maxStreak)

  const kind: AllInGoalKind = rand() < 0.5 ? 'points' : 'streak'
  const target = kind === 'points' ? pointsTarget : streakTarget

  const reason =
    deficit > 0 && leaderName
      ? `${deficit} pts behind ${leaderName} — ×2 to close the gap`
      : isTiedForLead
        ? 'Tied at the top — steal the crown'
        : 'Leading the pack — prove it for ×2'

  return {
    kind,
    target,
    reason,
    deficit,
    leaderName,
    isLeader,
    isTiedForLead,
  }
}

export function evaluateBetGoal(
  offer: AllInBetOffer,
  rawPoints: number,
  bestStreak: number,
): { achieved: boolean; achievedValue: number } {
  const achievedValue = offer.kind === 'points' ? Math.max(0, rawPoints) : Math.max(0, bestStreak)
  return {
    achieved: achievedValue >= offer.target,
    achievedValue,
  }
}

export function settleBetPoints(
  rawPoints: number,
  bet: TurnBetState | null,
  bestStreak: number,
): { finalPoints: number; summary: BetTurnSummary | null } {
  if (!bet) {
    return { finalPoints: rawPoints, summary: null }
  }
  const { achieved, achievedValue } = evaluateBetGoal(bet.offer, rawPoints, bestStreak)
  if (bet.status !== 'accepted') {
    return {
      finalPoints: rawPoints,
      summary: {
        kind: bet.offer.kind,
        target: bet.offer.target,
        accepted: false,
        won: false,
        rawPoints,
        finalPoints: rawPoints,
        achievedValue,
      },
    }
  }
  let finalPoints: number
  if (rawPoints <= 0) {
    finalPoints = rawPoints
  } else if (achieved) {
    finalPoints = rawPoints * 2
  } else {
    finalPoints = Math.floor(rawPoints / 2)
  }
  const won = rawPoints > 0 && achieved
  return {
    finalPoints,
    summary: {
      kind: bet.offer.kind,
      target: bet.offer.target,
      accepted: true,
      won,
      rawPoints,
      finalPoints,
      achievedValue,
    },
  }
}
