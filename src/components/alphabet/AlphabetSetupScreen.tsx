import { ALPHABET_WORDS } from '../../data/alphabetWords.ts'
import {
  canStartAlphabet,
  unseenAlphabetCount,
} from '../../hooks/alphabetEngine.ts'
import type { AlphabetAction, AlphabetState } from '../../types/alphabet.ts'
import type { PartyTeam } from '../../types/game.ts'
import { SharedTeamEditor } from '../SharedTeamEditor.tsx'
import { SoundToggle } from '../SoundToggle.tsx'

const LADDERS: Array<{ length: AlphabetState['ladderLength']; label: string; hint: string }> = [
  { length: 10, label: 'Classic 10', hint: '60s default' },
  { length: 7, label: 'Quick 7', hint: '45s default' },
  { length: 26, label: 'A–Z Marathon', hint: '120s default' },
]

const TIMERS: AlphabetState['timerSeconds'][] = [45, 60, 90, 120]

export function AlphabetSetupScreen({
  state,
  muted,
  partyTeams,
  dispatch,
  onRenameTeam,
  onAddTeam,
  onRemoveTeam,
  onToggleMuted,
}: {
  state: AlphabetState
  muted: boolean
  partyTeams: readonly PartyTeam[]
  dispatch: (action: AlphabetAction) => void
  onRenameTeam: (teamId: string, name: string) => void
  onAddTeam: () => void
  onRemoveTeam: (teamId: string) => void
  onToggleMuted: () => void
}) {
  const remaining = unseenAlphabetCount(state.seenIds, ALPHABET_WORDS)
  const ready = canStartAlphabet(partyTeams)
  const nameMissing = partyTeams.some((team) => team.name.trim().length === 0)

  return (
    <section className="flex h-full flex-col bg-ink text-cream">
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em] text-cream">
              Alphabet Dash
            </h1>
            <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
          </div>
          <p className="mt-2 max-w-[28ch] text-lg text-cream/80">
            Act freely. Speak only one word at a time. Climb the ladder before the buzzer.
          </p>

          <div className="mt-8">
            <SharedTeamEditor
              teams={partyTeams}
              onRename={onRenameTeam}
              onAdd={onAddTeam}
              onRemove={onRemoveTeam}
            />
          </div>

          <h2 className="mt-8 font-display text-2xl font-extrabold">Ladder</h2>
          <div className="mt-3 grid gap-2">
            {LADDERS.map((mode) => {
              const on = state.ladderLength === mode.length
              return (
                <button
                  key={mode.length}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'SET_LADDER', length: mode.length })}
                  className={`min-h-16 rounded-2xl border-2 px-4 py-3 text-left ${
                    on ? 'border-cream bg-cream text-ink' : 'border-cream/30 text-cream'
                  }`}
                >
                  <span className="block font-display text-xl font-extrabold">{mode.label}</span>
                  <span className={`block text-sm ${on ? 'text-ink/65' : 'text-cream/70'}`}>
                    {mode.hint}
                  </span>
                </button>
              )
            })}
          </div>

          {state.ladderLength !== 26 ? (
            <>
              <h2 className="mt-8 font-display text-2xl font-extrabold">Starting letter</h2>
              <div className="mt-3 grid grid-cols-2 gap-2">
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
                      className={`min-h-14 rounded-2xl border-2 font-display text-lg font-extrabold ${
                        on ? 'border-cream bg-cream text-ink' : 'border-cream/30 text-cream'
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
                  className={`min-h-14 rounded-2xl border-2 font-display text-xl font-extrabold ${
                    on ? 'border-cream bg-cream text-ink' : 'border-cream/30 text-cream'
                  }`}
                >
                  {seconds}s
                </button>
              )
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={state.strictMode}
            onClick={() => dispatch({ type: 'SET_STRICT', on: !state.strictMode })}
            className="mt-6 flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl bg-cream px-4 text-left text-ink"
          >
            <span>
              <span className="block font-display text-lg font-extrabold">Strict mode</span>
              <span className="block text-sm">Show Foul when the clue-giver slips.</span>
            </span>
            <span
              aria-hidden
              className={`relative h-8 w-14 shrink-0 rounded-full ${state.strictMode ? 'bg-ink' : 'bg-ink/20'}`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-cream ${state.strictMode ? 'left-7' : 'left-1'}`}
              />
            </span>
          </button>

          <div className="mt-6 mb-4 flex items-center justify-between gap-3">
            <p className="text-sm text-cream/80">
              {remaining === 0
                ? 'Every word has been played. The next round reshuffles.'
                : `${remaining} words still unseen`}
            </p>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_SEEN' })}
              disabled={state.seenIds.length === 0}
              className="min-h-12 shrink-0 rounded-xl border-2 border-cream/40 px-3 text-sm font-semibold"
            >
              Reset Seen Words
            </button>
          </div>
        </div>

        <div className="px-5 pt-3 pb-safe">
          {nameMissing ? <p className="mb-2 text-sm">Give every team a name.</p> : null}
          <button
            type="button"
            disabled={!ready}
            onClick={() => dispatch({ type: 'START_GAME' })}
            className="h-16 w-full rounded-2xl bg-cream font-display text-2xl font-extrabold text-ink"
          >
            Start Alphabet Dash
          </button>
        </div>
      </div>
    </section>
  )
}
