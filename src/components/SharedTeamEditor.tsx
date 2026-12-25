import { AnimatePresence, motion } from 'motion/react'
import { Plus, X } from 'lucide-react'
import type { PartyTeam } from '../types/game.ts'

export function SharedTeamEditor({
  teams,
  reduced = false,
  onRename,
  onAdd,
  onRemove,
}: {
  teams: readonly PartyTeam[]
  reduced?: boolean
  onRename: (teamId: string, name: string) => void
  onAdd: () => void
  onRemove: (teamId: string) => void
}) {
  return (
    <div>
      <h2 className="font-display text-2xl font-extrabold">Teams</h2>
      <ul className="mt-3 space-y-2.5">
        <AnimatePresence initial={false}>
          {teams.map((team, index) => (
            <motion.li
              key={team.id}
              initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.94, height: 0, marginTop: 0 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }}
              className="flex items-center gap-2.5 rounded-2xl border-[2.5px] border-ink bg-cream p-2 text-ink shadow-[0_4px_0_#07070c]"
            >
              <span
                aria-hidden
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink font-display text-lg font-extrabold text-ink shadow-[0_2px_0_#07070c]"
                style={{ backgroundColor: team.color }}
              >
                {(team.name.trim()[0] ?? String(index + 1)).toUpperCase()}
              </span>
              <input
                aria-label={`Team ${index + 1} name`}
                value={team.name}
                maxLength={24}
                autoCapitalize="words"
                autoComplete="off"
                onChange={(event) => onRename(team.id, event.target.value)}
                className="min-h-11 w-full min-w-0 bg-transparent font-display text-xl font-extrabold outline-none sm:text-2xl"
              />
              {teams.length > 2 ? (
                <button
                  type="button"
                  aria-label={`Remove ${team.name || 'team'}`}
                  onClick={() => onRemove(team.id)}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink/20 text-ink/70 hover:bg-coral/15 hover:text-foul"
                >
                  <X aria-hidden size={18} strokeWidth={2.75} />
                </button>
              ) : null}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {teams.length < 4 ? (
        <button
          type="button"
          onClick={onAdd}
          className="tactile-btn tactile-btn-sm mt-3 inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-cream/45 bg-cream/5 font-display text-base font-extrabold text-cream"
        >
          <Plus aria-hidden size={18} strokeWidth={3} />
          <span>Add team</span>
        </button>
      ) : null}
    </div>
  )
}
