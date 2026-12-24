import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ladderLabel } from '../../hooks/alphabetEngine.ts'
import { activeTeam } from '../../hooks/gameEngine.ts'
import type { AlphabetState } from '../../types/alphabet.ts'
import { SoundToggle } from '../SoundToggle.tsx'

export function AlphabetCurtainScreen({
  state,
  muted,
  reduced,
  onReady,
  onPip,
  onEndGame,
  onToggleMuted,
}: {
  state: AlphabetState
  muted: boolean
  reduced: boolean
  onReady: () => void
  onPip: () => void
  onEndGame: () => void
  onToggleMuted: () => void
}) {
  const team = activeTeam(state)
  const [counting, setCounting] = useState(false)
  const range = ladderLabel(state.slots)

  return (
    <section className="flex h-full flex-col text-ink" style={{ backgroundColor: team.color }}>
      <div className="mx-auto flex h-full w-full max-w-xl flex-col px-6 pt-safe pb-safe">
        <div className="flex items-center justify-between gap-3">
          {!counting ? (
            <button
              type="button"
              onClick={onEndGame}
              className="min-h-12 rounded-full border-2 border-ink/50 px-4 font-semibold text-ink"
            >
              End Game
            </button>
          ) : (
            <span />
          )}
          <SoundToggle muted={muted} tone="ink" onToggle={onToggleMuted} />
        </div>
        {counting ? (
          <Countdown reduced={reduced} onDone={onReady} onPip={onPip} />
        ) : (
          <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <p className="font-display text-lg font-extrabold">Turn {state.turnNumber}</p>
              <h1 className="mt-2 font-display text-5xl font-extrabold tracking-[-0.04em] text-balance">
                {team.name} is up
              </h1>
              <p className="mt-3 text-2xl">Clue-Giver, grab the phone.</p>
              <p className="mt-6 font-display text-3xl font-extrabold">Your Ladder: {range}</p>
              <p className="mt-3 max-w-[24ch] text-xl font-semibold text-balance">
                Act freely, but speak ONLY 1 WORD at a time!
              </p>
              <ul className="mt-8 w-full max-w-sm space-y-2 text-left text-2xl">
                {state.teams.map((entry) => (
                  <li key={entry.id} className="flex items-baseline justify-between gap-4">
                    <span className={entry.id === team.id ? 'font-extrabold' : 'font-medium'}>
                      {entry.name}
                    </span>
                    <span className="font-display text-3xl font-extrabold tabular-nums">
                      {entry.score}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setCounting(true)}
              className="h-16 w-full rounded-2xl bg-ink font-display text-2xl font-extrabold text-cream"
            >
              I'm Ready
            </button>
          </>
        )}
      </div>
    </section>
  )
}

function Countdown({
  reduced,
  onDone,
  onPip,
}: {
  reduced: boolean
  onDone: () => void
  onPip: () => void
}) {
  const [n, setN] = useState(3)
  const onDoneRef = useRef(onDone)
  const onPipRef = useRef(onPip)
  useEffect(() => {
    onDoneRef.current = onDone
    onPipRef.current = onPip
  }, [onDone, onPip])

  useEffect(() => {
    onPipRef.current()
    if (!reduced) navigator.vibrate?.(25)
    let alive = true
    const id = window.setTimeout(() => {
      if (!alive) return
      if (n <= 1) onDoneRef.current()
      else setN(n - 1)
    }, 760)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [n, reduced])

  return (
    <div className="grid flex-1 place-items-center">
      <motion.p
        key={n}
        aria-live="assertive"
        initial={reduced ? { opacity: 1 } : { scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 16 }}
        className="font-display text-[10rem] leading-none font-extrabold"
      >
        {n}
      </motion.p>
    </div>
  )
}
