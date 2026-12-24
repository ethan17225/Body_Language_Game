import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { completingSweep, solvedCount } from '../../hooks/alphabetEngine.ts'
import { activeTeam } from '../../hooks/gameEngine.ts'
import type { AlphabetState } from '../../types/alphabet.ts'
import type { Outcome } from '../../types/game.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { AlphabetCard, type AlphabetCardHandle } from './AlphabetCard.tsx'
import { AlphabetRibbon } from './AlphabetRibbon.tsx'

export function AlphabetPlayingScreen({
  state,
  muted,
  reduced,
  onResolve,
  onUndo,
  onTimeUp,
  onTick,
  onToggleMuted,
}: {
  state: AlphabetState
  muted: boolean
  reduced: boolean
  onResolve: (outcome: Outcome) => void
  onUndo: () => void
  onTimeUp: () => void
  onTick: () => void
  onToggleMuted: () => void
}) {
  const team = activeTeam(state)
  const [fallbackEndsAt] = useState(() => Date.now() + state.timerSeconds * 1000)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const cardRef = useRef<AlphabetCardHandle>(null)
  const onTimeUpRef = useRef(onTimeUp)
  const onTickRef = useRef(onTick)
  const timerFrozen = useRef(false)
  const swept = state.sweepBonus === 3
  const endsAt = state.turnEndsAt ?? fallbackEndsAt
  const timeLeft = Math.max(0, endsAt - now)

  useEffect(() => {
    onTimeUpRef.current = onTimeUp
    onTickRef.current = onTick
  }, [onTimeUp, onTick])

  useEffect(() => {
    if (swept) {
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
    }, 100)
    return () => window.clearInterval(id)
  }, [endsAt, swept])

  const second = Math.ceil((swept ? 0 : timeLeft) / 1000)
  const previousSecond = useRef(second)
  useEffect(() => {
    if (previousSecond.current !== second && second > 0 && second <= 10) onTickRef.current()
    previousSecond.current = second
  }, [second])

  useEffect(() => {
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
  }, [busy, onUndo, state.strictMode, state.undo])

  const urgent = second <= 10 && second > 0 && state.sweepBonus !== 3
  const ratio = Math.max(0, timeLeft / (state.timerSeconds * 1000))
  const solved = solvedCount(state.slots)
  const current = state.slots.find((slot) => slot.status === 'current')

  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-ink text-cream">
      {urgent ? <div className="time-vignette" /> : null}
      <div className="relative z-10 h-2.5 bg-cream/15">
        <div
          className="h-full w-full origin-left"
          style={{
            transform: `scaleX(${ratio})`,
            background: urgent ? '#FF5E5B' : '#FFFBF5',
            transition: reduced ? 'none' : 'transform 100ms linear, background-color 180ms linear',
          }}
        />
      </div>
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-4 pt-3">
        <header className="flex items-center gap-2">
          <span
            className="max-w-[46%] truncate rounded-full px-3 py-2 font-display text-lg font-extrabold"
            style={{ backgroundColor: team.color, color: '#14141F' }}
          >
            {team.name}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onUndo}
              disabled={busy || !state.undo}
              className="h-12 rounded-full border-2 border-cream px-4 font-semibold"
            >
              Undo
            </button>
            <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
          </div>
        </header>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <p className="font-display text-4xl leading-none font-extrabold tabular-nums">
              {solved} / {state.slots.length}
            </p>
            <p className="mt-1 text-sm text-cream/70">letters cleared</p>
          </div>
          <motion.p
            key={urgent ? second : 'steady'}
            role="timer"
            aria-label={`${second} seconds left`}
            initial={reduced || !urgent ? false : { scale: 1.12 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            className={`font-display text-6xl leading-none font-extrabold tabular-nums ${urgent ? 'text-coral' : 'text-cream'}`}
          >
            {second}
          </motion.p>
        </div>

        <div className="mt-3">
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
              className="loop-banner rounded-xl bg-amber px-3 text-center font-display text-sm font-extrabold text-ink"
            >
              Looping back to passed letters!
            </motion.p>
          ) : null}
        </AnimatePresence>

        <div className="min-h-0 flex-1 py-3">
          <AlphabetCard
            ref={cardRef}
            slot={current}
            reduced={reduced}
            onResolve={(outcome) => {
              if (outcome === 'got-it' && completingSweep(state.slots)) {
                timerFrozen.current = true
              }
              onResolve(outcome)
            }}
            onLockedChange={setBusy}
          />
        </div>

        <div className="flex h-[32dvh] min-h-40 flex-col gap-3 pb-safe">
          {state.strictMode ? (
            <button
              type="button"
              disabled={busy || !current}
              onClick={() => cardRef.current?.fling('foul')}
              className="h-14 shrink-0 rounded-2xl bg-foul font-display text-xl font-extrabold text-white"
            >
              Foul
            </button>
          ) : null}
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy || !current}
              onClick={() => cardRef.current?.fling('passed')}
              className="rounded-2xl bg-amber font-display text-3xl font-extrabold text-ink"
            >
              Pass
            </button>
            <button
              type="button"
              disabled={busy || !current}
              onClick={() => cardRef.current?.fling('got-it')}
              className="rounded-2xl bg-emerald font-display text-3xl font-extrabold text-white"
            >
              Got It!
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
