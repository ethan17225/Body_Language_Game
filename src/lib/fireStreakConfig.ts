export type FireStreakTier = 0 | 1 | 2 | 3 | 4

export interface FireStreakPalette {
  outer: string
  mid: string
  core: string
  border: string
  shadow: string
  glow: string
  glowOuter: string
  badgeBg: string
  badgeFg: string
  rimGradient: string
}

export interface FireStreakSpec {
  tier: FireStreakTier
  active: boolean
  label: string
  milestoneCallout: string | null
  pointsPerHit: number
  badgeScale: number
  glowPx: number
  emberCount: number
  flameHeightPx: number
  brightness: number
  intensity: number
  palette: FireStreakPalette
}

function sanitizeStreak(streak: number): number {
  return Math.max(0, Math.floor(Number.isFinite(streak) ? streak : 0))
}

export function streakPointsFor(streak: number): number {
  const s = sanitizeStreak(streak)
  if (s <= 0) return 0
  if (s < 3) return 1
  if (s < 5) return 2
  if (s < 7) return 3
  if (s < 10) return 4
  return 5
}

export function streakBonusFor(streak: number): number {
  return Math.max(0, streakPointsFor(streak) - 1)
}

const INACTIVE_PALETTE: FireStreakPalette = {
  outer: '#E8962E',
  mid: '#F5BD4B',
  core: '#F8F5EC',
  border: '#142938',
  shadow: '#0A1620',
  glow: 'rgba(245, 189, 75, 0)',
  glowOuter: 'rgba(232, 150, 46, 0)',
  badgeBg: '#F5BD4B',
  badgeFg: '#142938',
  rimGradient: 'linear-gradient(90deg, #F5BD4B, #E8962E)',
}

export function getFireStreakSpec(streak: number): FireStreakSpec {
  const s = sanitizeStreak(streak)
  const pointsPerHit = streakPointsFor(s) || 1

  if (s < 2) {
    return {
      tier: 0,
      active: false,
      label: '',
      milestoneCallout: null,
      pointsPerHit,
      badgeScale: 1,
      glowPx: 0,
      emberCount: 0,
      flameHeightPx: 0,
      brightness: 1,
      intensity: 0,
      palette: INACTIVE_PALETTE,
    }
  }

  if (s === 2) {
    return {
      tier: 1,
      active: true,
      label: '',
      milestoneCallout: null,
      pointsPerHit,
      badgeScale: 1.0,
      glowPx: 16,
      emberCount: 5,
      flameHeightPx: 28,
      brightness: 1.04,
      intensity: 0.3,
      palette: {
        outer: '#E8962E',
        mid: '#F5BD4B',
        core: '#F8DC9E',
        border: '#B86E14',
        shadow: '#73420A',
        glow: 'rgba(245, 189, 75, 0.48)',
        glowOuter: 'rgba(232, 150, 46, 0.24)',
        badgeBg: 'linear-gradient(135deg, #F8DC9E 0%, #F5BD4B 55%, #E8962E 100%)',
        badgeFg: '#142938',
        rimGradient: 'linear-gradient(90deg, #E8962E 0%, #F5BD4B 50%, #E8962E 100%)',
      },
    }
  }

  if (s === 3 || s === 4) {
    const is4 = s === 4
    return {
      tier: 2,
      active: true,
      label: 'HOT!',
      milestoneCallout: s === 3 ? 'HEATING UP!' : null,
      pointsPerHit,
      badgeScale: is4 ? 1.18 : 1.12,
      glowPx: is4 ? 30 : 24,
      emberCount: 10,
      flameHeightPx: is4 ? 37 : 34,
      brightness: is4 ? 1.14 : 1.08,
      intensity: is4 ? 0.58 : 0.48,
      palette: {
        outer: '#D06735',
        mid: '#F2A33A',
        core: '#F8DC9E',
        border: '#BD5524',
        shadow: '#6E2B10',
        glow: 'rgba(242, 163, 58, 0.62)',
        glowOuter: 'rgba(245, 189, 75, 0.36)',
        badgeBg: 'linear-gradient(135deg, #F8DC9E 0%, #F5BD4B 38%, #E58335 100%)',
        badgeFg: '#142938',
        rimGradient: 'linear-gradient(90deg, #D06735 0%, #F5BD4B 50%, #D06735 100%)',
      },
    }
  }

  if (s === 5 || s === 6) {
    const is6 = s === 6
    return {
      tier: 3,
      active: true,
      label: 'ON FIRE!',
      milestoneCallout: s === 5 ? 'ON FIRE!' : null,
      pointsPerHit,
      badgeScale: is6 ? 1.32 : 1.26,
      glowPx: is6 ? 48 : 40,
      emberCount: 15,
      flameHeightPx: is6 ? 46 : 42,
      brightness: is6 ? 1.28 : 1.22,
      intensity: is6 ? 0.82 : 0.72,
      palette: {
        outer: '#D43F3A',
        mid: '#E58335',
        core: '#F8F5EC',
        border: '#B63530',
        shadow: '#6D1816',
        glow: 'rgba(212, 63, 58, 0.72)',
        glowOuter: 'rgba(245, 189, 75, 0.48)',
        badgeBg: 'linear-gradient(135deg, #F8F5EC 0%, #F5BD4B 30%, #E58335 66%, #D43F3A 100%)',
        badgeFg: '#142938',
        rimGradient:
          'linear-gradient(90deg, #D43F3A 0%, #E58335 28%, #F5BD4B 52%, #E58335 76%, #D43F3A 100%)',
      },
    }
  }

  const extra = s - 7
  return {
    tier: 4,
    active: true,
    label: s >= 10 ? 'UNSTOPPABLE!' : 'INFERNO!',
    milestoneCallout: s === 7 ? 'INFERNO!' : s === 10 ? 'UNSTOPPABLE!' : null,
    pointsPerHit,
    badgeScale: Math.min(1.44, 1.36 + extra * 0.025),
    glowPx: Math.min(68, 54 + extra * 4),
    emberCount: 20,
    flameHeightPx: Math.min(56, 48 + extra * 2),
    brightness: Math.min(1.42, 1.32 + extra * 0.03),
    intensity: 1,
    palette: {
      outer: '#C93834',
      mid: '#D43F3A',
      core: '#F8F5EC',
      border: '#E2854E',
      shadow: '#681614',
      glow: 'rgba(212, 63, 58, 0.85)',
      glowOuter: 'rgba(245, 189, 75, 0.65)',
      badgeBg:
        'linear-gradient(135deg, #F8F5EC 0%, #F8DC9E 24%, #F5BD4B 48%, #E58335 76%, #D43F3A 100%)',
      badgeFg: '#142938',
      rimGradient:
        'linear-gradient(90deg, #C93834 0%, #E58335 20%, #F5BD4B 45%, #F8F5EC 55%, #F5BD4B 68%, #E58335 85%, #C93834 100%)',
    },
  }
}
