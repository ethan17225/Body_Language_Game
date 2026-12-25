import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getFireStreakSpec } from './fireStreakConfig.ts'

describe('getFireStreakSpec', () => {
  it('stays inactive below streak 2 and handles invalid inputs safely', () => {
    for (const value of [-5, -1, 0, 1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const spec = getFireStreakSpec(value)
      assert.equal(spec.tier, 0)
      assert.equal(spec.active, false)
      assert.equal(spec.emberCount, 0)
      assert.equal(spec.milestoneCallout, null)
    }
  })

  it('escalates tiers, labels, scale, glow, and embers monotonically across 2..15', () => {
    const t1 = getFireStreakSpec(2)
    assert.equal(t1.tier, 1)
    assert.equal(t1.active, true)
    assert.equal(t1.label, '')
    assert.equal(t1.milestoneCallout, null)

    const t2a = getFireStreakSpec(3)
    const t2b = getFireStreakSpec(4)
    assert.equal(t2a.tier, 2)
    assert.equal(t2a.label, 'HOT!')
    assert.equal(t2a.milestoneCallout, 'HEATING UP!')
    assert.equal(t2b.tier, 2)
    assert.equal(t2b.milestoneCallout, null)

    const t3a = getFireStreakSpec(5)
    const t3b = getFireStreakSpec(6)
    assert.equal(t3a.tier, 3)
    assert.equal(t3a.label, 'ON FIRE!')
    assert.equal(t3a.milestoneCallout, 'ON FIRE!')
    assert.equal(t3b.tier, 3)

    const t4a = getFireStreakSpec(7)
    const t4b = getFireStreakSpec(10)
    const t4c = getFireStreakSpec(15)
    assert.equal(t4a.tier, 4)
    assert.equal(t4a.label, 'INFERNO!')
    assert.equal(t4a.milestoneCallout, 'INFERNO!')
    assert.equal(t4b.label, 'UNSTOPPABLE!')
    assert.equal(t4b.milestoneCallout, 'UNSTOPPABLE!')
    assert.equal(t4c.milestoneCallout, null)

    assert.ok(t1.glowPx < t2a.glowPx && t2a.glowPx < t3a.glowPx && t3a.glowPx < t4a.glowPx)
    assert.ok(t1.badgeScale < t2a.badgeScale && t2a.badgeScale < t3a.badgeScale && t3a.badgeScale < t4a.badgeScale)
    assert.ok(t1.emberCount < t2a.emberCount && t2a.emberCount < t3a.emberCount && t3a.emberCount < t4a.emberCount)
    assert.ok(t4c.badgeScale <= 1.44)
    assert.ok(t4c.glowPx <= 68)
    assert.ok(t4c.flameHeightPx <= 56)
  })
})
