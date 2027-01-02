import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronUp, Palette, Plus, X } from 'lucide-react'
import type { PartyTeam } from '../types/game.ts'
import { TeamAvatar } from './TeamAvatar.tsx'
import { TeamCustomizeDialog } from './TeamCustomizeDialog.tsx'

export function SharedTeamEditor({
  teams,
  reduced = false,
  onRename,
  onUpdate,
  onAdd,
  onRemove,
  onReorder,
}: {
  teams: readonly PartyTeam[]
  reduced?: boolean
  onRename: (teamId: string, name: string) => void
  onUpdate: (
    teamId: string,
    patch: { name?: string; color?: string; avatar?: string | null },
  ) => void
  onAdd: () => void
  onRemove: (teamId: string) => void
  onReorder?: (fromIndex: number, toIndex: number) => void
}) {
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null)
  const editingTeam = editingTeamId
    ? (teams.find((team) => team.id === editingTeamId) ?? null)
    : null

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold">Teams</h2>
        {onReorder ? (
          <span className="text-xs font-semibold text-cream/65">Turn order · 1 goes first</span>
        ) : null}
      </div>
      <ul className="mt-3 space-y-2.5">
        <AnimatePresence initial={false}>
          {teams.map((team, index) => {
            const labelName = team.name.trim() || `Team ${index + 1}`
            return (
              <motion.li
                key={team.id}
                layout={reduced ? false : 'position'}
                initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? undefined : { opacity: 0, scale: 0.94, height: 0, marginTop: 0 }}
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }}
                className="flex items-center gap-1.5 rounded-2xl border-[2.5px] border-ink bg-cream p-2 text-ink shadow-[0_4px_0_var(--ink-shadow)] sm:gap-2.5"
              >
                {onReorder && teams.length > 1 ? (
                  <div className="flex shrink-0 flex-col gap-0.5">
                    <button
                      type="button"
                      aria-label={`Move ${labelName} up`}
                      disabled={index === 0}
                      onClick={() => onReorder(index, index - 1)}
                      className="grid h-6 w-7 place-items-center rounded-lg border-[1.5px] border-ink/20 text-ink/75 hover:bg-ink/10 disabled:opacity-25 sm:w-8"
                    >
                      <ChevronUp aria-hidden size={14} strokeWidth={3} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${labelName} down`}
                      disabled={index === teams.length - 1}
                      onClick={() => onReorder(index, index + 1)}
                      className="grid h-6 w-7 place-items-center rounded-lg border-[1.5px] border-ink/20 text-ink/75 hover:bg-ink/10 disabled:opacity-25 sm:w-8"
                    >
                      <ChevronDown aria-hidden size={14} strokeWidth={3} />
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  aria-label={`Customize ${labelName} color and picture`}
                  onClick={() => setEditingTeamId(team.id)}
                  className="tactile-btn tactile-btn-sm relative shrink-0 rounded-xl"
                >
                  <TeamAvatar team={team} size="md" fallbackLabel={String(index + 1)} />
                  {onReorder ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -left-1.5 grid h-5 w-5 place-items-center rounded-full border-[1.5px] border-ink bg-amber font-display text-[11px] leading-none font-extrabold text-ink shadow-[0_1px_0_var(--ink-shadow)] tabular-nums"
                    >
                      {index + 1}
                    </span>
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -bottom-1 grid h-5 w-5 place-items-center rounded-full border-[1.5px] border-ink bg-cream text-ink shadow-[0_1px_0_var(--ink-shadow)]"
                  >
                    <Palette size={10} strokeWidth={2.75} />
                  </span>
                </button>
                <input
                  aria-label={`Team ${index + 1} name`}
                  value={team.name}
                  maxLength={24}
                  autoCapitalize="words"
                  autoComplete="off"
                  onChange={(event) => onRename(team.id, event.target.value)}
                  className="min-h-11 w-full min-w-0 bg-transparent font-display text-lg font-extrabold outline-none sm:text-2xl"
                />
                <button
                  type="button"
                  aria-label={`Edit ${labelName} look`}
                  onClick={() => setEditingTeamId(team.id)}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border-2 border-ink/20 px-2 text-xs font-extrabold text-ink/75 hover:bg-ink/10 sm:px-2.5"
                >
                  <Palette aria-hidden size={15} strokeWidth={2.5} />
                  <span className="hidden sm:inline">Look</span>
                </button>
                {teams.length > 2 ? (
                  <button
                    type="button"
                    aria-label={`Remove ${team.name || 'team'}`}
                    onClick={() => onRemove(team.id)}
                    className="grid h-10 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink/20 text-ink/70 hover:bg-coral/15 hover:text-foul sm:w-10"
                  >
                    <X aria-hidden size={18} strokeWidth={2.75} />
                  </button>
                ) : null}
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {teams.length < 4 ? (
        <button
          type="button"
          onClick={onAdd}
          className="tactile-btn tactile-btn-sm mt-3 inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-frost/45 bg-ink-surface/55 font-display text-base font-extrabold text-cream"
        >
          <Plus aria-hidden size={18} strokeWidth={3} />
          <span>Add team</span>
        </button>
      ) : null}

      <TeamCustomizeDialog
        team={editingTeam}
        onClose={() => setEditingTeamId(null)}
        onUpdate={onUpdate}
      />
    </div>
  )
}
