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
  outer: '#FF9F1C',
  mid: '#FFD447',
  core: '#FFF8DC',
  border: '#14141F',
  shadow: '#07070C',
  glow: 'rgba(255, 184, 0, 0)',
  glowOuter: 'rgba(255, 122, 0, 0)',
  badgeBg: '#FFBE0B',
  badgeFg: '#14141F',
  rimGradient: 'linear-gradient(90deg, #FFB800, #FF9F1C)',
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
        outer: '#F59E0B',
        mid: '#FFB800',
        core: '#FFF1B8',
        border: '#B45309',
        shadow: '#78350F',
        glow: 'rgba(255, 184, 0, 0.48)',
        glowOuter: 'rgba(255, 159, 28, 0.24)',
        badgeBg: 'linear-gradient(135deg, #FFD447 0%, #FF9F1C 100%)',
        badgeFg: '#14141F',
        rimGradient: 'linear-gradient(90deg, #FF9F1C 0%, #FFD447 50%, #FF9F1C 100%)',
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
        outer: '#FF5A00',
        mid: '#FF9F1C',
        core: '#FFE680',
        border: '#D95D00',
        shadow: '#7C2D12',
        glow: 'rgba(255, 122, 0, 0.62)',
        glowOuter: 'rgba(255, 184, 0, 0.36)',
        badgeBg: 'linear-gradient(135deg, #FFE680 0%, #FFB800 35%, #FF7A00 100%)',
        badgeFg: '#14141F',
        rimGradient: 'linear-gradient(90deg, #FF7A00 0%, #FFD447 50%, #FF7A00 100%)',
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
        outer: '#FF3B1F',
        mid: '#FF7A00',
        core: '#FFF6CC',
        border: '#E5391B',
        shadow: '#7A1D12',
        glow: 'rgba(255, 59, 31, 0.72)',
        glowOuter: 'rgba(255, 162, 0, 0.48)',
        badgeBg: 'linear-gradient(135deg, #FFF6CC 0%, #FFD447 28%, #FF7A00 66%, #FF3B1F 100%)',
        badgeFg: '#14141F',
        rimGradient:
          'linear-gradient(90deg, #FF3B1F 0%, #FF7A00 28%, #FFD447 52%, #FF7A00 76%, #FF3B1F 100%)',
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
      outer: '#F04438',
      mid: '#FF5A1F',
      core: '#FFFFFF',
      border: '#FF5A1F',
      shadow: '#6D140E',
      glow: 'rgba(255, 90, 31, 0.85)',
      glowOuter: 'rgba(255, 212, 71, 0.65)',
      badgeBg:
        'linear-gradient(135deg, #FFFFFF 0%, #FFF6CC 22%, #FFD447 46%, #FF5A1F 78%, #F04438 100%)',
      badgeFg: '#14141F',
      rimGradient:
        'linear-gradient(90deg, #F04438 0%, #FF5A1F 20%, #FFD447 45%, #FFFFFF 55%, #FFD447 68%, #FF5A1F 85%, #F04438 100%)',
    },
  }
}
