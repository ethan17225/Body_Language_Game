import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, ChevronDown, ChevronUp, Cloud, CloudOff, Crown, Loader2, Trash2 } from 'lucide-react'
import type { PausedGames } from '../hooks/useFirestoreSync.ts'
import type { AlphabetState } from '../types/alphabet.ts'
import type { GameState } from '../types/game.ts'
import type { GiftGameState } from '../types/gifts.ts'
import type {
  AlphabetTurnRecord,
  CharadesTurnRecord,
  GameHistoryEntry,
  GameType,
  SyncStatus,
} from '../types/storage.ts'
import { SoundToggle } from './SoundToggle.tsx'
import { TeamAvatar } from './TeamAvatar.tsx'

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
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-bright/50 bg-emerald/25 px-3 py-1 text-xs font-semibold text-cream">
        <Cloud aria-hidden size={14} />
        Cloud synced
      </span>
    )
  }
  if (status === 'connecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-frost/30 bg-ink-surface/75 px-3 py-1 text-xs font-semibold text-cream/85">
        <Loader2 aria-hidden size={14} className="animate-spin" />
        Syncing…
      </span>
    )
  }
  return (
    <span
      title={error ?? 'Offline'}
      className="inline-flex items-center gap-1.5 rounded-full border border-coral-light/60 bg-coral/25 px-3 py-1 text-xs font-semibold text-cream"
    >
      <CloudOff aria-hidden size={14} />
      Offline
    </span>
  )
}

export function HistoryScreen({
  charades,
  alphabet,
  gifts,
  pausedGames,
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
  gifts: GiftGameState
  pausedGames: PausedGames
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

  const inProgressCharades = charades.phase !== 'SETUP' ? charades : pausedGames.charades
  const inProgressAlphabet = alphabet.phase !== 'SETUP' ? alphabet : pausedGames.alphabet
  const inProgressGifts =
    gifts.phase !== 'SETUP' && gifts.phase !== 'FINALE' ? gifts : pausedGames.gifts

  const activeGames: Array<{
    type: GameType
    label: string
    subtitle: string
    badges: Array<{ id: string; name: string; color: string; avatar?: string; score?: number }>
  }> = []
  if (inProgressCharades && inProgressCharades.phase !== 'SETUP') {
    activeGames.push({
      type: 'charades',
      label: 'Act & Guess',
      subtitle: `Rd ${inProgressCharades.roundNumber}/${inProgressCharades.targetRounds} · Turn ${inProgressCharades.turnNumber} · ${
        inProgressCharades.phase === 'CURTAIN'
          ? 'Ready to act'
          : inProgressCharades.phase === 'PLAYING'
            ? 'Round active'
            : 'Recap'
      }`,
      badges: inProgressCharades.teams,
    })
  }
  if (inProgressAlphabet && inProgressAlphabet.phase !== 'SETUP') {
    activeGames.push({
      type: 'alphabet',
      label: 'Alphabet Dash',
      subtitle: `Rd ${inProgressAlphabet.roundNumber}/${inProgressAlphabet.targetRounds} · Turn ${inProgressAlphabet.turnNumber} · ${
        inProgressAlphabet.phase === 'CURTAIN'
          ? 'Ready to act'
          : inProgressAlphabet.phase === 'PLAYING'
            ? 'Round active'
            : 'Recap'
      }`,
      badges: inProgressAlphabet.teams,
    })
  }
  if (
    inProgressGifts &&
    inProgressGifts.phase !== 'SETUP' &&
    inProgressGifts.phase !== 'FINALE'
  ) {
    const remaining = inProgressGifts.gifts.filter((g) => g.status === 'wrapped').length
    activeGames.push({
      type: 'gifts',
      label: 'Gift Tree',
      subtitle: `Round ${inProgressGifts.roundNumber} · ${remaining} ${remaining === 1 ? 'box' : 'boxes'} left`,
      badges: inProgressGifts.players.slice(0, 6).map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        avatar: p.avatar,
      })),
    })
  }

  const filtered = filter === 'all' ? history : history.filter((entry) => entry.gameType === filter)

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 0%, rgb(245 189 75 / 0.16) 0%, transparent 52%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-safe">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-5xl font-extrabold tracking-[-0.04em] text-cream drop-shadow-[0_3px_0_var(--ink-shadow)]">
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
                {activeGames.map(({ type, label, subtitle, badges }) => (
                  <div
                    key={type}
                    className="rounded-2xl border-2 border-coral-light/70 bg-ink-surface/75 p-4 shadow-[0_4px_0_var(--ink-shadow)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-display text-xl font-extrabold">{label}</p>
                        <p className="text-sm text-cream/75">{subtitle}</p>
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
                      {badges.map((team) => (
                        <li
                          key={team.id}
                          className="inline-flex items-center gap-2 rounded-full bg-ink/60 py-1 pr-3 pl-1.5 text-sm"
                        >
                          <TeamAvatar team={team} size="xs" />
                          <span className="font-semibold">{team.name}</span>
                          {team.score !== undefined ? (
                            <span className="font-display font-extrabold tabular-nums">
                              {team.score}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-1 rounded-full border-2 border-frost/25 bg-ink-surface/80 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'charades', label: 'Act & Guess' },
                { id: 'alphabet', label: 'Alphabet' },
                { id: 'gifts', label: 'Gift Tree' },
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
                const label =
                  entry.gameType === 'charades'
                    ? 'Act & Guess'
                    : entry.gameType === 'alphabet'
                      ? 'Alphabet Dash'
                      : 'Gift Tree'
                const emoji =
                  entry.gameType === 'charades'
                    ? '🎭'
                    : entry.gameType === 'alphabet'
                      ? '🔤'
                      : '🎁'
                const isGift = entry.gameType === 'gifts' && Boolean(entry.giftSummary)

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
                    className="rounded-2xl border-2 border-frost/25 bg-ink-surface/75 p-4 shadow-[0_4px_0_var(--ink-shadow)]"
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
                      {isGift && entry.giftSummary ? (
                        <li className="rounded-xl bg-ink/45 px-3 py-2 text-sm text-cream/85">
                          <span className="font-bold tabular-nums">
                            {entry.giftSummary.gifts.filter((g) => g.status === 'opened').length}
                          </span>{' '}
                          gifts exchanged among{' '}
                          <span className="font-bold tabular-nums">
                            {entry.giftSummary.players.length}
                          </span>{' '}
                          friends
                        </li>
                      ) : (
                        entry.teams.map((team) => (
                          <li
                            key={team.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-ink/45 px-3 py-2"
                          >
                            <span className="inline-flex min-w-0 items-center gap-2">
                              <TeamAvatar team={team} size="xs" />
                              <span className="truncate font-semibold">{team.name}</span>
                            </span>
                            <span className="font-display text-xl font-extrabold tabular-nums">
                              {team.score}
                            </span>
                          </li>
                        ))
                      )}
                    </ul>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : entry.id)}
                        className="tactile-btn tactile-btn-sm inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-frost/30 bg-ink/45 px-3 text-sm font-semibold text-cream"
                      >
                        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        {expanded
                          ? isGift
                            ? 'Hide gifts'
                            : 'Hide turns'
                          : isGift
                            ? 'View gift map'
                            : 'View turns'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${label} game`}
                        onClick={() => onDeleteEntry(entry.id)}
                        className="tactile-btn tactile-btn-sm inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-frost/30 bg-ink/45 px-3 text-sm font-semibold text-cream/85"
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
                          {isGift && entry.giftSummary
                            ? entry.giftSummary.gifts.map((gift) => {
                                const giver = gift.giverId
                                  ? entry.giftSummary?.players.find((p) => p.id === gift.giverId)
                                  : null
                                const owner = gift.ownerId
                                  ? entry.giftSummary?.players.find((p) => p.id === gift.ownerId)
                                  : null
                                return (
                                  <li
                                    key={`${entry.id}-gift-${gift.id}`}
                                    className="rounded-xl bg-ink/50 p-3 text-sm"
                                  >
                                    <p className="font-display font-extrabold text-cream">
                                      #{gift.number}{' '}
                                      {gift.revealedContents || gift.label || 'Mystery gift'}
                                    </p>
                                    <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-xs font-semibold text-frost/85">
                                      <span>{giver ? giver.name : '🎅 Santa'}</span>
                                      <ArrowRight aria-hidden size={12} className="text-amber" />
                                      <span className="text-amber">
                                        {owner ? owner.name : 'Unopened'}
                                      </span>
                                    </p>
                                  </li>
                                )
                              })
                            : entry.turns.map((turn, tIdx) => (
                            <li
                              key={`${entry.id}-turn-${turn.turnNumber}-${tIdx}`}
                              className="rounded-xl bg-ink/50 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex flex-wrap items-center gap-2 text-sm font-bold">
                                  <span
                                    aria-hidden
                                    className="h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: turn.teamColor }}
                                  />
                                  Turn {turn.turnNumber} · {turn.teamName}
                                  {turn.bet && turn.bet.accepted ? (
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase ${
                                        turn.bet.won
                                          ? 'bg-emerald text-cream'
                                          : 'bg-foul text-cream'
                                      }`}
                                    >
                                      All In {turn.bet.won ? '×2' : '÷2'}
                                    </span>
                                  ) : null}
                                  {turn.sideRequest && turn.sideRequest.status === 'completed' ? (
                                    <span className="rounded-full bg-amber/25 px-2 py-0.5 text-[10px] font-extrabold text-amber tabular-nums">
                                      {turn.sideRequest.emoji} +{turn.sideRequest.awardedPoints}
                                    </span>
                                  ) : null}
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
