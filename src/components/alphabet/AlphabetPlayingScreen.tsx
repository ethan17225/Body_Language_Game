import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { Ban, Check, FastForward, RotateCcw, SkipForward } from 'lucide-react'
import {
  alphabetStreakBonus,
  alphabetTurnPoints,
  completingSweep,
  solvedCount,
} from '../../hooks/alphabetEngine.ts'
import { activeTeam } from '../../hooks/gameEngine.ts'
import { getFireStreakSpec, streakPointsFor } from '../../lib/fireStreakConfig.ts'
import { getContrastTextColor } from '../../lib/teamTheme.ts'
import type { AlphabetState } from '../../types/alphabet.ts'
import type { Outcome } from '../../types/game.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { AlphabetCard, type AlphabetCardHandle } from './AlphabetCard.tsx'
import { AlphabetRibbon } from './AlphabetRibbon.tsx'

function formatTimerDisplay(timeLeftMs: number): string {
  const clamped = Math.max(0, timeLeftMs)
  if (clamped > 0 && clamped <= 10_000) {
    return (clamped / 1000).toFixed(1)
  }
  return String(Math.ceil(clamped / 1000))
}

export function AlphabetPlayingScreen({
  state,
  muted,
  reduced,
  onResolve,
  onUndo,
  onSkipTurn,
  onTimeUp,
  onTick,
  onToggleMuted,
}: {
  state: AlphabetState
  muted: boolean
  reduced: boolean
  onResolve: (outcome: Outcome) => void
  onUndo: () => void
  onSkipTurn: () => void
  onTimeUp: () => void
  onTick: (second: number) => void
  onToggleMuted: () => void
}) {
  const team = activeTeam(state)
  const isPresent = useIsPresent()
  const [fallbackEndsAt] = useState(() => Date.now() + state.timerSeconds * 1000)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [shaking, setShaking] = useState(false)
  const cardRef = useRef<AlphabetCardHandle>(null)
  const onTimeUpRef = useRef(onTimeUp)
  const onTickRef = useRef(onTick)
  const timerFrozen = useRef(false)
  const shakeTimerRef = useRef<number | null>(null)
  const swept = state.sweepBonus === 3
  const endsAt = state.turnEndsAt ?? fallbackEndsAt
  const timeLeft = Math.max(0, endsAt - now)

  useEffect(() => {
    onTimeUpRef.current = onTimeUp
    onTickRef.current = onTick
  }, [onTimeUp, onTick])

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (swept || !isPresent) {
      timerFrozen.current = true
      return
    }
    if (endsAt <= Date.now()) {
      onTimeUpRef.current()
      return
    }
    let ended = false
    const id = window.setInterval(() => {
      if (timerFrozen.current) {
        window.clearInterval(id)
        return
      }
      const current = Date.now()
      setNow(current)
      if (current >= endsAt && !ended) {
        ended = true
        window.clearInterval(id)
        onTimeUpRef.current()
      }
    }, 50)
    return () => window.clearInterval(id)
  }, [endsAt, isPresent, swept])

  const wholeSecond = Math.ceil((swept ? 0 : timeLeft) / 1000)
  const previousSecond = useRef(wholeSecond)
  useEffect(() => {
    if (previousSecond.current !== wholeSecond && wholeSecond > 0 && wholeSecond <= 10) {
      onTickRef.current(wholeSecond)
    }
    previousSecond.current = wholeSecond
  }, [wholeSecond])

  const handleUndo = () => {
    if (busy || !state.undo) return
    onUndo()
  }

  useEffect(() => {
    if (!isPresent) return
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        cardRef.current?.fling('got-it')
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        cardRef.current?.fling('passed')
      } else if (event.key === 'Backspace' && !busy && state.undo) {
        event.preventDefault()
        onUndo()
      } else if ((event.key === 'f' || event.key === 'F') && state.strictMode) {
        cardRef.current?.fling('foul')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, isPresent, onUndo, state.strictMode, state.undo])

  const triggerShake = () => {
    if (reduced) return
    setShaking(false)
    window.requestAnimationFrame(() => {
      setShaking(true)
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current)
      shakeTimerRef.current = window.setTimeout(() => setShaking(false), 300)
    })
  }

  const urgent = !swept && timeLeft > 0 && timeLeft <= 10_000
  const critical = !swept && timeLeft > 0 && timeLeft <= 5_000
  const ratio = Math.max(0, Math.min(1, timeLeft / (state.timerSeconds * 1000)))
  const solved = solvedCount(state.slots)
  const turnScore = alphabetTurnPoints(state)
  const streakBonus = alphabetStreakBonus(state.turnOutcomes)
  const nextHitPoints = streakPointsFor(state.streak + 1)
  const current = state.slots.find((slot) => slot.status === 'current')
  const fireSpec = getFireStreakSpec(state.streak)

  return (
    <section
      className={`stage-grid relative flex h-full flex-col overflow-hidden text-cream ${shaking ? 'stage-shake' : ''}`}
      style={{
        backgroundImage: `
          radial-gradient(circle at 50% 42%, ${
            state.streak >= 3 ? fireSpec.palette.glowOuter : `${team.color}22`
          } 0%, transparent 62%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      {state.streak >= 3 && !urgent ? (
        <div
          aria-hidden="true"
          className="fire-screen-vignette"
          style={{
            opacity: 0.45 + fireSpec.intensity * 0.55,
            boxShadow: `inset 0 0 ${Math.round(38 + fireSpec.intensity * 46)}px ${fireSpec.palette.glow}`,
            background: `radial-gradient(ellipse at 50% 85%, ${fireSpec.palette.glowOuter} 0%, transparent 60%)`,
          }}
        />
      ) : null}

      <div
        aria-hidden="true"
        className={`urgency-vignette ${critical ? 'is-critical' : urgent ? 'is-urgent' : ''}`}
      />

      <div className="relative z-10 h-2.5 bg-cream/15">
        <div
          className="h-full w-full origin-left"
          style={{
            transform: `scaleX(${ratio})`,
            background: urgent ? '#E84A43' : state.streak >= 3 ? fireSpec.palette.mid : team.color,
            transition: reduced ? 'none' : 'transform 60ms linear, background-color 200ms ease',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-4 pt-3">
        <header className="flex items-center gap-2">
          <span
            className="tactile-pill inline-flex min-w-0 max-w-[42%] items-center gap-2 rounded-full border-2 border-ink py-1 pr-3.5 pl-1.5 font-display text-base font-extrabold sm:max-w-[50%] sm:text-lg"
            style={{ backgroundColor: team.color, color: getContrastTextColor(team.color) }}
          >
            <TeamAvatar team={team} size="xs" />
            <span className="truncate">{team.name}</span>
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onSkipTurn}
              disabled={busy}
              aria-label="Skip turn"
              title="Skip turn"
              className="tactile-btn tactile-btn-sm inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-frost/60 bg-ink-surface/85 px-3 text-sm font-semibold text-cream sm:px-3.5 sm:text-base"
            >
              <FastForward aria-hidden size={15} strokeWidth={2.75} />
              <span>Skip</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={busy || !state.undo}
              className="tactile-btn tactile-btn-sm inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-frost/60 bg-ink-surface/85 px-3 text-sm font-semibold text-cream sm:px-3.5 sm:text-base"
            >
              <RotateCcw aria-hidden size={15} strokeWidth={2.75} />
              <span>Undo</span>
            </button>
            <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
          </div>
        </header>

        <div className="mt-2 flex items-end justify-between">
          <div>
            <motion.p
              key={solved}
              initial={reduced ? false : { scale: 1.15, y: -2 }}
              animate={{ scale: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 20 }}
              className="inline-block origin-left font-display text-4xl leading-none font-extrabold tabular-nums"
            >
              {solved} / {state.slots.length}
            </motion.p>
            <p className="mt-1 text-xs font-semibold tracking-wider text-cream/65 uppercase">
              letters cleared
              {streakBonus > 0 ? <span className="text-amber"> · +{turnScore} pts</span> : null}
            </p>
          </div>
          <motion.p
            key={urgent ? wholeSecond : 'steady'}
            role="timer"
            aria-label={`${wholeSecond} seconds left`}
            initial={reduced || !urgent ? false : { scale: 1.12 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            className={`font-display text-5xl leading-none font-extrabold tabular-nums sm:text-6xl ${
              critical ? 'timer-shake text-coral-light' : urgent ? 'text-coral-light' : 'text-cream'
            }`}
          >
            {swept ? '0' : formatTimerDisplay(timeLeft)}
          </motion.p>
        </div>

        <div className="mt-2.5">
          <AlphabetRibbon slots={state.slots} reduced={reduced} teamColor={team.color} />
        </div>

        <AnimatePresence>
          {state.loopSerial > 0 ? (
            <motion.p
              key={state.loopSerial}
              initial={reduced ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.25 }}
              className="loop-banner rounded-xl border-2 border-ink bg-amber px-3 text-center font-display text-sm font-extrabold text-ink"
            >
              Looping back to passed letters!
            </motion.p>
          ) : null}
        </AnimatePresence>

        <div className="min-h-0 flex-1 pt-8 pb-3 sm:pt-9">
          <AlphabetCard
            ref={cardRef}
            slot={current}
            streak={state.streak}
            teamColor={team.color}
            reduced={reduced}
            onResolve={(outcome) => {
              if (outcome === 'foul') triggerShake()
              if (outcome === 'got-it' && completingSweep(state.slots)) {
                timerFrozen.current = true
              }
              onResolve(outcome)
            }}
            onLockedChange={setBusy}
          />
        </div>

        <div className="flex h-[27dvh] min-h-36 flex-col gap-2.5 pb-safe sm:h-[29dvh]">
          {state.strictMode ? (
            <button
              type="button"
              disabled={busy || !current}
              onClick={() => cardRef.current?.fling('foul')}
              className="tactile-btn inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-2xl border-[2.5px] border-ink bg-foul font-display text-xl font-extrabold text-cream"
              style={{ ['--btn-shadow' as string]: 'var(--foul-shadow)' }}
            >
              <Ban aria-hidden size={20} strokeWidth={2.75} />
              <span>Foul</span>
            </button>
          ) : null}
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!current}
              aria-disabled={busy || undefined}
              onClick={() => cardRef.current?.fling('passed')}
              className="tactile-btn inline-flex items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-amber font-display text-2xl font-extrabold text-ink sm:text-3xl"
              style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
            >
              <SkipForward aria-hidden size={26} strokeWidth={2.75} />
              <span>Pass</span>
            </button>
            <button
              type="button"
              disabled={!current}
              aria-disabled={busy || undefined}
              onClick={() => cardRef.current?.fling('got-it')}
              className="tactile-btn inline-flex items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-2xl font-extrabold text-cream sm:text-3xl"
              style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
            >
              <Check aria-hidden size={28} strokeWidth={3.25} />
              <span>Got It!</span>
              {nextHitPoints > 1 ? (
                <span className="rounded-full border-2 border-ink bg-amber px-2 py-0.5 font-display text-sm leading-none font-extrabold text-ink tabular-nums sm:text-base">
                  +{nextHitPoints}
                </span>
              ) : null}
            </button>
          </div>
          <p className="hidden text-center text-xs font-semibold tracking-wide text-cream/55 sm:block">
            <kbd className="rounded border border-cream/25 bg-cream/10 px-1.5 py-0.5 font-mono text-[11px]">←</kbd>{' '}
            Pass ·{' '}
            <kbd className="rounded border border-cream/25 bg-cream/10 px-1.5 py-0.5 font-mono text-[11px]">→</kbd>{' '}
            Got It ·{' '}
            <kbd className="rounded border border-cream/25 bg-cream/10 px-1.5 py-0.5 font-mono text-[11px]">⌫</kbd>{' '}
            Undo
            {state.strictMode ? (
              <>
                {' '}
                ·{' '}
                <kbd className="rounded border border-cream/25 bg-cream/10 px-1.5 py-0.5 font-mono text-[11px]">F</kbd>{' '}
                Foul
              </>
            ) : null}
          </p>
        </div>
      </div>
    </section>
  )
}
