import { useEffect, useRef } from 'react'
import { getFireStreakSpec } from '../lib/fireStreakConfig.ts'
import {
  clearFxRef,
  confettiBurstRef,
  roundBurstRef,
  subscribeFxWake,
} from '../lib/fxSignals.ts'

type ParticleKind = 'circle' | 'star' | 'diamond' | 'ribbon' | 'streak' | 'ember'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vRot: number
  color: string
  alpha: number
  life: number
  maxLife: number
  gravity: number
  drag: number
  kind: ParticleKind
  flipPhase: number
  flipSpeed: number
}

interface Shockwave {
  x: number
  y: number
  radius: number
  maxRadius: number
  color: string
  life: number
  maxLife: number
  lineWidth: number
}

interface Callout {
  x: number
  y: number
  vy: number
  text: string
  color: string
  life: number
  maxLife: number
  scale: number
}

const MAX_PARTICLES = 260
const DEFAULT_PALETTE = [
  '#4EB374',
  '#F5BD4B',
  '#4696A9',
  '#D43F3A',
  '#D06735',
  '#F8F5EC',
]

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2
    const rad = i % 2 === 0 ? r : r * 0.45
    const px = Math.cos(angle) * rad
    const py = Math.sin(angle) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/**
 * Lightweight, auto-sleeping HTML5 2D celebration FX layer.
 * Runs a rAF loop strictly while bursts, confetti, callouts, or streak edge-embers are active.
 */
export function CelebrationFxCanvas({
  isPlaying,
  streak,
  teamColors,
  reducedMotion,
  clearKey,
}: {
  isPlaying: boolean
  streak: number
  teamColors: string[]
  reducedMotion: boolean
  clearKey: string
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const playingRef = useRef(isPlaying)
  const streakRef = useRef(streak)
  const colorsRef = useRef(teamColors)
  const reducedRef = useRef(reducedMotion)
  const clearRef = useRef<(() => void) | null>(null)
  const wakeRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    playingRef.current = isPlaying
    streakRef.current = streak
    colorsRef.current = teamColors
    reducedRef.current = reducedMotion
  }, [isPlaying, streak, teamColors, reducedMotion])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    const particles: Particle[] = []
    const shockwaves: Shockwave[] = []
    const callouts: Callout[] = []
    const delayedWaveTimers: number[] = []

    let lastRoundSeq = roundBurstRef.seq
    let lastConfettiSeq = confettiBurstRef.triggerSeq
    let lastClearSeq = clearFxRef.seq
    let emberAccum = 0
    let rafId: number | null = null
    let lastTime = performance.now()

    const pushParticle = (p: Particle) => {
      if (particles.length >= MAX_PARTICLES) {
        particles.shift()
      }
      particles.push(p)
    }

    const clearAll = () => {
      particles.length = 0
      shockwaves.length = 0
      callouts.length = 0
      emberAccum = 0
      for (const t of delayedWaveTimers) window.clearTimeout(t)
      delayedWaveTimers.length = 0
      ctx.clearRect(0, 0, width, height)
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    const spawnCorrectBurst = (burstStreak: number, points: number) => {
      const cx = width * 0.5
      const cy = height * 0.28
      const fireSpec = getFireStreakSpec(burstStreak)
      const count = reducedRef.current ? 8 : Math.min(42, 20 + burstStreak * 3)
      const palette =
        burstStreak >= 3
          ? [fireSpec.palette.outer, fireSpec.palette.mid, '#F5BD4B', '#4EB374', '#F8F5EC']
          : ['#4EB374', '#F5BD4B', '#59AEC2', '#F8DC9E', '#F8F5EC']

      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4
        const speed = reducedRef.current
          ? 70 + Math.random() * 50
          : 170 + Math.random() * 310
        const kinds: ParticleKind[] = ['star', 'diamond', 'circle']
        const originX = i % 2 === 0 ? Math.max(40, cx - 120) : Math.min(width - 40, cx + 120)
        pushParticle({
          x: originX,
          y: cy + 36,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 75,
          size: 4.5 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 10,
          color: palette[i % palette.length] ?? '#F5BD4B',
          alpha: 1,
          life: 0,
          maxLife: reducedRef.current ? 0.28 : 0.58 + Math.random() * 0.3,
          gravity: 430,
          drag: 0.94,
          kind: kinds[i % kinds.length] ?? 'star',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }

      shockwaves.push({
        x: cx,
        y: height * 0.46,
        radius: 38,
        maxRadius: reducedRef.current ? 110 : 210 + Math.min(95, burstStreak * 10),
        color: burstStreak >= 3 ? fireSpec.palette.mid : '#4EB374',
        life: 0,
        maxLife: reducedRef.current ? 0.24 : 0.42,
        lineWidth: 5,
      })

      let label = `+${Math.max(1, points)}`
      let calloutColor = '#4EB374'
      if (burstStreak >= 10) {
        label = `+${points} 🔥`
        calloutColor = '#D43F3A'
      } else if (burstStreak >= 7) {
        label = `+${points} INFERNO`
        calloutColor = '#E2854E'
      } else if (burstStreak >= 5) {
        label = `+${points} FIRE`
        calloutColor = '#E8962E'
      } else if (burstStreak >= 3) {
        label = `+${points} HOT`
        calloutColor = '#F5BD4B'
      } else if (points > 1) {
        label = `+${points}!`
        calloutColor = '#F5BD4B'
      }

      const popupX =
        width >= 680 ? Math.min(width - 130, cx + 325) : Math.min(width - 84, cx + 112)
      const popupY =
        width >= 680 ? Math.max(138, height * 0.34) : Math.max(118, height * 0.21)
      // Keep score callouts crisp and non-overlapping during rapid streaks
      callouts.length = 0
      callouts.push({
        x: popupX,
        y: popupY,
        vy: reducedRef.current ? -14 : -78,
        text: label,
        color: calloutColor,
        life: 0,
        maxLife: reducedRef.current ? 0.44 : 0.82,
        scale: width >= 680 ? (burstStreak >= 5 ? 1.06 : 0.96) : 0.8,
      })
    }

    const spawnPassBurst = () => {
      if (reducedRef.current) return
      const cx = width * 0.45
      const cy = height * 0.44
      const palette = ['#F5BD4B', '#F8F5EC', '#C2D7DE']
      for (let i = 0; i < 12; i += 1) {
        pushParticle({
          x: cx + (Math.random() - 0.3) * 110,
          y: cy + (Math.random() - 0.5) * 150,
          vx: -(240 + Math.random() * 260),
          vy: (Math.random() - 0.5) * 80,
          size: 10 + Math.random() * 14,
          rot: 0,
          vRot: 0,
          color: palette[i % palette.length] ?? '#F5BD4B',
          alpha: 0.9,
          life: 0,
          maxLife: 0.32 + Math.random() * 0.14,
          gravity: 0,
          drag: 0.96,
          kind: i % 3 === 0 ? 'circle' : 'streak',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
    }

    const spawnFoulBurst = () => {
      const cx = width * 0.5
      const cy = height * 0.42
      const count = reducedRef.current ? 6 : 16
      const palette = ['#F47670', '#941E2A', '#F8F5EC']
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35
        const speed = 120 + Math.random() * 180
        pushParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 5 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 9,
          color: palette[i % palette.length] ?? '#F47670',
          alpha: 1,
          life: 0,
          maxLife: reducedRef.current ? 0.25 : 0.48 + Math.random() * 0.2,
          gravity: 380,
          drag: 0.93,
          kind: 'diamond',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
      callouts.push({
        x: cx,
        y: Math.max(108, cy - 42),
        vy: reducedRef.current ? -10 : -46,
        text: '-1 FOUL',
        color: '#F47670',
        life: 0,
        maxLife: reducedRef.current ? 0.42 : 0.72,
        scale: 1.0,
      })
    }

    const spawnSweepBurst = (bonusPoints: number) => {
      const cx = width * 0.5
      const cy = height * 0.3
      const count = reducedRef.current ? 14 : 56
      const palette =
        colorsRef.current.length > 0
          ? [...colorsRef.current, '#F5BD4B', '#F8F5EC', '#4EB374']
          : DEFAULT_PALETTE
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22
        const speed = 180 + Math.random() * 380
        pushParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 120,
          size: 6 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 11,
          color: palette[i % palette.length] ?? '#F5BD4B',
          alpha: 1,
          life: 0,
          maxLife: reducedRef.current ? 0.36 : 1.0 + Math.random() * 0.4,
          gravity: 340,
          drag: 0.96,
          kind: i % 2 === 0 ? 'star' : 'diamond',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 40,
        maxRadius: reducedRef.current ? 140 : 320,
        color: '#F5BD4B',
        life: 0,
        maxLife: reducedRef.current ? 0.28 : 0.55,
        lineWidth: 6,
      })
      callouts.push({
        x: cx,
        y: cy,
        vy: reducedRef.current ? -14 : -64,
        text: `PERFECT SWEEP! +${bonusPoints}`,
        color: '#F5BD4B',
        life: 0,
        maxLife: 1.25,
        scale: 1.15,
      })
    }

    const spawnBetAcceptBurst = () => {
      const cx = width * 0.5
      const cy = height * 0.44
      const count = reducedRef.current ? 12 : 44
      const palette = ['#F5BD4B', '#C93834', '#E2854E', '#F8F5EC']
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3
        const speed = 160 + Math.random() * 340
        pushParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 90,
          size: 5 + Math.random() * 5.5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 11,
          color: palette[i % palette.length] ?? '#F5BD4B',
          alpha: 1,
          life: 0,
          maxLife: reducedRef.current ? 0.3 : 0.72 + Math.random() * 0.35,
          gravity: 260,
          drag: 0.94,
          kind: i % 2 === 0 ? 'diamond' : 'ember',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 36,
        maxRadius: reducedRef.current ? 120 : 280,
        color: '#C93834',
        life: 0,
        maxLife: reducedRef.current ? 0.28 : 0.48,
        lineWidth: 6,
      })
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 24,
        maxRadius: reducedRef.current ? 100 : 220,
        color: '#F5BD4B',
        life: 0,
        maxLife: reducedRef.current ? 0.24 : 0.42,
        lineWidth: 4,
      })
      callouts.length = 0
      callouts.push({
        x: cx,
        y: Math.max(120, cy - 36),
        vy: reducedRef.current ? -12 : -58,
        text: 'ALL IN!',
        color: '#F5BD4B',
        life: 0,
        maxLife: reducedRef.current ? 0.5 : 1.05,
        scale: 1.25,
      })
    }

    const spawnBetLockedBurst = () => {
      const cx = width * 0.5
      const cy = height * 0.26
      const count = reducedRef.current ? 10 : 34
      const palette = ['#4EB374', '#F5BD4B', '#F8F5EC']
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3
        const speed = 150 + Math.random() * 290
        pushParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          size: 5 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 10,
          color: palette[i % palette.length] ?? '#4EB374',
          alpha: 1,
          life: 0,
          maxLife: reducedRef.current ? 0.28 : 0.65 + Math.random() * 0.28,
          gravity: 340,
          drag: 0.94,
          kind: i % 2 === 0 ? 'star' : 'diamond',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 30,
        maxRadius: reducedRef.current ? 110 : 230,
        color: '#4EB374',
        life: 0,
        maxLife: reducedRef.current ? 0.24 : 0.44,
        lineWidth: 5,
      })
      callouts.length = 0
      callouts.push({
        x: cx,
        y: cy,
        vy: reducedRef.current ? -10 : -52,
        text: '×2 LOCKED!',
        color: '#4EB374',
        life: 0,
        maxLife: reducedRef.current ? 0.5 : 1.0,
        scale: 1.12,
      })
    }

    const spawnBetWinBurst = () => {
      const cx = width * 0.5
      const cy = height * 0.34
      const count = reducedRef.current ? 16 : 64
      const palette = ['#F5BD4B', '#4EB374', '#F8F5EC', '#E2854E']
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25
        const speed = 200 + Math.random() * 410
        pushParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 130,
          size: 6 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
          color: palette[i % palette.length] ?? '#F5BD4B',
          alpha: 1,
          life: 0,
          maxLife: reducedRef.current ? 0.35 : 1.05 + Math.random() * 0.45,
          gravity: 340,
          drag: 0.96,
          kind: i % 2 === 0 ? 'star' : 'diamond',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 40,
        maxRadius: reducedRef.current ? 140 : 320,
        color: '#F5BD4B',
        life: 0,
        maxLife: reducedRef.current ? 0.28 : 0.55,
        lineWidth: 6,
      })
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 26,
        maxRadius: reducedRef.current ? 110 : 250,
        color: '#4EB374',
        life: 0,
        maxLife: reducedRef.current ? 0.24 : 0.46,
        lineWidth: 4,
      })
      callouts.length = 0
      callouts.push({
        x: cx,
        y: cy,
        vy: reducedRef.current ? -12 : -58,
        text: '×2 DOUBLED!',
        color: '#F5BD4B',
        life: 0,
        maxLife: reducedRef.current ? 0.55 : 1.3,
        scale: 1.25,
      })
    }

    const spawnBetLoseBurst = () => {
      const cx = width * 0.5
      const cy = height * 0.36
      const count = reducedRef.current ? 8 : 22
      const palette = ['#C93834', '#F47670', '#E2854E']
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35
        const speed = 110 + Math.random() * 210
        pushParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + 40,
          size: 4.5 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 9,
          color: palette[i % palette.length] ?? '#C93834',
          alpha: 0.95,
          life: 0,
          maxLife: reducedRef.current ? 0.28 : 0.58 + Math.random() * 0.22,
          gravity: 460,
          drag: 0.93,
          kind: 'ember',
          flipPhase: 0,
          flipSpeed: 0,
        })
      }
      callouts.length = 0
      callouts.push({
        x: cx,
        y: cy,
        vy: reducedRef.current ? -8 : -28,
        text: '÷2 HALVED',
        color: '#F47670',
        life: 0,
        maxLife: reducedRef.current ? 0.5 : 0.95,
        scale: 1.08,
      })
    }

    const launchConfettiWave = (waveCount: number, customColors: string[]) => {
      const base = customColors.length > 0 ? customColors : colorsRef.current
      const palette =
        base.length > 0
          ? [...base, '#F5BD4B', '#F8F5EC']
          : DEFAULT_PALETTE
      const perSide = Math.floor(waveCount / 2)
      for (let side = 0; side < 2; side += 1) {
        const fromLeft = side === 0
        const originX = fromLeft ? 22 : width - 22
        const originY = height - 22
        for (let i = 0; i < perSide; i += 1) {
          const baseAngle = fromLeft ? -Math.PI * 0.34 : -Math.PI * 0.66
          const spread = (Math.random() - 0.5) * 0.72
          const speed = 420 + Math.random() * 520
          const kindRoll = i % 5
          const kind: ParticleKind =
            kindRoll === 0 ? 'star' : kindRoll === 1 ? 'circle' : 'ribbon'
          pushParticle({
            x: originX,
            y: originY,
            vx: Math.cos(angleWithSpread(baseAngle, spread)) * speed,
            vy: Math.sin(angleWithSpread(baseAngle, spread)) * speed,
            size: kind === 'ribbon' ? 8 + Math.random() * 6 : 5 + Math.random() * 4,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 9,
            color: palette[i % palette.length] ?? '#F5BD4B',
            alpha: 1,
            life: 0,
            maxLife: 2.2 + Math.random() * 1.4,
            gravity: 540,
            drag: 0.985,
            kind,
            flipPhase: Math.random() * Math.PI * 2,
            flipSpeed: 4 + Math.random() * 6,
          })
        }
      }
    }

    const angleWithSpread = (baseAngle: number, spread: number) => baseAngle + spread

    const ensureLoop = () => {
      if (rafId !== null) return
      lastTime = performance.now()
      rafId = window.requestAnimationFrame(step)
    }

    const spawnConfettiCannons = (customColors: string[]) => {
      if (reducedRef.current) {
        launchConfettiWave(24, customColors)
        return
      }
      launchConfettiWave(80, customColors)
      const t = window.setTimeout(() => {
        launchConfettiWave(70, customColors)
        ensureLoop()
      }, 360)
      delayedWaveTimers.push(t)
    }

    const drainSignals = () => {
      if (clearFxRef.seq !== lastClearSeq) {
        lastClearSeq = clearFxRef.seq
        clearAll()
      }

      if (roundBurstRef.seq !== lastRoundSeq) {
        lastRoundSeq = roundBurstRef.seq
        if (roundBurstRef.kind === 'CORRECT') {
          spawnCorrectBurst(roundBurstRef.streak, roundBurstRef.points)
        } else if (roundBurstRef.kind === 'PASS') {
          spawnPassBurst()
        } else if (roundBurstRef.kind === 'FOUL') {
          spawnFoulBurst()
        } else if (roundBurstRef.kind === 'SWEEP') {
          spawnSweepBurst(roundBurstRef.points)
        } else if (roundBurstRef.kind === 'BET_ACCEPT') {
          spawnBetAcceptBurst()
        } else if (roundBurstRef.kind === 'BET_LOCKED') {
          spawnBetLockedBurst()
        } else if (roundBurstRef.kind === 'BET_WIN') {
          spawnBetWinBurst()
        } else if (roundBurstRef.kind === 'BET_LOSE') {
          spawnBetLoseBurst()
        }
      }

      if (confettiBurstRef.triggerSeq !== lastConfettiSeq) {
        lastConfettiSeq = confettiBurstRef.triggerSeq
        spawnConfettiCannons(confettiBurstRef.colors)
      }
    }

    const step = (now: number) => {
      rafId = null
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      drainSignals()

      const emittingEmbers =
        playingRef.current && streakRef.current >= 2 && !reducedRef.current

      if (emittingEmbers) {
        const spec = getFireStreakSpec(streakRef.current)
        const rate = 5 + spec.tier * 5
        emberAccum += dt * rate
        while (emberAccum >= 1) {
          emberAccum -= 1
          const onLeft = Math.random() < 0.5
          const edgeBand = Math.min(100, width * 0.14)
          const x = onLeft
            ? 8 + Math.random() * edgeBand
            : width - 8 - Math.random() * edgeBand
          const pal = [spec.palette.outer, spec.palette.mid, spec.palette.core]
          pushParticle({
            x,
            y: height + 10,
            vx: (Math.random() - 0.5) * 40,
            vy: -(105 + Math.random() * 140 + spec.tier * 24),
            size: 3.5 + Math.random() * (2.5 + spec.tier),
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 4,
            color: pal[Math.floor(Math.random() * pal.length)] ?? '#F5BD4B',
            alpha: 0.9,
            life: 0,
            maxLife: 1.0 + Math.random() * 0.8,
            gravity: -28,
            drag: 0.99,
            kind: 'ember',
            flipPhase: Math.random() * Math.PI * 2,
            flipSpeed: 3.4,
          })
        }
      } else {
        emberAccum = 0
      }

      ctx.clearRect(0, 0, width, height)

      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const s = shockwaves[i]
        if (!s) continue
        s.life += dt
        if (s.life >= s.maxLife) {
          shockwaves.splice(i, 1)
          continue
        }
        const t = s.life / s.maxLife
        const ease = 1 - (1 - t) * (1 - t)
        const r = s.radius + (s.maxRadius - s.radius) * ease
        ctx.save()
        ctx.globalAlpha = Math.max(0, 1 - t)
        ctx.strokeStyle = s.color
        ctx.lineWidth = s.lineWidth * (1 - t * 0.65)
        ctx.beginPath()
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]
        if (!p) continue
        p.life += dt
        if (p.life >= p.maxLife) {
          particles.splice(i, 1)
          continue
        }
        p.vx *= Math.pow(p.drag, dt * 60)
        p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt
        if (p.kind === 'ember') {
          p.flipPhase += p.flipSpeed * dt
          p.vx += Math.sin(p.flipPhase) * 26 * dt
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vRot * dt

        const lifeT = p.life / p.maxLife
        const alpha = p.alpha * (lifeT > 0.7 ? Math.max(0, 1 - (lifeT - 0.7) / 0.3) : 1)

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color

        if (p.kind === 'star') {
          drawStar(ctx, p.size)
          ctx.fill()
          ctx.lineWidth = 1.6
          ctx.strokeStyle = '#142938'
          ctx.stroke()
        } else if (p.kind === 'diamond') {
          ctx.beginPath()
          ctx.moveTo(0, -p.size)
          ctx.lineTo(p.size * 0.72, 0)
          ctx.lineTo(0, p.size)
          ctx.lineTo(-p.size * 0.72, 0)
          ctx.closePath()
          ctx.fill()
          ctx.lineWidth = 1.4
          ctx.strokeStyle = '#142938'
          ctx.stroke()
        } else if (p.kind === 'ribbon') {
          p.flipPhase += p.flipSpeed * dt
          const sx = Math.max(0.2, Math.abs(Math.cos(p.flipPhase)))
          ctx.scale(sx, 1)
          ctx.fillRect(-p.size * 0.55, -p.size * 0.28, p.size * 1.1, p.size * 0.56)
          ctx.lineWidth = 1.1
          ctx.strokeStyle = 'rgba(20,41,56,0.45)'
          ctx.strokeRect(-p.size * 0.55, -p.size * 0.28, p.size * 1.1, p.size * 0.56)
        } else if (p.kind === 'streak') {
          ctx.fillRect(-p.size * 1.1, -2.5, p.size * 2.2, 5)
        } else if (p.kind === 'ember') {
          ctx.beginPath()
          ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.arc(0, 0, p.size * 0.58, 0, Math.PI * 2)
          ctx.fill()
          ctx.lineWidth = 1.4
          ctx.strokeStyle = '#142938'
          ctx.stroke()
        }
        ctx.restore()
      }

      for (let i = callouts.length - 1; i >= 0; i -= 1) {
        const c = callouts[i]
        if (!c) continue
        c.life += dt
        if (c.life >= c.maxLife) {
          callouts.splice(i, 1)
          continue
        }
        const t = c.life / c.maxLife
        c.y += c.vy * dt
        c.vy *= Math.pow(0.95, dt * 60)
        const popScale =
          t < 0.16 ? 0.68 + (t / 0.16) * 0.5 : 1.18 - Math.min(0.18, (t - 0.16) * 0.5)
        const alpha = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(c.x, c.y)
        ctx.scale(c.scale * popScale, c.scale * popScale)
        ctx.font = '800 30px "Bricolage Grotesque", system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        ctx.lineWidth = 8
        ctx.strokeStyle = '#142938'
        ctx.strokeText(c.text, 0, 0)
        ctx.fillStyle = c.color
        ctx.fillText(c.text, 0, 0)
        ctx.restore()
      }

      if (
        emittingEmbers ||
        particles.length > 0 ||
        shockwaves.length > 0 ||
        callouts.length > 0
      ) {
        rafId = window.requestAnimationFrame(step)
      }
    }

    const wake = () => {
      drainSignals()
      ensureLoop()
    }

    wakeRef.current = wake
    clearRef.current = clearAll
    const unsubscribe = subscribeFxWake(wake)

    return () => {
      wakeRef.current = null
      clearRef.current = null
      unsubscribe()
      clearAll()
      window.removeEventListener('resize', resize)
    }
  }, [])

  useEffect(() => {
    clearRef.current?.()
  }, [clearKey])

  useEffect(() => {
    if (isPlaying && streak >= 2 && !reducedMotion) {
      wakeRef.current?.()
    }
  }, [isPlaying, streak, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
      data-testid="celebration-fx-canvas"
    />
  )
}
