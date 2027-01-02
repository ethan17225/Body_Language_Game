import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, Clock, Pause, Play, RotateCcw, Sparkles, X } from 'lucide-react'
import { getContrastTextColor } from '../lib/teamTheme.ts'
import type { Team } from '../types/game.ts'
import type { TurnSideRequestState } from '../types/sideRequest.ts'
import { TeamAvatar } from './TeamAvatar.tsx'

function formatSideTimer(ms: number): string {
  const clamped = Math.max(0, ms)
  if (clamped > 0 && clamped <= 5_000) {
    return (clamped / 1000).toFixed(1)
  }
  return String(Math.ceil(clamped / 1000))
}

export function SideRequestOverlay({
  team,
  sideRequest,
  reduced,
  onAccept,
  onRefuse,
  onStartTimer,
  onResetTimer,
  onComplete,
  onTick,
  onTimerDone,
}: {
  team: Team
  sideRequest: TurnSideRequestState
  reduced: boolean
  onAccept: () => void
  onRefuse: () => void
  onStartTimer: () => void
  onResetTimer: () => void
  onComplete: (succeeded: boolean) => void
  onTick: (second: number) => void
  onTimerDone: () => void
}) {
  const { offer, status, pausedRemainingMs, challengeEndsAt } = sideRequest
  const totalMs = offer.seconds * 1000
  const [now, setNow] = useState(() => Date.now())
  const onTickRef = useRef(onTick)
  const onTimerDoneRef = useRef(onTimerDone)
  const doneForEndsAtRef = useRef<number | null>(null)
  const prevSecRef = useRef<number>(offer.seconds)

  useEffect(() => {
    onTickRef.current = onTick
    onTimerDoneRef.current = onTimerDone
  }, [onTick, onTimerDone])

  useEffect(() => {
    if (status !== 'active' || challengeEndsAt === null) {
      prevSecRef.current = offer.seconds
      return
    }
    const id = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      const remaining = Math.max(0, challengeEndsAt - current)
      const wholeSec = Math.ceil(remaining / 1000)
      if (wholeSec !== prevSecRef.current && wholeSec > 0 && wholeSec <= 5) {
        onTickRef.current(wholeSec)
      }
      prevSecRef.current = wholeSec
      if (remaining <= 0 && doneForEndsAtRef.current !== challengeEndsAt) {
        doneForEndsAtRef.current = challengeEndsAt
        window.clearInterval(id)
        onTimerDoneRef.current()
      }
    }, 50)
    return () => window.clearInterval(id)
  }, [challengeEndsAt, offer.seconds, status])

  const timeLeftMs =
    challengeEndsAt === null ? totalMs : Math.max(0, challengeEndsAt - now)
  const timerDone = challengeEndsAt !== null && timeLeftMs <= 0
  const timerUrgent = challengeEndsAt !== null && timeLeftMs > 0 && timeLeftMs <= 5_000
  const ratio = totalMs > 0 ? Math.max(0, Math.min(1, timeLeftMs / totalMs)) : 0
  const pausedSec = Math.max(1, Math.ceil((pausedRemainingMs ?? 0) / 1000))

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Side request: ${offer.titleEn}`}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduced ? undefined : { opacity: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.18 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/90 px-4 py-safe backdrop-blur-sm"
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, scale: 0.92, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 26 }}
        className="stage-scroll flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto overscroll-contain rounded-[26px] border-[3px] border-ink bg-cream text-ink shadow-[0_8px_0_var(--ink-shadow)]"
      >
        <div className="flex items-center justify-between gap-2 border-b-[3px] border-ink bg-amber px-4 py-3 text-ink">
          <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold tracking-wider uppercase">
            <Sparkles aria-hidden size={16} strokeWidth={2.75} />
            Side Request
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-cream px-2.5 py-0.5 text-xs font-extrabold tabular-nums">
            <Pause aria-hidden size={12} strokeWidth={3} />
            Main timer paused · {pausedSec}s left
          </span>
        </div>

        <div className="px-5 pt-4 pb-5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex min-w-0 items-center gap-2 rounded-full border-2 border-ink py-0.5 pr-3 pl-1 font-display text-sm font-extrabold"
              style={{ backgroundColor: team.color, color: getContrastTextColor(team.color) }}
            >
              <TeamAvatar team={team} size="xs" />
              <span className="truncate">{team.name}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-ink-surface px-2.5 py-1 text-xs font-extrabold text-cream tabular-nums">
              <Clock aria-hidden size={12} strokeWidth={2.75} />
              {offer.seconds}s
            </span>
          </div>

          <div className="mt-4 text-center">
            <span aria-hidden className="block text-5xl leading-none">
              {offer.emoji}
            </span>
            <h2 className="mt-2.5 font-display text-3xl leading-tight font-extrabold tracking-[-0.03em] text-ink">
              {offer.titleEn}
            </h2>
            <p lang="vi" className="mt-0.5 font-display text-lg font-bold text-ink/65">
              {offer.titleVi}
            </p>
          </div>

          <div className="mt-3 rounded-2xl border-2 border-ink bg-cream-deck px-4 py-3 text-center">
            <p className="text-base leading-snug font-semibold text-ink">{offer.descEn}</p>
            <p lang="vi" className="mt-1.5 text-sm leading-snug font-medium text-ink/70">
              {offer.descVi}
            </p>
          </div>

          <div className="mt-3 flex flex-col items-center rounded-2xl border-2 border-ink bg-ink px-4 py-2.5 text-center text-cream shadow-[0_3px_0_var(--ink-shadow)]">
            <p className="font-display text-2xl leading-none font-extrabold text-amber tabular-nums">
              +{offer.rewardPoints} BONUS {offer.rewardPoints === 1 ? 'PT' : 'PTS'}
            </p>
            <p className="mt-1 text-xs font-semibold text-frost">{offer.rewardReason}</p>
          </div>

          {status === 'offered' ? (
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onAccept}
                className="tactile-btn inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald px-4 font-display text-xl font-extrabold text-cream"
                style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
              >
                <Check aria-hidden size={22} strokeWidth={3.25} />
                <span>Accept Challenge</span>
              </button>
              <button
                type="button"
                onClick={onRefuse}
                className="tactile-btn tactile-btn-sm inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-ink-surface px-4 font-display text-base font-extrabold text-cream"
              >
                <X aria-hidden size={18} strokeWidth={2.75} />
                <span>Refuse &amp; Keep Playing</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              <div className="rounded-2xl border-2 border-ink bg-ink p-3.5 text-cream shadow-[0_3px_0_var(--ink-shadow)]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold tracking-wider text-frost uppercase">
                      {timerDone
                        ? "Time's up! Judges decide"
                        : challengeEndsAt === null
                          ? 'Ready when you are'
                          : 'Challenge timer'}
                    </p>
                    <p
                      className={`mt-0.5 font-display text-4xl leading-none font-extrabold tabular-nums ${
                        timerDone || timerUrgent ? 'text-coral-light' : 'text-amber'
                      }`}
                    >
                      {formatSideTimer(timeLeftMs)}
                      <span className="ml-1 text-lg font-bold text-frost/80">s</span>
                    </p>
                  </div>
                  {challengeEndsAt === null ? (
                    <button
                      type="button"
                      onClick={() => {
                        setNow(Date.now())
                        onStartTimer()
                      }}
                      className="tactile-btn tactile-btn-sm inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-ink bg-amber px-3.5 font-display text-sm font-extrabold text-ink"
                      style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
                    >
                      <Play aria-hidden size={15} strokeWidth={2.75} className="fill-ink text-ink" />
                      <span>Start {offer.seconds}s Timer</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onResetTimer}
                      className="tactile-btn tactile-btn-sm inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-frost/40 bg-ink-surface px-3 font-display text-sm font-extrabold text-cream"
                    >
                      <RotateCcw aria-hidden size={15} strokeWidth={2.75} />
                      <span>Reset Timer</span>
                    </button>
                  )}
                </div>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-cream/15">
                  <div
                    className="h-full w-full origin-left rounded-full"
                    style={{
                      transform: `scaleX(${ratio})`,
                      backgroundColor: timerDone || timerUrgent ? '#E84A43' : '#F5BD4B',
                      transition: reduced ? 'none' : 'transform 60ms linear, background-color 200ms ease',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onComplete(false)}
                  className="tactile-btn tactile-btn-sm inline-flex min-h-14 flex-col items-center justify-center rounded-2xl border-[2.5px] border-ink bg-foul px-3 py-1.5 font-display text-base leading-tight font-extrabold text-cream"
                  style={{ ['--btn-shadow' as string]: 'var(--foul-shadow)' }}
                >
                  <span className="inline-flex items-center gap-1">
                    <X aria-hidden size={18} strokeWidth={3} />
                    Failed
                  </span>
                  <span className="text-xs font-bold text-cream/85 tabular-nums">(0 pts)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onComplete(true)}
                  className="tactile-btn inline-flex min-h-14 flex-col items-center justify-center rounded-2xl border-[2.5px] border-ink bg-emerald px-3 py-1.5 font-display text-base leading-tight font-extrabold text-cream"
                  style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                >
                  <span className="inline-flex items-center gap-1">
                    <Check aria-hidden size={19} strokeWidth={3.25} />
                    Completed
                  </span>
                  <span className="text-xs font-bold text-amber tabular-nums">
                    (+{offer.rewardPoints} {offer.rewardPoints === 1 ? 'pt' : 'pts'})
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
