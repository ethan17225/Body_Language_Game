import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  computeAllInBetOffer,
  deriveRoundNumber,
  evaluateBetGoal,
  isFinalRound,
  isLastTurnOfFinalRound,
  settleBetPoints,
  validRounds,
} from './allInBet.ts'
import type { TurnBetState } from '../types/bet.ts'
import type { Team } from '../types/game.ts'

const teams: Team[] = [
  { id: 'a', name: 'Crimson', color: '#C93834', score: 18 },
  { id: 'b', name: 'Glacier', color: '#2C7689', score: 10 },
]

describe('allInBet helpers', () => {
  it('validates round counts and derives round numbers accurately', () => {
    assert.equal(validRounds(3), 3)
    assert.equal(validRounds(1), 1)
    assert.equal(validRounds(20), 20)
    assert.equal(validRounds(0), null)
    assert.equal(validRounds(21), null)
    assert.equal(validRounds(Number.NaN), null)

    assert.equal(deriveRoundNumber(1, 2), 1)
    assert.equal(deriveRoundNumber(2, 2), 1)
    assert.equal(deriveRoundNumber(3, 2), 2)
    assert.equal(deriveRoundNumber(4, 3), 2)
    assert.equal(isFinalRound(3, 3), true)
    assert.equal(isFinalRound(2, 3), false)
    assert.equal(isLastTurnOfFinalRound(3, 3, 1, 2), true)
    assert.equal(isLastTurnOfFinalRound(3, 3, 0, 2), false)
  })
})

describe('computeAllInBetOffer', () => {
  it('generates sane Round 1 priors across timers and alphabet ladders', () => {
    const c30Pts = computeAllInBetOffer({
      gameType: 'charades',
      teams,
      activeTeamId: 'b',
      completedTurns: [],
      timerSeconds: 30,
      rand: () => 0.1,
    })
    assert.equal(c30Pts.kind, 'points')
    assert.ok(c30Pts.target >= 4 && c30Pts.target <= 12)

    const c120Streak = computeAllInBetOffer({
      gameType: 'charades',
      teams,
      activeTeamId: 'b',
      completedTurns: [],
      timerSeconds: 120,
      rand: () => 0.9,
    })
    assert.equal(c120Streak.kind, 'streak')
    assert.ok(c120Streak.target >= 3 && c120Streak.target <= 8)

    const a7Pts = computeAllInBetOffer({
      gameType: 'alphabet',
      teams,
      activeTeamId: 'b',
      completedTurns: [],
      timerSeconds: 45,
      ladderLength: 7,
      rand: () => 0.1,
    })
    assert.equal(a7Pts.kind, 'points')
    assert.ok(a7Pts.target >= 4 && a7Pts.target <= 9)

    const a26Pts = computeAllInBetOffer({
      gameType: 'alphabet',
      teams,
      activeTeamId: 'b',
      completedTurns: [],
      timerSeconds: 120,
      ladderLength: 26,
      rand: () => 0.1,
    })
    assert.equal(a26Pts.kind, 'points')
    assert.ok(a26Pts.target >= 10)
  })

  it('scales dynamically with room pace and differentiates trailing vs leading teams', () => {
    const lowPace = [
      { teamId: 'a', points: 4, rawPoints: 4, bestStreak: 2 },
      { teamId: 'b', points: 3, rawPoints: 3, bestStreak: 2 },
      { teamId: 'a', points: 4, rawPoints: 4, bestStreak: 2 },
      { teamId: 'b', points: 3, rawPoints: 3, bestStreak: 2 },
    ]
    const highPace = [
      { teamId: 'a', points: 14, rawPoints: 14, bestStreak: 5 },
      { teamId: 'b', points: 12, rawPoints: 12, bestStreak: 4 },
      { teamId: 'a', points: 15, rawPoints: 15, bestStreak: 5 },
      { teamId: 'b', points: 13, rawPoints: 13, bestStreak: 5 },
    ]
    const lowOffer = computeAllInBetOffer({
      gameType: 'charades',
      teams: [
        { id: 'a', name: 'Crimson', color: '#C93834', score: 8 },
        { id: 'b', name: 'Glacier', color: '#2C7689', score: 6 },
      ],
      activeTeamId: 'b',
      completedTurns: lowPace,
      timerSeconds: 60,
      rand: () => 0.1,
    })
    const highOffer = computeAllInBetOffer({
      gameType: 'charades',
      teams: [
        { id: 'a', name: 'Crimson', color: '#C93834', score: 29 },
        { id: 'b', name: 'Glacier', color: '#2C7689', score: 25 },
      ],
      activeTeamId: 'b',
      completedTurns: highPace,
      timerSeconds: 60,
      rand: () => 0.1,
    })
    assert.ok(highOffer.target > lowOffer.target)

    const tiedOffer = computeAllInBetOffer({
      gameType: 'charades',
      teams: [
        { id: 'a', name: 'Crimson', color: '#C93834', score: 20 },
        { id: 'b', name: 'Glacier', color: '#2C7689', score: 20 },
      ],
      activeTeamId: 'a',
      completedTurns: highPace,
      timerSeconds: 60,
      rand: () => 0.1,
    })
    const leaderOffer = computeAllInBetOffer({
      gameType: 'charades',
      teams: [
        { id: 'a', name: 'Crimson', color: '#C93834', score: 29 },
        { id: 'b', name: 'Glacier', color: '#2C7689', score: 20 },
      ],
      activeTeamId: 'a',
      completedTurns: highPace,
      timerSeconds: 60,
      rand: () => 0.1,
    })
    assert.equal(tiedOffer.isTiedForLead, true)
    assert.equal(leaderOffer.isLeader, true)
    assert.ok(leaderOffer.target >= highOffer.target)
  })

  it('uses rawPoints for historical baselines so prior ×2/÷2 overtime bets do not skew targets', () => {
    const overtimeTurns = [
      { teamId: 'a', points: 40, rawPoints: 10, bestStreak: 3 },
      { teamId: 'b', points: 5, rawPoints: 10, bestStreak: 3 },
      { teamId: 'a', points: 20, rawPoints: 10, bestStreak: 3 },
      { teamId: 'b', points: 5, rawPoints: 10, bestStreak: 3 },
    ]
    const cleanTurns = overtimeTurns.map((t) => ({ ...t, points: t.rawPoints }))
    const otOffer = computeAllInBetOffer({
      gameType: 'charades',
      teams: [
        { id: 'a', name: 'Crimson', color: '#C93834', score: 20 },
        { id: 'b', name: 'Glacier', color: '#2C7689', score: 20 },
      ],
      activeTeamId: 'b',
      completedTurns: overtimeTurns,
      timerSeconds: 60,
      rand: () => 0.1,
    })
    const cleanOffer = computeAllInBetOffer({
      gameType: 'charades',
      teams: [
        { id: 'a', name: 'Crimson', color: '#C93834', score: 20 },
        { id: 'b', name: 'Glacier', color: '#2C7689', score: 20 },
      ],
      activeTeamId: 'b',
      completedTurns: cleanTurns,
      timerSeconds: 60,
      rand: () => 0.1,
    })
    assert.equal(otOffer.target, cleanOffer.target)
  })
})

describe('settleBetPoints', () => {
  const ptsBet: TurnBetState = {
    offer: {
      kind: 'points',
      target: 8,
      reason: 'Trailing',
      deficit: 4,
      leaderName: 'Crimson',
      isLeader: false,
      isTiedForLead: false,
    },
    status: 'accepted',
  }

  const streakBet: TurnBetState = {
    offer: {
      kind: 'streak',
      target: 3,
      reason: 'Trailing',
      deficit: 4,
      leaderName: 'Crimson',
      isLeader: false,
      isTiedForLead: false,
    },
    status: 'accepted',
  }

  it('doubles on win and halves (floor) on miss for points goals', () => {
    assert.equal(settleBetPoints(8, ptsBet, 2).finalPoints, 16)
    assert.equal(settleBetPoints(8, ptsBet, 2).summary?.won, true)
    assert.equal(settleBetPoints(5, ptsBet, 2).finalPoints, 2)
    assert.equal(settleBetPoints(7, ptsBet, 2).finalPoints, 3)
    assert.equal(settleBetPoints(1, ptsBet, 1).finalPoints, 0)
    assert.equal(settleBetPoints(5, ptsBet, 2).summary?.won, false)
  })

  it('keeps bestStreak locked in even if a later word broke the active streak', () => {
    const res = settleBetPoints(4, streakBet, 3)
    assert.equal(res.finalPoints, 8)
    assert.equal(res.summary?.won, true)
    assert.equal(evaluateBetGoal(streakBet.offer, 4, 3).achieved, true)
  })

  it('leaves non-positive and declined/null turns unchanged', () => {
    assert.equal(settleBetPoints(0, ptsBet, 0).finalPoints, 0)
    assert.equal(settleBetPoints(-1, ptsBet, 0).finalPoints, -1)
    assert.equal(settleBetPoints(-1, ptsBet, 0).summary?.won, false)
    assert.equal(settleBetPoints(5, { ...ptsBet, status: 'declined' }, 1).finalPoints, 5)
    assert.equal(settleBetPoints(5, null, 1).finalPoints, 5)
    assert.equal(settleBetPoints(5, null, 1).summary, null)
  })
})
