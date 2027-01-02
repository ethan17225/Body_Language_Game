import { Plus, Sparkles, Trophy } from 'lucide-react'
import type { Team } from '../types/game.ts'

export function FinalRoundDecisionPanel({
  roundNumber,
  targetRounds,
  teams,
  onFinish,
  onExtend,
}: {
  roundNumber: number
  targetRounds: number
  teams: readonly Team[]
  onFinish: () => void
  onExtend: (extraRounds: number) => void
}) {
  const topScore = teams.length > 0 ? Math.max(...teams.map((t) => t.score)) : 0
  const leaders = teams.filter((t) => t.score === topScore)
  const summaryLabel =
    leaders.length > 1
      ? `Tied at ${topScore} pts: ${leaders.map((t) => t.name).join(' & ')}`
      : leaders[0]
        ? `${leaders[0].name} leads with ${topScore} pts`
        : 'Ready for the podium'

  return (
    <div className="space-y-2.5" data-testid="final-round-decision">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber/45 bg-amber/12 px-3.5 py-2 text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 tracking-wider text-amber uppercase">
          <Sparkles aria-hidden size={14} strokeWidth={2.75} />
          Final Round Complete · {roundNumber}/{targetRounds}
        </span>
        <span className="truncate text-cream/90">{summaryLabel}</span>
      </div>

      <button
        type="button"
        onClick={onFinish}
        className="tactile-btn allin-shimmer inline-flex h-15 w-full items-center justify-center gap-2.5 rounded-2xl border-[3px] border-ink bg-amber font-display text-xl font-extrabold text-ink sm:text-2xl"
        style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
      >
        <Trophy aria-hidden size={22} strokeWidth={2.75} />
        <span>Finish & See Podium</span>
      </button>

      <div>
        <p className="mb-1.5 text-center text-xs font-semibold text-cream/70">
          Want to keep playing?
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onExtend(1)}
            className="tactile-btn tactile-btn-sm inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 border-coral-light/60 bg-coral/25 px-2 font-display text-xs font-extrabold text-cream sm:text-sm"
          >
            <Plus aria-hidden size={13} strokeWidth={3} />
            <span>1 Round</span>
          </button>
          <button
            type="button"
            onClick={() => onExtend(2)}
            className="tactile-btn tactile-btn-sm inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 border-frost/35 bg-ink-surface/85 px-2 font-display text-xs font-extrabold text-cream sm:text-sm"
          >
            <Plus aria-hidden size={13} strokeWidth={3} />
            <span>2 Rounds</span>
          </button>
          <button
            type="button"
            onClick={() => onExtend(3)}
            className="tactile-btn tactile-btn-sm inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 border-frost/35 bg-ink-surface/85 px-2 font-display text-xs font-extrabold text-cream sm:text-sm"
          >
            <Plus aria-hidden size={13} strokeWidth={3} />
            <span>3 Rounds</span>
          </button>
        </div>
      </div>
    </div>
  )
}
