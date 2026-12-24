import { useEffect, useRef } from 'react'
import confetti from 'canvas-confetti'
import { motion } from 'motion/react'
import { activeTeam, turnPoints } from '../hooks/gameEngine.ts'
import type { Action, GameState, Outcome } from '../types/game.ts'
import { SoundToggle } from './SoundToggle.tsx'

export function RecapScreen({
  state,
  reduced,
  dispatch,
  onEndGame,
  onToggleMuted,
}: {
  state: GameState
  reduced: boolean
  dispatch: (action: Action) => void
  onEndGame: () => void
  onToggleMuted: () => void
}) {
  const team = activeTeam(state)
  const scored = turnPoints(state.turnItems)
  const signed = scored > 0 ? `+${scored}` : String(scored)
  const max = Math.max(1, ...state.teams.map((entry) => Math.max(0, entry.score)))
  const fired = useRef(false)

  useEffect(() => {
    if (fired.current || reduced) return
    fired.current = true
    void confetti({
      particleCount: 90,
      spread: 70,
      startVelocity: 34,
      origin: { y: 0.28 },
      colors: [team.color, '#FFFBF5', '#14141F'],
      disableForReducedMotion: true,
      ticks: 160,
    })
  }, [reduced, team.color])

  return (
    <section className="flex h-full flex-col bg-ink text-cream">
      <div style={{ backgroundColor: team.color, color: '#14141F' }} className="shrink-0">
        <div className="mx-auto w-full max-w-xl px-5 pt-safe pb-6">
          <div className="flex justify-end">
            <SoundToggle muted={state.muted} tone="ink" onToggle={onToggleMuted} />
          </div>
          <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em]">{team.name}</h1>
          <p className="mt-1 font-display text-3xl font-extrabold">{signed} this turn</p>
        </div>
      </div>
      <div className="mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <h2 className="font-display text-2xl font-extrabold">Scores</h2>
        <ol className="mt-3 space-y-4">
          {state.teams.map((entry) => (
            <li key={entry.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className={entry.id === team.id ? 'font-extrabold' : 'font-medium'}>{entry.name}</span>
                <span className="font-display text-2xl font-extrabold tabular-nums">{entry.score}</span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-cream/15">
                <motion.div
                  className="h-full w-full origin-left"
                  style={{ backgroundColor: entry.color }}
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: Math.max(0, entry.score) / max }}
                  transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 140, damping: 20 }}
                />
              </div>
            </li>
          ))}
        </ol>
        <h2 className="mt-8 font-display text-2xl font-extrabold">This turn</h2>
        {state.turnItems.length === 0 ? (
          <p className="mt-3 text-cream/80">Time ran out before a word landed.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {state.turnItems.map((item, index) => (
              <motion.li
                key={`${item.card.id}-${index}`}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduced ? { duration: 0 } : { delay: index * 0.045, duration: 0.22 }}
              >
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'TOGGLE_RECAP', index })}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-cream px-4 text-left text-ink"
                >
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold">{item.card.text}</span>
                    <span lang="vi" className="block text-sm font-medium text-ink/65">
                      {item.card.vi}
                    </span>
                  </span>
                  <OutcomeChip outcome={item.outcome} />
                </button>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
      <div className="mx-auto w-full max-w-xl px-5 pt-3 pb-safe">
        <button
          type="button"
          onClick={() => dispatch({ type: 'NEXT_TEAM' })}
          className="h-16 w-full rounded-2xl font-display text-2xl font-extrabold text-ink"
          style={{ backgroundColor: team.color }}
        >
          Next Team
        </button>
        <button
          type="button"
          onClick={onEndGame}
          className="mt-2 h-12 w-full rounded-2xl border-2 border-cream font-semibold text-cream"
        >
          End Game
        </button>
      </div>
    </section>
  )
}

function OutcomeChip({ outcome }: { outcome: Outcome }) {
  const label = outcome === 'got-it' ? 'Got it' : outcome === 'passed' ? 'Pass' : 'Foul'
  const tone =
    outcome === 'got-it'
      ? 'bg-emerald text-white'
      : outcome === 'passed'
        ? 'bg-amber text-ink'
        : 'bg-foul text-white'
  return <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-extrabold ${tone}`}>{label}</span>
}
