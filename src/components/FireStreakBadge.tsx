import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { getFireStreakSpec } from '../lib/fireStreakConfig.ts'

const EMBER_SEEDS = Array.from({ length: 20 }, (_, i) => ({
  leftPct: 6 + ((i * 37) % 88),
  bottomPx: 4 + ((i * 19) % 28),
  sizePx: 4 + (i % 4) * 2,
  dxPx: ((i * 29) % 44) - 22,
  risePx: -(68 + ((i * 23) % 78)),
  durSec: (0.95 + (i % 5) * 0.22).toFixed(2),
  delaySec: (-((i * 17) % 100) / 70).toFixed(2),
}))

/**
 * Tactile escalating fire streak emblem anchored over the top rim of the word card.
 * Must live in an overflow-visible container so flames and milestone callouts never clip.
 */
export function FireStreakBadge({
  streak,
  reduced = false,
}: {
  streak: number
  reduced?: boolean
}) {
  const spec = getFireStreakSpec(streak)
  const [callout, setCallout] = useState<{ text: string; key: number } | null>(null)

  useEffect(() => {
    if (!spec.milestoneCallout) return
    const timerStart = window.setTimeout(() => {
      setCallout({ text: spec.milestoneCallout ?? '', key: streak })
    }, 0)
    const timerClear = window.setTimeout(() => {
      setCallout((prev) => (prev?.key === streak ? null : prev))
    }, 950)
    return () => {
      window.clearTimeout(timerStart)
      window.clearTimeout(timerClear)
    }
  }, [streak, spec.milestoneCallout])

  if (!spec.active) return null

  const flameH = spec.flameHeightPx
  const flameW = Math.round(flameH * 0.82)
  const coreOpacity =
    spec.tier >= 4 ? 1 : spec.tier === 3 ? 0.92 : spec.tier === 2 ? 0.78 : 0.62
  const brightnessFilter =
    spec.tier >= 2
      ? `brightness(${spec.brightness.toFixed(2)}) drop-shadow(0 0 ${Math.round(spec.glowPx * 0.45)}px ${spec.palette.glow})`
      : `brightness(${spec.brightness.toFixed(2)})`

  return (
    <div className="pointer-events-none absolute -top-7 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center sm:-top-8">
      {callout ? (
        <motion.span
          key={`callout-${callout.key}`}
          initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.86 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: -12, scale: 1.04 }}
          transition={
            reduced ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 22 }
          }
          className="absolute bottom-full z-40 mb-3 whitespace-nowrap rounded-full border-2 border-ink bg-cream px-3 py-0.5 font-display text-[11px] font-extrabold tracking-wider text-ink uppercase sm:mb-4 sm:text-xs"
          style={{
            boxShadow: `0 3px 0 ${spec.palette.shadow}, 0 0 18px ${spec.palette.glowOuter}`,
          }}
          data-testid="fire-streak-callout"
        >
          {callout.text}
        </motion.span>
      ) : null}

      <div
        data-testid="fire-streak-badge"
        data-streak={streak}
        data-streak-tier={spec.tier}
        data-streak-scale={spec.badgeScale.toFixed(2)}
        className="relative flex items-center justify-center rounded-full"
        style={{
          transform: `scale(${spec.badgeScale})`,
          transformOrigin: '50% 80%',
          transition: reduced
            ? 'none'
            : 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        {!reduced ? (
          <span
            key={`wave-${streak}`}
            aria-hidden="true"
            className="fire-shockwave-ring"
            style={{ color: spec.palette.mid }}
          />
        ) : null}

        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 rounded-full ${
            spec.tier >= 2 && !reduced ? 'fire-card-aura' : ''
          }`}
          style={{
            background: `radial-gradient(ellipse at center, ${spec.palette.glow} 0%, ${spec.palette.glowOuter} 48%, transparent 74%)`,
            opacity: 0.55 + spec.intensity * 0.45,
          }}
        />

        <motion.div
          key={`pop-${streak}`}
          initial={reduced ? false : { scale: 0.88, y: 4 }}
          animate={{ scale: 1, y: 0 }}
          transition={
            reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 20 }
          }
          className="relative flex items-center gap-1.5 rounded-full border-[2.5px] px-3 py-1 font-display leading-none font-extrabold sm:px-3.5 sm:py-1.5"
          style={{
            background: spec.palette.badgeBg,
            color: spec.palette.badgeFg,
            borderColor: spec.palette.border,
            boxShadow: `0 4px 0 ${spec.palette.shadow}, 0 0 ${spec.glowPx}px ${spec.palette.glow}, 0 0 ${Math.round(spec.glowPx * 1.5)}px ${spec.palette.glowOuter}`,
            filter: brightnessFilter,
          }}
          aria-label={`Fire streak ${streak}${spec.label ? `, ${spec.label}` : ''}${spec.pointsPerHit > 1 ? `, ${spec.pointsPerHit}x points` : ''}`}
        >
          <svg
            width={flameW}
            height={flameH}
            viewBox="0 0 32 40"
            className="-my-2 -ml-1 shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <path
              className="fire-flame-outer"
              d="M16 1C18.5 8 27 12.5 27.5 23C28 31.5 22.8 38 16 38C9.2 38 4 31.5 4.5 23C5 15 11.2 12.8 11.2 7.5C13.3 9.2 14.3 10.6 15.2 12.4C14.8 8.3 15.2 4.3 16 1Z"
              fill={spec.palette.outer}
              stroke="#142938"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              className="fire-flame-mid"
              d="M16.2 10.5C18.2 15.2 23.2 18.6 23.2 25.4C23.2 31.2 19.9 35.4 16 35.4C12.1 35.4 8.8 31.2 8.8 25.4C8.8 20.6 11.8 17.5 13 14.2C14.2 15.5 14.9 16.5 15.5 17.6C15.5 15.1 15.8 12.6 16.2 10.5Z"
              fill={spec.palette.mid}
            />
            <path
              className="fire-flame-core"
              d="M16 20.5C17.6 23.4 19.8 25.8 19.8 29.2C19.8 32.3 18.1 34.4 16 34.4C13.9 34.4 12.2 32.3 12.2 29.2C12.2 25.8 14.4 23.4 16 20.5Z"
              fill={spec.palette.core}
              opacity={coreOpacity}
            />
          </svg>

          <span className="font-display text-base font-extrabold tracking-tight tabular-nums sm:text-lg">
            {streak}
          </span>

          {spec.label ? (
            <span className="text-[11px] font-extrabold tracking-wider whitespace-nowrap uppercase sm:text-xs">
              {spec.label}
            </span>
          ) : null}

          {spec.pointsPerHit > 1 ? (
            <span
              data-testid="fire-streak-multiplier"
              className="rounded-full bg-ink px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-cream tabular-nums sm:text-[11px]"
            >
              {spec.pointsPerHit}×
            </span>
          ) : null}
        </motion.div>
      </div>
    </div>
  )
}

/**
 * Deterministic rising ember sparks surrounding an active streaking card.
 */
export function CardFireEmbers({
  streak,
  reduced = false,
}: {
  streak: number
  reduced?: boolean
}) {
  const spec = getFireStreakSpec(streak)
  if (!spec.active) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      {EMBER_SEEDS.slice(0, spec.emberCount).map((ember, idx) => (
        <span
          key={`ember-${idx}`}
          className="fire-ember-particle"
          style={{
            left: `${ember.leftPct}%`,
            bottom: `${ember.bottomPx}px`,
            width: `${ember.sizePx}px`,
            height: `${ember.sizePx}px`,
            background:
              idx % 3 === 0
                ? spec.palette.core
                : idx % 2 === 0
                  ? spec.palette.mid
                  : spec.palette.outer,
            boxShadow: `0 0 ${ember.sizePx * 2}px ${spec.palette.glow}`,
            opacity: reduced ? 0.55 : undefined,
            ['--ember-dx' as string]: `${ember.dxPx}px`,
            ['--ember-rise' as string]: `${ember.risePx}px`,
            ['--ember-dur' as string]: `${ember.durSec}s`,
            ['--ember-delay' as string]: `${ember.delaySec}s`,
          }}
        />
      ))}
    </div>
  )
}
