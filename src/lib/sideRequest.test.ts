import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SIDE_REQUEST_PROMPTS } from '../data/sideRequests.ts'
import {
  computeSideRequestReward,
  createSideRequestOffer,
  isSideRequestBlocking,
  sideRequestBonusPoints,
  toSideRequestSummary,
} from './sideRequest.ts'
import type { Team } from '../types/game.ts'

const teams: Team[] = [
  { id: 'a', name: 'Crimson', color: '#C93834', score: 0 },
  { id: 'b', name: 'Glacier', color: '#2C7689', score: 0 },
]

describe('sideRequests data & reward calculation', () => {
  it('ships all 8 bilingual side request prompts including the 4 Skyla dog challenges', () => {
    assert.equal(SIDE_REQUEST_PROMPTS.length, 8)
    const ids = new Set(SIDE_REQUEST_PROMPTS.map((p) => p.id))
    assert.equal(ids.size, 8)
    for (const expected of [
      'sing-song',
      'exercise-burst',
      'one-leg-statue',
      'category-blitz',
      'hold-skyla',
      'call-skyla',
      'skyla-selfie',
      'skyla-stare',
    ]) {
      assert.equal(ids.has(expected), true, `missing prompt ${expected}`)
    }
    for (const prompt of SIDE_REQUEST_PROMPTS) {
      assert.ok(prompt.titleEn.length > 0 && prompt.titleVi.length > 0)
      assert.ok(prompt.descEn.length > 0 && prompt.descVi.length > 0)
      assert.ok(prompt.seconds >= 10)
    }
  })

  it('scales rewards by effort tier, turn pace, and comeback deficit without inflating from past bonuses', () => {
    const quick = computeSideRequestReward({
      effort: 'quick',
      gameType: 'charades',
      teams,
      activeTeamId: 'a',
      completedTurns: [],
      timerSeconds: 60,
    })
    const high = computeSideRequestReward({
      effort: 'high',
      gameType: 'charades',
      teams,
      activeTeamId: 'a',
      completedTurns: [],
      timerSeconds: 60,
    })
    assert.ok(high.rewardPoints > quick.rewardPoints)

    const trailingTeams: Team[] = [
      { id: 'a', name: 'Crimson', color: '#C93834', score: 4 },
      { id: 'b', name: 'Glacier', color: '#2C7689', score: 15 },
    ]
    const comeback = computeSideRequestReward({
      effort: 'medium',
      gameType: 'charades',
      teams: trailingTeams,
      activeTeamId: 'a',
      completedTurns: [{ points: 10 }, { points: 8 }],
      timerSeconds: 60,
    })
    const leader = computeSideRequestReward({
      effort: 'medium',
      gameType: 'charades',
      teams: trailingTeams,
      activeTeamId: 'b',
      completedTurns: [{ points: 10 }, { points: 8 }],
      timerSeconds: 60,
    })
    assert.ok(comeback.rewardPoints > leader.rewardPoints)
    assert.match(comeback.rewardReason, /comeback/i)

    // Side-request bonus included in turn.points must not inflate future rewards when rawPoints is absent
    const withoutBonus = computeSideRequestReward({
      effort: 'medium',
      gameType: 'charades',
      teams,
      activeTeamId: 'a',
      completedTurns: [{ points: 6 }, { points: 6 }],
      timerSeconds: 60,
    })
    const withSideBonus = computeSideRequestReward({
      effort: 'medium',
      gameType: 'charades',
      teams,
      activeTeamId: 'a',
      completedTurns: [
        { points: 12, sideRequest: { awardedPoints: 6 } },
        { points: 12, sideRequest: { awardedPoints: 6 } },
      ],
      timerSeconds: 60,
    })
    assert.equal(withSideBonus.rewardPoints, withoutBonus.rewardPoints)
  })

  it('cycles through unseen prompts before recycling and attaches a topic to category-blitz', () => {
    const usedIds: string[] = []
    for (let i = 0; i < SIDE_REQUEST_PROMPTS.length; i += 1) {
      const { offer, nextUsedIds } = createSideRequestOffer({
        gameType: 'charades',
        teams,
        activeTeamId: 'a',
        completedTurns: [],
        timerSeconds: 60,
        usedPromptIds: usedIds,
        rand: () => 0,
      })
      assert.equal(usedIds.includes(offer.promptId), false)
      if (offer.promptId === 'category-blitz') {
        assert.match(offer.descEn, /: .+\.$/)
        assert.match(offer.descVi, /: .+\.$/)
      }
      usedIds.length = 0
      usedIds.push(...nextUsedIds)
    }
    assert.equal(usedIds.length, SIDE_REQUEST_PROMPTS.length)

    // Next offer recycles cleanly and avoids repeating the last-used prompt immediately
    const lastUsed = usedIds[usedIds.length - 1]
    const recycled = createSideRequestOffer({
      gameType: 'charades',
      teams,
      activeTeamId: 'a',
      completedTurns: [],
      timerSeconds: 60,
      usedPromptIds: usedIds,
      rand: () => 0,
    })
    assert.notEqual(recycled.offer.promptId, lastUsed)
    assert.deepEqual(recycled.nextUsedIds, [recycled.offer.promptId])
  })

  it('computes blocking state, bonus points, and settled summaries accurately', () => {
    const { offer } = createSideRequestOffer({
      gameType: 'alphabet',
      teams,
      activeTeamId: 'a',
      completedTurns: [],
      timerSeconds: 60,
      ladderLength: 10,
      usedPromptIds: [],
      rand: () => 0,
    })

    const offered = { offer, status: 'offered' as const, pausedRemainingMs: 30_000, challengeEndsAt: null }
    assert.equal(isSideRequestBlocking(offered), true)
    assert.equal(sideRequestBonusPoints(offered), 0)
    assert.equal(toSideRequestSummary(offered), undefined)

    const completed = { offer, status: 'completed' as const, pausedRemainingMs: null, challengeEndsAt: null }
    assert.equal(isSideRequestBlocking(completed), false)
    assert.equal(sideRequestBonusPoints(completed), offer.rewardPoints)
    assert.equal(toSideRequestSummary(completed)?.awardedPoints, offer.rewardPoints)

    const failed = { offer, status: 'failed' as const, pausedRemainingMs: null, challengeEndsAt: null }
    assert.equal(sideRequestBonusPoints(failed), 0)
    assert.equal(toSideRequestSummary(failed)?.status, 'failed')
    assert.equal(toSideRequestSummary(failed)?.awardedPoints, 0)
  })
})
