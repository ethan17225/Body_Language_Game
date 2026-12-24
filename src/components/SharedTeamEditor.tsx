import type { PartyTeam } from '../types/game.ts'

export function SharedTeamEditor({
  teams,
  onRename,
  onAdd,
  onRemove,
}: {
  teams: readonly PartyTeam[]
  onRename: (teamId: string, name: string) => void
  onAdd: () => void
  onRemove: (teamId: string) => void
}) {
  return (
    <div>
      <h2 className="font-display text-2xl font-extrabold">Teams</h2>
      <ul className="mt-3 space-y-2">
        {teams.map((team, index) => (
          <li key={team.id} className="flex items-center gap-2 rounded-2xl bg-cream p-2 text-ink">
            <span
              aria-hidden
              className="h-10 w-10 shrink-0 rounded-full border-2 border-ink"
              style={{ backgroundColor: team.color }}
            />
            <input
              aria-label={`Team ${index + 1} name`}
              value={team.name}
              maxLength={24}
              autoCapitalize="words"
              autoComplete="off"
              onChange={(event) => onRename(team.id, event.target.value)}
              className="min-h-12 w-full min-w-0 bg-transparent font-display text-2xl font-extrabold outline-none"
            />
            {teams.length > 2 ? (
              <button
                type="button"
                aria-label={`Remove ${team.name || 'team'}`}
                onClick={() => onRemove(team.id)}
                className="h-12 shrink-0 rounded-xl px-3 font-semibold"
              >
                Remove
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {teams.length < 4 ? (
        <button
          type="button"
          onClick={onAdd}
          className="mt-2 min-h-12 w-full rounded-2xl border-2 border-cream/40 font-semibold"
        >
          Add team
        </button>
      ) : null}
    </div>
  )
}
