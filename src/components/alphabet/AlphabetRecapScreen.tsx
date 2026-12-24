import { useEffect, useRef } from 'react'
import confetti from 'canvas-confetti'
import { motion } from 'motion/react'
import { solvedCount } from '../../hooks/alphabetEngine.ts'
import { activeTeam } from '../../hooks/gameEngine.ts'
import type { AlphabetAction, AlphabetLetterStatus, AlphabetState } from '../../types/alphabet.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { AlphabetRibbon } from './AlphabetRibbon.tsx'

export function AlphabetRecapScreen({
  state,
  muted,
  reduced,
  dispatch,
  onEndGame,
  onToggleMuted,
}: {
  state: AlphabetState
  muted: boolean
  reduced: boolean
  dispatch: (action: AlphabetAction) => void
  onEndGame: () => void
  onToggleMuted: () => void
}) {
  const team = activeTeam(state)
  const solved = solvedCount(state.slots)
  const turnScore = solved + state.sweepBonus
  const signed = turnScore > 0 ? `+${turnScore}` : String(turnScore)
  const max = Math.max(1, ...state.teams.map((entry) => Math.max(0, entry.score)))
  const fired = useRef(false)
  const sweep = state.sweepBonus === 3

  useEffect(() => {
    if (fired.current || reduced) return
    fired.current = true
    void confetti({
      particleCount: sweep ? 160 : 90,
      spread: sweep ? 90 : 70,
      startVelocity: sweep ? 42 : 34,
      origin: { y: 0.28 },
      colors: [team.color, '#FFFBF5', '#14141F', '#FFBE0B'],
      disableForReducedMotion: true,
      ticks: sweep ? 220 : 160,
    })
  }, [reduced, sweep, team.color])

  return (
    <section className="flex h-full flex-col bg-ink text-cream">
      <div style={{ backgroundColor: team.color, color: '#14141F' }} className="shrink-0">
        <div className="mx-auto w-full max-w-xl px-5 pt-safe pb-6">
          <div className="flex justify-end">
            <SoundToggle muted={muted} tone="ink" onToggle={onToggleMuted} />
          </div>
          <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em]">{team.name}</h1>
          <p className="mt-1 font-display text-3xl font-extrabold">{signed} this turn</p>
          {sweep ? (
            <p className="mt-3 inline-block rounded-full bg-ink px-4 py-2 font-display text-lg font-extrabold text-cream">
              PERFECT SWEEP! +3 BONUS
            </p>
          ) : null}
        </div>
      </div>
      <div className="mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <h2 className="font-display text-2xl font-extrabold">Ladder trophy</h2>
        <div className="mt-3">
          <AlphabetRibbon slots={state.slots} reduced={reduced} teamColor={team.color} />
        </div>

        <h2 className="mt-8 font-display text-2xl font-extrabold">Scores</h2>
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
        <ul className="mt-3 space-y-2">
          {state.slots.map((slot, index) => (
            <motion.li
              key={`${slot.word.id}-${index}`}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { delay: index * 0.035, duration: 0.22 }}
            >
              <button
                type="button"
                onClick={() => dispatch({ type: 'TOGGLE_RECAP', index })}
                className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-cream px-4 text-left text-ink"
              >
                <span className="min-w-0">
                  <span className="block font-display text-sm font-extrabold text-ink/55">
                    {slot.letter}
                  </span>
                  <span className="block text-lg font-semibold">{slot.word.word}</span>
                  <span className="block text-sm font-medium text-ink/65">{slot.word.category}</span>
                </span>
                <StatusChip status={slot.status} />
              </button>
            </motion.li>
          ))}
        </ul>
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

function StatusChip({ status }: { status: AlphabetLetterStatus }) {
  const label =
    status === 'got-it'
      ? 'Got it'
      : status === 'passed'
        ? 'Pass'
        : status === 'foul'
          ? 'Foul'
          : status === 'current'
            ? 'Open'
            : 'Skip'
  const tone =
    status === 'got-it'
      ? 'bg-emerald text-white'
      : status === 'passed'
        ? 'bg-amber text-ink'
        : status === 'foul'
          ? 'bg-foul text-white'
          : 'bg-ink/15 text-ink'
  return <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-extrabold ${tone}`}>{label}</span>
}
