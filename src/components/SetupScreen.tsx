import { WORD_PACKS } from '../data/packs.ts'
import { MAX_TIMER_SECONDS, MIN_TIMER_SECONDS, canStart, unseenCount } from '../hooks/gameEngine.ts'
import type { Action, GameState, PartyTeam } from '../types/game.ts'
import { SharedTeamEditor } from './SharedTeamEditor.tsx'
import { SoundToggle } from './SoundToggle.tsx'

export function SetupScreen({
  state,
  partyTeams,
  dispatch,
  onRenameTeam,
  onAddTeam,
  onRemoveTeam,
  onToggleMuted,
}: {
  state: GameState
  partyTeams: readonly PartyTeam[]
  dispatch: (action: Action) => void
  onRenameTeam: (teamId: string, name: string) => void
  onAddTeam: () => void
  onRemoveTeam: (teamId: string) => void
  onToggleMuted: () => void
}) {
  const remaining = unseenCount(state.selectedPackIds, state.seenIds, WORD_PACKS)
  const selected = new Set(state.selectedPackIds)
  const allOn = WORD_PACKS.every((pack) => selected.has(pack.id))
  const ready = canStart({ ...state, teams: partyTeams.map((team) => ({ ...team, score: 0 })) })
  const nameMissing = partyTeams.some((team) => team.name.trim().length === 0)
  const packMissing = state.selectedPackIds.length === 0

  return (
    <section className="flex h-full flex-col bg-ink text-cream">
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em] text-cream">
              Act & Guess
            </h1>
            <SoundToggle muted={state.muted} tone="cream" onToggle={onToggleMuted} />
          </div>
          <p className="mt-2 max-w-[22ch] text-lg text-cream/80">
            One phone. The actor looks. Everyone else yells.
          </p>

          <div className="mt-8">
            <SharedTeamEditor
              teams={partyTeams}
              onRename={onRenameTeam}
              onAdd={onAddTeam}
              onRemove={onRemoveTeam}
            />
          </div>

          <h2 className="mt-8 font-display text-2xl font-extrabold">Packs</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {WORD_PACKS.map((pack) => {
              const on = selected.has(pack.id)
              return (
                <button
                  key={pack.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'TOGGLE_PACK', packId: pack.id })}
                  className={`min-h-16 rounded-2xl border-2 px-3 py-2 text-left ${
                    on ? 'border-cream bg-cream text-ink' : 'border-cream/30 text-cream'
                  }`}
                >
                  <span className="text-2xl" aria-hidden>
                    {pack.emoji}
                  </span>
                  <span className="mt-1 block font-display text-lg font-extrabold">{pack.name}</span>
                </button>
              )
            })}
            <button
              type="button"
              aria-pressed={allOn}
              onClick={() => dispatch({ type: 'MIX_ALL' })}
              className={`col-span-2 min-h-12 rounded-2xl border-2 font-display text-lg font-extrabold ${
                allOn ? 'border-cream bg-cream text-ink' : 'border-cream/30 text-cream'
              }`}
            >
              Mix All
            </button>
          </div>

          <h2 className="mt-8 font-display text-2xl font-extrabold">Turn timer</h2>
          <label className="mt-3 flex min-h-14 items-center gap-3 rounded-2xl bg-cream px-4 text-ink">
            <input
              aria-label="Turn length in seconds"
              type="number"
              inputMode="numeric"
              min={MIN_TIMER_SECONDS}
              max={MAX_TIMER_SECONDS}
              value={state.timerSeconds}
              onChange={(event) => {
                const seconds = Number(event.target.value)
                if (!Number.isInteger(seconds)) return
                dispatch({ type: 'SET_TIMER', seconds })
              }}
              className="min-h-14 w-full bg-transparent font-display text-3xl font-extrabold outline-none"
            />
            <span className="shrink-0 font-semibold">seconds</span>
          </label>

          <button
            type="button"
            role="switch"
            aria-checked={state.strictMode}
            onClick={() => dispatch({ type: 'SET_STRICT', on: !state.strictMode })}
            className="mt-6 flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl bg-cream px-4 text-left text-ink"
          >
            <span>
              <span className="block font-display text-lg font-extrabold">Strict mode</span>
              <span className="block text-sm">A foul costs a point if the actor talks.</span>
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
                ? 'Every selected word has been played. The next game reshuffles.'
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
          {packMissing ? <p className="mb-2 text-sm">Pick at least one pack.</p> : null}
          <button
            type="button"
            disabled={!ready}
            onClick={() => dispatch({ type: 'START_GAME' })}
            className="h-16 w-full rounded-2xl bg-cream font-display text-2xl font-extrabold text-ink"
          >
            Start Game
          </button>
        </div>
      </div>
    </section>
  )
}
