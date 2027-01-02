import { useState } from 'react'
import { motion } from 'motion/react'
import { Check, ChevronRight, Play, Plus, RotateCcw, Upload } from 'lucide-react'
import {
  MAX_TIMER_SECONDS,
  MIN_TIMER_SECONDS,
  canStart,
  cardsForPacks,
  unseenCount,
} from '../hooks/gameEngine.ts'
import type { WordLibraryActions } from '../hooks/useWordLibrary.ts'
import type { Action, GameState, PartyTeam } from '../types/game.ts'
import { CategoryWordsDialog } from './CategoryWordsDialog.tsx'
import { CreateCategoryDialog } from './CreateCategoryDialog.tsx'
import { HomeJsonUploadDialog } from './HomeJsonUploadDialog.tsx'
import { RoundsPicker } from './RoundsPicker.tsx'
import { SharedTeamEditor } from './SharedTeamEditor.tsx'
import { SoundToggle } from './SoundToggle.tsx'

const TIMER_PRESETS = [30, 60, 90, 120]

export function SetupScreen({
  state,
  partyTeams,
  wordLibrary,
  reduced,
  dispatch,
  onRenameTeam,
  onUpdateTeam,
  onAddTeam,
  onRemoveTeam,
  onReorderTeams,
  onToggleMuted,
}: {
  state: GameState
  partyTeams: readonly PartyTeam[]
  wordLibrary: WordLibraryActions
  reduced: boolean
  dispatch: (action: Action) => void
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
  const { packs } = wordLibrary
  const [viewingPackId, setViewingPackId] = useState<string | null>(null)
  const [showCreateCategory, setShowCreateCategory] = useState(false)
  const [showHomeUpload, setShowHomeUpload] = useState(false)

  const viewingPack = viewingPackId
    ? (packs.find((pack) => pack.id === viewingPackId) ?? null)
    : null

  const remaining = unseenCount(state.selectedPackIds, state.seenIds, packs)
  const teamCount = Math.max(2, partyTeams.length)
  const perTeamRemaining = Math.floor(remaining / teamCount)
  const selectedWordCount = cardsForPacks(state.selectedPackIds, packs).length
  const selected = new Set(state.selectedPackIds)
  const allOn = packs.every((pack) => selected.has(pack.id))
  const ready = canStart(
    { ...state, teams: partyTeams.map((team) => ({ ...team, score: 0 })) },
    packs,
  )
  const nameMissing = partyTeams.some((team) => team.name.trim().length === 0)
  const packMissing = state.selectedPackIds.length === 0
  const wordsMissing = !packMissing && selectedWordCount === 0

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 0%, rgb(201 56 52 / 0.22) 0%, rgb(245 189 75 / 0.08) 38%, transparent 62%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border-[2.5px] border-ink bg-cream shadow-[0_4px_0_var(--ink-shadow)] sm:h-16 sm:w-16">
                <img
                  src="/favicon.png"
                  alt="Nhà 33 đêm vui New Year logo"
                  className="h-full w-full scale-[1.15] object-contain"
                />
              </div>
              <h1 className="font-display text-[1.45rem] leading-[1.12] font-extrabold tracking-[-0.035em] text-balance text-cream drop-shadow-[0_3px_0_var(--ink-shadow)] sm:text-3xl">
                <span className="block whitespace-nowrap">Nhà 33 đêm vui</span>
                <span className="block text-amber">New Year</span>
              </h1>
            </div>
            <SoundToggle muted={state.muted} tone="cream" onToggle={onToggleMuted} />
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

          <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-extrabold">Packs</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHomeUpload(true)}
                className="tactile-btn tactile-btn-sm inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-frost/35 bg-ink-surface/85 px-3 font-display text-xs font-extrabold text-cream sm:text-sm"
              >
                <Upload aria-hidden size={14} strokeWidth={2.75} />
                <span>Upload JSON</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateCategory(true)}
                className="tactile-btn tactile-btn-sm inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-ink bg-amber px-3 font-display text-xs font-extrabold text-ink sm:text-sm"
                style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
              >
                <Plus aria-hidden size={15} strokeWidth={3} />
                <span>New Category</span>
              </button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {packs.map((pack) => {
              const on = selected.has(pack.id)
              return (
                <div
                  key={pack.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border-[2.5px] shadow-[0_3px_0_var(--ink-shadow)] ${
                    on
                      ? 'border-ink bg-cream text-ink'
                      : 'border-frost/30 bg-ink-surface/75 text-cream'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => dispatch({ type: 'TOGGLE_PACK', packId: pack.id })}
                    className="flex-1 px-3.5 pt-2.5 pb-2 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xl" aria-hidden>
                        {pack.emoji}
                      </span>
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-full border-2 ${
                          on
                            ? 'border-ink bg-emerald text-cream'
                            : 'border-frost/35 bg-transparent text-transparent'
                        }`}
                        aria-hidden
                      >
                        <Check size={14} strokeWidth={3.5} />
                      </span>
                    </div>
                    <span className="mt-1.5 block font-display text-lg leading-tight font-extrabold">
                      {pack.name}
                    </span>
                    <span
                      className={`block text-xs font-semibold ${on ? 'text-ink/60' : 'text-cream/60'}`}
                    >
                      {pack.words.length} {pack.words.length === 1 ? 'word' : 'words'}
                      {pack.isCustom ? ' · Custom' : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingPackId(pack.id)}
                    aria-label={`View and edit words in ${pack.name}`}
                    className={`flex min-h-9 w-full items-center justify-between border-t px-3.5 py-1.5 text-xs font-bold ${
                      on
                        ? 'border-ink/15 bg-ink/5 text-ink/80 hover:bg-ink/10'
                        : 'border-frost/15 bg-ink/30 text-frost hover:bg-ink/45'
                    }`}
                  >
                    <span>View words</span>
                    <ChevronRight aria-hidden size={14} strokeWidth={2.5} />
                  </button>
                </div>
              )
            })}
            <button
              type="button"
              aria-pressed={allOn}
              onClick={() => dispatch({ type: 'MIX_ALL' })}
              className={`tactile-btn tactile-btn-sm col-span-2 min-h-12 rounded-2xl border-[2.5px] font-display text-lg font-extrabold ${
                allOn
                  ? 'border-ink bg-amber text-ink [--btn-shadow:var(--amber-shadow)]'
                  : 'border-frost/30 bg-ink-surface/75 text-cream [--btn-shadow:var(--ink-shadow)]'
              }`}
            >
              Mix All Packs
            </button>
          </div>

          <h2 className="mt-8 font-display text-2xl font-extrabold">Turn timer</h2>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {TIMER_PRESETS.map((preset) => {
              const on = state.timerSeconds === preset
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'SET_TIMER', seconds: preset })}
                  className={`tactile-btn tactile-btn-sm min-h-12 rounded-2xl border-[2.5px] font-display text-lg font-extrabold ${
                    on
                      ? 'border-ink bg-cream text-ink [--btn-shadow:var(--ink-shadow)]'
                      : 'border-frost/30 bg-ink-surface/75 text-cream [--btn-shadow:var(--ink-shadow)]'
                  }`}
                >
                  {preset}s
                </button>
              )
            })}
          </div>
          <label className="mt-2.5 flex min-h-13 items-center gap-3 rounded-2xl border-[2.5px] border-ink bg-cream px-4 text-ink shadow-[0_4px_0_var(--ink-shadow)]">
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
              className="min-h-12 w-full bg-transparent font-display text-2xl font-extrabold outline-none tabular-nums"
            />
            <span className="shrink-0 text-sm font-bold text-ink/70 uppercase">seconds</span>
          </label>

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
              <span className="block text-sm text-ink/70">A foul costs a point if the actor talks.</span>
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
                ? 'Every selected word has been played. Next game reshuffles.'
                : remaining < teamCount
                  ? `${remaining} unseen left (fewer than ${teamCount} teams). Next game reshuffles.`
                  : `${remaining} words unseen · ${perTeamRemaining} per team`}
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
          {packMissing ? <p className="mb-2 text-sm font-semibold text-coral-light">Pick at least one pack.</p> : null}
          {wordsMissing ? (
            <p className="mb-2 text-sm font-semibold text-coral-light">
              Selected packs have no words yet. Add words or pick another pack.
            </p>
          ) : null}
          <button
            type="button"
            disabled={!ready}
            onClick={() => dispatch({ type: 'START_GAME' })}
            className="tactile-btn inline-flex h-16 w-full items-center justify-center gap-3 rounded-2xl border-[3px] border-ink bg-coral font-display text-2xl font-extrabold text-cream"
            style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
          >
            <Play aria-hidden size={24} strokeWidth={2.75} className="fill-cream text-cream" />
            <span>Start Game</span>
          </button>
        </div>
      </div>

      <CategoryWordsDialog
        pack={viewingPack}
        isModified={viewingPack ? wordLibrary.isPackModified(viewingPack.id) : false}
        onClose={() => setViewingPackId(null)}
        onAddWord={wordLibrary.addWord}
        onUpdateWord={wordLibrary.updateWord}
        onDeleteWord={wordLibrary.deleteWord}
        onImportWords={wordLibrary.importCategoryWords}
        onUpdateCategory={wordLibrary.updateCategory}
        onDeleteCategory={(packId) => {
          dispatch({ type: 'DESELECT_PACK', packId })
          wordLibrary.deleteCategory(packId)
        }}
        onResetPackDefaults={wordLibrary.resetPackDefaults}
      />

      <CreateCategoryDialog
        open={showCreateCategory}
        onClose={() => setShowCreateCategory(false)}
        onCreate={(input) => {
          const created = wordLibrary.addCategory(input)
          dispatch({ type: 'SELECT_PACKS', packIds: [created.id] })
          setShowCreateCategory(false)
          setViewingPackId(created.id)
        }}
      />

      <HomeJsonUploadDialog
        open={showHomeUpload}
        packs={packs}
        onClose={() => setShowHomeUpload(false)}
        onImportCategories={(categories) => {
          const result = wordLibrary.importCategoriesBatch(categories)
          if (result.createdPackIds.length > 0) {
            dispatch({ type: 'SELECT_PACKS', packIds: result.createdPackIds })
          }
          return result
        }}
      />
    </section>
  )
}
