import { motion } from 'motion/react'
import { Check, Play, RotateCcw } from 'lucide-react'
import { ALPHABET_WORDS } from '../../data/alphabetWords.ts'
import {
  canStartAlphabet,
  unseenAlphabetCount,
} from '../../hooks/alphabetEngine.ts'
import type { AlphabetAction, AlphabetState } from '../../types/alphabet.ts'
import type { PartyTeam } from '../../types/game.ts'
import { RoundsPicker } from '../RoundsPicker.tsx'
import { SharedTeamEditor } from '../SharedTeamEditor.tsx'
import { SoundToggle } from '../SoundToggle.tsx'

const LADDERS: Array<{ length: AlphabetState['ladderLength']; label: string; hint: string; emoji: string }> = [
  { length: 10, label: 'Classic 10', hint: '60s default · balanced sprint', emoji: '⚡' },
  { length: 7, label: 'Quick 7', hint: '45s default · fast party round', emoji: '🔥' },
  { length: 26, label: 'A–Z Marathon', hint: '120s default · full alphabet gauntlet', emoji: '👑' },
]

const TIMERS: AlphabetState['timerSeconds'][] = [45, 60, 90, 120]

export function AlphabetSetupScreen({
  state,
  muted,
  partyTeams,
  reduced,
  dispatch,
  onRenameTeam,
  onUpdateTeam,
  onAddTeam,
  onRemoveTeam,
  onReorderTeams,
  onToggleMuted,
}: {
  state: AlphabetState
  muted: boolean
  partyTeams: readonly PartyTeam[]
  reduced: boolean
  dispatch: (action: AlphabetAction) => void
  onRenameTeam: (teamId: string, name: string) => void
  onUpdateTeam: (
    teamId: string,
    patch: { name?: string; color?: string; avatar?: string | null },
  ) => void
  onAddTeam: () => void
  onRemoveTeam: (teamId: string) => void
  onReorderTeams: (fromIndex: number, toIndex: number) => void
  onToggleMuted: () => void
}) {
  const remaining = unseenAlphabetCount(state.seenIds, ALPHABET_WORDS)
  const ready = canStartAlphabet(partyTeams)
  const nameMissing = partyTeams.some((team) => team.name.trim().length === 0)

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 0%, rgb(70 150 169 / 0.26) 0%, transparent 56%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em] text-cream drop-shadow-[0_3px_0_var(--ink-shadow)]">
                Alphabet Dash
              </h1>
              <p className="mt-1.5 max-w-[30ch] text-base font-medium text-cream/75 sm:text-lg">
                Act freely. Speak one word at a time. Climb the ladder before the buzzer.
              </p>
            </div>
            <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
          </div>

          <div className="mt-7">
            <SharedTeamEditor
              teams={partyTeams}
              reduced={reduced}
              onRename={onRenameTeam}
              onUpdate={onUpdateTeam}
              onAdd={onAddTeam}
              onRemove={onRemoveTeam}
              onReorder={onReorderTeams}
            />
          </div>

          <h2 className="mt-8 font-display text-2xl font-extrabold">Ladder</h2>
          <div className="mt-3 grid gap-2.5">
            {LADDERS.map((mode) => {
              const on = state.ladderLength === mode.length
              return (
                <button
                  key={mode.length}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'SET_LADDER', length: mode.length })}
                  className={`tactile-btn tactile-btn-sm flex min-h-16 items-center justify-between gap-3 rounded-2xl border-[2.5px] px-4 py-3 text-left ${
                    on
                      ? 'border-ink bg-cream text-ink [--btn-shadow:var(--ink-shadow)]'
                      : 'border-frost/30 bg-ink-surface/75 text-cream [--btn-shadow:var(--ink-shadow)]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className="text-2xl" aria-hidden>
                      {mode.emoji}
                    </span>
                    <span>
                      <span className="block font-display text-xl leading-tight font-extrabold">
                        {mode.label}
                      </span>
                      <span className={`block text-sm ${on ? 'text-ink/65' : 'text-cream/65'}`}>
                        {mode.hint}
                      </span>
                    </span>
                  </span>
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${
                      on
                        ? 'border-ink bg-emerald text-cream'
                        : 'border-frost/35 bg-transparent text-transparent'
                    }`}
                    aria-hidden
                  >
                    <Check size={14} strokeWidth={3.5} />
                  </span>
                </button>
              )
            })}
          </div>

          {state.ladderLength !== 26 ? (
            <>
              <h2 className="mt-8 font-display text-2xl font-extrabold">Starting letter</h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {(
                  [
                    { mode: 'random' as const, label: 'Random streak' },
                    { mode: 'A' as const, label: 'Start at A' },
                  ] as const
                ).map((option) => {
                  const on = state.startMode === option.mode
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      aria-pressed={on}
                      onClick={() => dispatch({ type: 'SET_START', mode: option.mode })}
                      className={`tactile-btn tactile-btn-sm min-h-14 rounded-2xl border-[2.5px] font-display text-lg font-extrabold ${
                        on
                          ? 'border-ink bg-amber text-ink [--btn-shadow:var(--amber-shadow)]'
                          : 'border-frost/30 bg-ink-surface/75 text-cream [--btn-shadow:var(--ink-shadow)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </>
          ) : null}

          <h2 className="mt-8 font-display text-2xl font-extrabold">Timer</h2>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {TIMERS.map((seconds) => {
              const on = state.timerSeconds === seconds
              return (
                <button
                  key={seconds}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'SET_TIMER', seconds })}
                  className={`tactile-btn tactile-btn-sm min-h-14 rounded-2xl border-[2.5px] font-display text-xl font-extrabold ${
                    on
                      ? 'border-ink bg-cream text-ink [--btn-shadow:var(--ink-shadow)]'
                      : 'border-frost/30 bg-ink-surface/75 text-cream [--btn-shadow:var(--ink-shadow)]'
                  }`}
                >
                  {seconds}s
                </button>
              )
            })}
          </div>

          <RoundsPicker
            value={state.estimatedRounds}
            onChange={(rounds) => dispatch({ type: 'SET_ESTIMATED_ROUNDS', rounds })}
          />

          <button
            type="button"
            role="switch"
            aria-checked={state.strictMode}
            onClick={() => dispatch({ type: 'SET_STRICT', on: !state.strictMode })}
            className="tactile-btn tactile-btn-sm mt-6 flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border-[2.5px] border-ink bg-cream px-4 py-2 text-left text-ink"
          >
            <span>
              <span className="block font-display text-lg font-extrabold">Strict mode</span>
              <span className="block text-sm text-ink/70">Show Foul when the clue-giver slips.</span>
            </span>
            <span
              aria-hidden
              className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors duration-150 ${
                state.strictMode ? 'bg-coral' : 'bg-ink/15'
              }`}
            >
              <motion.span
                className="absolute top-0.5 left-0.5 h-6 w-6 rounded-full border-2 border-ink bg-cream"
                animate={{ x: state.strictMode ? 24 : 0 }}
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 28 }}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={state.sideRequestsEnabled}
            onClick={() => dispatch({ type: 'SET_SIDE_REQUESTS', on: !state.sideRequestsEnabled })}
            className="tactile-btn tactile-btn-sm mt-3 flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border-[2.5px] border-ink bg-cream px-4 py-2 text-left text-ink"
          >
            <span>
              <span className="block font-display text-lg font-extrabold">Side requests</span>
              <span className="block text-sm text-ink/70">
                Pause mid-turn for a fun party challenge and bonus points.
              </span>
            </span>
            <span
              aria-hidden
              className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors duration-150 ${
                state.sideRequestsEnabled ? 'bg-amber' : 'bg-ink/15'
              }`}
            >
              <motion.span
                className="absolute top-0.5 left-0.5 h-6 w-6 rounded-full border-2 border-ink bg-cream"
                animate={{ x: state.sideRequestsEnabled ? 24 : 0 }}
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 28 }}
              />
            </span>
          </button>

          <div className="mt-6 mb-5 flex items-center justify-between gap-3">
            <p className="text-sm text-cream/75">
              {remaining === 0
                ? 'Every word has been played. Next round reshuffles.'
                : `${remaining} words still unseen`}
            </p>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_SEEN' })}
              disabled={state.seenIds.length === 0}
              className="tactile-btn tactile-btn-sm inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-frost/35 bg-ink-surface/75 px-3 text-sm font-semibold text-cream"
            >
              <RotateCcw aria-hidden size={14} strokeWidth={2.5} />
              <span>Reset Seen</span>
            </button>
          </div>
        </div>

        <div className="relative border-t border-frost/20 bg-ink/95 px-5 pt-3 pb-safe backdrop-blur-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-ink/95 to-transparent"
          />
          {nameMissing ? <p className="mb-2 text-sm font-semibold text-coral-light">Give every team a name.</p> : null}
          <button
            type="button"
            disabled={!ready}
            onClick={() => dispatch({ type: 'START_GAME' })}
            className="tactile-btn inline-flex h-16 w-full items-center justify-center gap-3 rounded-2xl border-[3px] border-ink bg-teal font-display text-2xl font-extrabold text-cream"
            style={{ ['--btn-shadow' as string]: 'var(--teal-shadow)' }}
          >
            <Play aria-hidden size={24} strokeWidth={2.75} className="fill-cream text-cream" />
            <span>Start Alphabet Dash</span>
          </button>
        </div>
      </div>
    </section>
  )
}
