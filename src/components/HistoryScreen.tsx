import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronUp, Cloud, CloudOff, Crown, Loader2, Trash2 } from 'lucide-react'
import type { AlphabetState } from '../types/alphabet.ts'
import type { GameState } from '../types/game.ts'
import type {
  AlphabetTurnRecord,
  CharadesTurnRecord,
  GameHistoryEntry,
  GameType,
  SyncStatus,
} from '../types/storage.ts'
import { SoundToggle } from './SoundToggle.tsx'

type Filter = 'all' | GameType

function formatTimestamp(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms))
  } catch {
    return ''
  }
}

function isCharadesTurn(
  turn: CharadesTurnRecord | AlphabetTurnRecord,
): turn is CharadesTurnRecord {
  return 'items' in turn
}

function SyncPill({ status, error }: { status: SyncStatus; error: string | null }) {
  if (status === 'synced') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/50 bg-emerald/20 px-3 py-1 text-xs font-semibold text-cream">
        <Cloud aria-hidden size={14} />
        Cloud synced
      </span>
    )
  }
  if (status === 'connecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-cream/30 bg-cream/10 px-3 py-1 text-xs font-semibold text-cream/85">
        <Loader2 aria-hidden size={14} className="animate-spin" />
        Syncing…
      </span>
    )
  }
  return (
    <span
      title={error ?? 'Offline'}
      className="inline-flex items-center gap-1.5 rounded-full border border-coral/60 bg-coral/20 px-3 py-1 text-xs font-semibold text-cream"
    >
      <CloudOff aria-hidden size={14} />
      Offline
    </span>
  )
}

export function HistoryScreen({
  charades,
  alphabet,
  history,
  muted,
  reduced,
  syncStatus,
  syncError,
  onResumeGame,
  onDeleteEntry,
  onToggleMuted,
}: {
  charades: GameState
  alphabet: AlphabetState
  history: readonly GameHistoryEntry[]
  muted: boolean
  reduced: boolean
  syncStatus: SyncStatus
  syncError: string | null
  onResumeGame: (gameType: GameType) => void
  onDeleteEntry: (id: string) => void
  onToggleMuted: () => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const activeGames: Array<{ type: GameType; label: string; state: GameState | AlphabetState }> = []
  if (charades.phase !== 'SETUP') {
    activeGames.push({ type: 'charades', label: 'Act & Guess', state: charades })
  }
  if (alphabet.phase !== 'SETUP') {
    activeGames.push({ type: 'alphabet', label: 'Alphabet Dash', state: alphabet })
  }

  const filtered = filter === 'all' ? history : history.filter((entry) => entry.gameType === filter)

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 0%, rgb(255 190 11 / 0.14) 0%, transparent 52%),
          radial-gradient(rgb(255 251 245 / 0.055) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-safe">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em] text-cream drop-shadow-[0_3px_0_#07070c]">
                History
              </h1>
              <div className="mt-2">
                <SyncPill status={syncStatus} error={syncError} />
              </div>
            </div>
            <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
          </div>

          {syncStatus === 'error' && syncError ? (
            <p className="mt-3 rounded-2xl border border-coral/50 bg-coral/15 px-4 py-3 text-sm text-cream">
              {syncError}
            </p>
          ) : null}

          {activeGames.length > 0 ? (
            <div className="mt-6">
              <h2 className="font-display text-2xl font-extrabold">In Progress</h2>
              <div className="mt-3 space-y-3">
                {activeGames.map(({ type, label, state }) => (
                  <div
                    key={type}
                    className="rounded-2xl border-2 border-coral/70 bg-cream/10 p-4 shadow-[0_4px_0_#07070c]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-display text-xl font-extrabold">{label}</p>
                        <p className="text-sm text-cream/75">
                          Turn {state.turnNumber} ·{' '}
                          {state.phase === 'CURTAIN'
                            ? 'Ready to act'
                            : state.phase === 'PLAYING'
                              ? 'Round active'
                              : 'Recap'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onResumeGame(type)}
                        className="tactile-btn tactile-btn-sm min-h-11 shrink-0 rounded-xl border-2 border-ink bg-cream px-4 font-display text-base font-extrabold text-ink"
                      >
                        Resume
                      </button>
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {state.teams.map((team) => (
                        <li
                          key={team.id}
                          className="inline-flex items-center gap-2 rounded-full bg-ink/60 px-3 py-1 text-sm"
                        >
                          <span
                            aria-hidden
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <span className="font-semibold">{team.name}</span>
                          <span className="font-display font-extrabold tabular-nums">
                            {team.score}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-6 inline-flex gap-1 rounded-full border-2 border-cream/25 bg-ink/70 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'charades', label: 'Act & Guess' },
                { id: 'alphabet', label: 'Alphabet Dash' },
              ] as const
            ).map((option) => {
              const selected = filter === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(option.id)}
                  className={`relative min-h-10 rounded-full px-4 text-sm font-extrabold ${
                    selected ? 'text-ink' : 'text-cream/80'
                  }`}
                >
                  {selected ? (
                    <motion.span
                      layoutId="historyFilterPill"
                      className="absolute inset-0 rounded-full border-2 border-ink bg-cream"
                      transition={
                        reduced ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 30 }
                      }
                    />
                  ) : null}
                  <span className="relative z-10">{option.label}</span>
                </button>
              )
            })}
          </div>

          <h2 className="mt-6 font-display text-2xl font-extrabold">Past Games</h2>
          {filtered.length === 0 ? (
            <p className="mt-3 rounded-2xl border-2 border-cream/20 bg-cream/5 px-4 py-8 text-center text-cream/75">
              No completed games yet. Finish a match to see the podium and save it here.
            </p>
          ) : (
            <ul className="mt-3 space-y-3 pb-4">
              {filtered.map((entry, idx) => {
                const expanded = expandedId === entry.id
                const winners = new Set(entry.winnerTeamIds)
                const isTie = winners.size > 1
                const winnerNames = entry.teams
                  .filter((team) => winners.has(team.id))
                  .map((team) => team.name)
                  .join(' & ')
                const label = entry.gameType === 'charades' ? 'Act & Guess' : 'Alphabet Dash'
                const emoji = entry.gameType === 'charades' ? '🎭' : '🔤'

                return (
                  <motion.li
                    key={entry.id}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { delay: Math.min(idx, 8) * 0.035, duration: 0.22, ease: [0.23, 1, 0.32, 1] }
                    }
                    className="rounded-2xl border-2 border-cream/20 bg-cream/8 p-4 shadow-[0_4px_0_#07070c]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-xl font-extrabold">
                          <span aria-hidden className="mr-1.5">
                            {emoji}
                          </span>
                          {label}
                        </p>
                        <p className="mt-0.5 text-sm text-cream/70">
                          {formatTimestamp(entry.endedAt)} · {entry.turnsPlayed}{' '}
                          {entry.turnsPlayed === 1 ? 'turn' : 'turns'}
                        </p>
                      </div>
                      {winnerNames ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-amber px-3 py-1 text-xs font-extrabold text-ink">
                          <Crown aria-hidden size={13} strokeWidth={2.75} />
                          {isTie ? `Tie: ${winnerNames}` : winnerNames}
                        </span>
                      ) : null}
                    </div>

                    <ul className="mt-3 space-y-1.5">
                      {entry.teams.map((team) => (
                        <li
                          key={team.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-ink/45 px-3 py-2"
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: team.color }}
                            />
                            <span className="truncate font-semibold">{team.name}</span>
                          </span>
                          <span className="font-display text-xl font-extrabold tabular-nums">
                            {team.score}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : entry.id)}
                        className="tactile-btn tactile-btn-sm inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-cream/30 bg-cream/6 px-3 text-sm font-semibold text-cream"
                      >
                        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        {expanded ? 'Hide turns' : 'View turns'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${label} game`}
                        onClick={() => onDeleteEntry(entry.id)}
                        className="tactile-btn tactile-btn-sm inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-cream/30 bg-cream/6 px-3 text-sm font-semibold text-cream/85"
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {expanded ? (
                        <motion.ol
                          initial={reduced ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={reduced ? undefined : { opacity: 0, height: 0 }}
                          transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                          className="mt-3 space-y-2 overflow-hidden border-t border-cream/15 pt-3"
                        >
                          {entry.turns.map((turn, tIdx) => (
                            <li
                              key={`${entry.id}-turn-${turn.turnNumber}-${tIdx}`}
                              className="rounded-xl bg-ink/50 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2 text-sm font-bold">
                                  <span
                                    aria-hidden
                                    className="h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: turn.teamColor }}
                                  />
                                  Turn {turn.turnNumber} · {turn.teamName}
                                </span>
                                <span className="font-display text-base font-extrabold tabular-nums">
                                  {turn.points > 0 ? `+${turn.points}` : turn.points}
                                </span>
                              </div>
                              {isCharadesTurn(turn) ? (
                                turn.items.length > 0 ? (
                                  <p className="mt-1.5 text-xs text-cream/75">
                                    {(turn.streakBonus ?? 0) > 0 ? (
                                      <span className="mr-1.5 inline-block rounded-full bg-amber/20 px-2 py-0.5 font-bold text-amber">
                                        Streak +{turn.streakBonus}
                                      </span>
                                    ) : null}
                                    {turn.items
                                      .map(
                                        (item) =>
                                          `${item.text} (${
                                            item.outcome === 'got-it'
                                              ? '✓'
                                              : item.outcome === 'passed'
                                                ? 'pass'
                                                : 'foul'
                                          })`,
                                      )
                                      .join(', ')}
                                  </p>
                                ) : (
                                  <p className="mt-1.5 text-xs text-cream/60">No words scored.</p>
                                )
                              ) : (
                                <p className="mt-1.5 text-xs text-cream/75">
                                  {turn.solved}/{turn.ladderLength} cleared
                                  {(turn.streakBonus ?? 0) > 0 ? ` · Streak +${turn.streakBonus}` : ''}
                                  {turn.sweepBonus === 3 ? ' · Perfect Sweep +3' : ''}
                                </p>
                              )}
                            </li>
                          ))}
                        </motion.ol>
                      ) : null}
                    </AnimatePresence>
                  </motion.li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
