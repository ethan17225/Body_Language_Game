import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Flame,
  Gift,
  Lock,
  Palette,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  MAX_GIFT_PLAYERS,
  MIN_GIFT_PLAYERS,
  canStartGiftGame,
} from '../../hooks/giftEngine.ts'
import type { PartyTeam } from '../../types/game.ts'
import type { GiftAction, GiftGameState } from '../../types/gifts.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { TeamCustomizeDialog } from '../TeamCustomizeDialog.tsx'
import { GiftCheckInModal } from './GiftCheckInModal.tsx'

export function GiftSetupScreen({
  state,
  partyTeams,
  muted,
  reduced,
  dispatch,
  onTap,
  onToggleMuted,
}: {
  state: GiftGameState
  partyTeams: readonly PartyTeam[]
  muted: boolean
  reduced: boolean
  dispatch: (action: GiftAction) => void
  onTap: () => void
  onToggleMuted: () => void
}) {
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null)
  const [checkInOpen, setCheckInOpen] = useState(false)
  const [checkInGiver, setCheckInGiver] = useState<string | null | 'choose'>('choose')

  const editingPlayer = editingPlayerId
    ? (state.players.find((p) => p.id === editingPlayerId) ?? null)
    : null

  const ready = canStartGiftGame(state)
  const nameMissing = state.players.some((p) => p.name.trim().length === 0)
  const giftMissing = state.gifts.length === 0

  const giftCountByGiver = new Map<string, number>()
  let bonusGiftCount = 0
  for (const gift of state.gifts) {
    if (gift.giverId) {
      giftCountByGiver.set(gift.giverId, (giftCountByGiver.get(gift.giverId) ?? 0) + 1)
    } else {
      bonusGiftCount += 1
    }
  }

  const toggleSetting = (
    key: 'enableDares' | 'enableKeepOrTrade' | 'enableRibbonCards' | 'enableGuessGiver',
    title: string,
    desc: string,
  ) => {
    const on = state.settings[key]
    return (
      <button
        key={key}
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => {
          onTap()
          dispatch({ type: 'SET_SETTINGS', patch: { [key]: !on } })
        }}
        className="tactile-btn tactile-btn-sm flex min-h-15 w-full items-center justify-between gap-3 rounded-2xl border-[2.5px] border-ink bg-cream px-3.5 py-2 text-left text-ink"
      >
        <span className="min-w-0">
          <span className="block font-display text-base leading-tight font-extrabold">
            {title}
          </span>
          <span className="block text-xs text-ink/70">{desc}</span>
        </span>
        <span
          aria-hidden
          className={`relative h-7 w-13 shrink-0 rounded-full border-2 border-ink transition-colors duration-150 ${
            on ? 'bg-emerald' : 'bg-ink/15'
          }`}
        >
          <motion.span
            className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full border-2 border-ink bg-cream"
            animate={{ x: on ? 22 : 0 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 28 }}
          />
        </span>
      </button>
    )
  }

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 0%, rgb(42 122 75 / 0.28) 0%, rgb(245 189 75 / 0.1) 38%, transparent 64%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-[2.5px] border-ink bg-cream text-3xl shadow-[0_4px_0_var(--ink-shadow)] sm:h-16 sm:w-16">
                <span aria-hidden>🎄</span>
              </div>
              <h1 className="font-display text-[1.45rem] leading-[1.12] font-extrabold tracking-[-0.035em] text-cream drop-shadow-[0_3px_0_var(--ink-shadow)] sm:text-3xl">
                <span className="block whitespace-nowrap">Gift Tree Draw</span>
                <span className="block text-amber">Bốc Quà Giáng Sinh</span>
              </h1>
            </div>
            <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
          </div>

          {/* Secret Gift Check-in Summary Card */}
          <div className="mt-6 rounded-3xl border-[2.5px] border-amber/60 bg-ink-surface/90 p-4 shadow-[0_6px_0_var(--ink-shadow)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-amber uppercase">
                  <Lock aria-hidden size={13} strokeWidth={2.75} />
                  <span>Secret Under the Tree</span>
                </p>
                <p className="mt-0.5 font-display text-3xl font-extrabold tabular-nums text-cream">
                  {state.gifts.length}{' '}
                  <span className="text-lg font-bold text-frost/85">
                    {state.gifts.length === 1 ? 'gift' : 'gifts'} checked in
                  </span>
                </p>
                {bonusGiftCount > 0 ? (
                  <p className="text-xs font-semibold text-amber">
                    Includes {bonusGiftCount} Santa Bonus {bonusGiftCount === 1 ? 'gift' : 'gifts'}
                  </p>
                ) : null}
              </div>
              <span aria-hidden className="text-4xl">
                🎁
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onTap()
                  setCheckInGiver('choose')
                  setCheckInOpen(true)
                }}
                className="tactile-btn inline-flex min-h-13 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border-[2.5px] border-ink bg-amber px-2.5 font-display text-sm font-extrabold text-ink sm:text-base"
                style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
              >
                <Gift aria-hidden size={17} strokeWidth={2.75} className="shrink-0" />
                <span>Check In Gift</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTap()
                  setCheckInGiver(null)
                  setCheckInOpen(true)
                }}
                className="tactile-btn tactile-btn-sm inline-flex min-h-13 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border-2 border-frost/35 bg-ink px-2.5 font-display text-sm font-extrabold text-cream"
              >
                <span aria-hidden>🎅</span>
                <span>Santa Bonus</span>
              </button>
            </div>

            {state.gifts.length > 0 ? (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-frost/15 pt-2.5 text-xs text-frost/80">
                <span>Photos &amp; givers are hidden until unwrapping.</span>
                <button
                  type="button"
                  onClick={() => {
                    onTap()
                    dispatch({ type: 'CLEAR_GIFTS' })
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-coral-light/50 bg-coral/15 px-2.5 py-1 font-bold text-cream"
                >
                  <Trash2 aria-hidden size={12} strokeWidth={2.5} />
                  <span>Clear</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Friends Roster */}
          <div className="mt-7 flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-extrabold">
              Friends ({state.players.length})
            </h2>
            {partyTeams.length >= MIN_GIFT_PLAYERS ? (
              <button
                type="button"
                onClick={() => {
                  onTap()
                  dispatch({ type: 'IMPORT_PARTY_TEAMS', teams: partyTeams })
                }}
                className="tactile-btn tactile-btn-sm inline-flex min-h-9 items-center gap-1.5 rounded-xl border-2 border-teal-bright/60 bg-teal/30 px-3 text-xs font-extrabold text-cream"
              >
                <Users aria-hidden size={14} strokeWidth={2.5} />
                <span>Import from Teams</span>
              </button>
            ) : null}
          </div>

          <ul className="mt-3 space-y-2.5">
            <AnimatePresence initial={false}>
              {state.players.map((player, index) => {
                const labelName = player.name.trim() || `Player ${index + 1}`
                const count = giftCountByGiver.get(player.id) ?? 0
                return (
                  <motion.li
                    key={player.id}
                    initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      reduced
                        ? undefined
                        : { opacity: 0, scale: 0.94, height: 0, marginTop: 0 }
                    }
                    transition={
                      reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }
                    }
                    className="flex items-center gap-2 rounded-2xl border-[2.5px] border-ink bg-cream p-2 text-ink shadow-[0_4px_0_var(--ink-shadow)]"
                  >
                    <button
                      type="button"
                      aria-label={`Customize ${labelName}`}
                      onClick={() => setEditingPlayerId(player.id)}
                      className="tactile-btn tactile-btn-sm relative shrink-0 rounded-xl"
                    >
                      <TeamAvatar team={player} size="md" fallbackLabel={String(index + 1)} />
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -bottom-1 grid h-4.5 w-4.5 place-items-center rounded-full border-[1.5px] border-ink bg-cream text-ink"
                      >
                        <Palette size={9} strokeWidth={2.75} />
                      </span>
                    </button>
                    <input
                      aria-label={`Friend ${index + 1} name`}
                      value={player.name}
                      maxLength={24}
                      autoCapitalize="words"
                      autoComplete="off"
                      onChange={(e) =>
                        dispatch({
                          type: 'RENAME_PLAYER',
                          playerId: player.id,
                          name: e.target.value,
                        })
                      }
                      className="min-h-11 w-full min-w-0 bg-transparent font-display text-lg font-extrabold outline-none sm:text-xl"
                    />
                    <button
                      type="button"
                      aria-label={`Check in gift for ${labelName}`}
                      onClick={() => {
                        onTap()
                        setCheckInGiver(player.id)
                        setCheckInOpen(true)
                      }}
                      className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border-2 px-2.5 text-xs font-extrabold ${
                        count > 0
                          ? 'border-ink bg-emerald text-cream'
                          : 'border-ink/20 bg-cream-deck text-ink/80'
                      }`}
                    >
                      <Gift aria-hidden size={14} strokeWidth={2.5} />
                      <span className="tabular-nums">{count > 0 ? `${count}✓` : 'Add'}</span>
                    </button>
                    {state.players.length > MIN_GIFT_PLAYERS ? (
                      <button
                        type="button"
                        aria-label={`Remove ${labelName}`}
                        onClick={() => {
                          onTap()
                          dispatch({ type: 'REMOVE_PLAYER', playerId: player.id })
                        }}
                        className="grid h-10 w-9 shrink-0 place-items-center rounded-xl border-2 border-ink/20 text-ink/70 hover:bg-coral/15 hover:text-foul"
                      >
                        <X aria-hidden size={17} strokeWidth={2.75} />
                      </button>
                    ) : null}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>

          {state.players.length < MAX_GIFT_PLAYERS ? (
            <button
              type="button"
              onClick={() => {
                onTap()
                dispatch({ type: 'ADD_PLAYER' })
              }}
              className="tactile-btn tactile-btn-sm mt-3 inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-frost/45 bg-ink-surface/55 font-display text-base font-extrabold text-cream"
            >
              <Plus aria-hidden size={18} strokeWidth={3} />
              <span>Add friend</span>
            </button>
          ) : null}

          {/* Default Turn Picker */}
          <h2 className="mt-8 font-display text-2xl font-extrabold">Default turn picker</h2>
          <p className="mt-0.5 text-xs text-frost/80">You can still switch before every turn.</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'spin', label: 'Spin Wheel', emoji: '🎡', sub: 'Roulette reveal' },
                { id: 'hot-potato', label: 'Hot Potato', emoji: '🔥', sub: 'Pass to the bell' },
              ] as const
            ).map((opt) => {
              const on = state.settings.defaultPickerMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    onTap()
                    dispatch({ type: 'SET_SETTINGS', patch: { defaultPickerMode: opt.id } })
                  }}
                  className={`tactile-btn tactile-btn-sm min-h-16 rounded-2xl border-[2.5px] px-3 py-2 text-left ${
                    on
                      ? 'border-ink bg-cream text-ink'
                      : 'border-frost/30 bg-ink-surface/75 text-cream'
                  }`}
                >
                  <span className="block font-display text-base font-extrabold">
                    <span aria-hidden className="mr-1.5">
                      {opt.emoji}
                    </span>
                    {opt.label}
                  </span>
                  <span className={`block text-xs ${on ? 'text-ink/65' : 'text-frost/75'}`}>
                    {opt.sub}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Dare Vibe */}
          <h2 className="mt-8 font-display text-2xl font-extrabold">Dare vibe (EN / VI)</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-pressed={state.settings.dareVibe === 'cozy'}
              onClick={() => {
                onTap()
                dispatch({ type: 'SET_SETTINGS', patch: { dareVibe: 'cozy' } })
              }}
              className={`tactile-btn tactile-btn-sm flex min-h-16 flex-col justify-center rounded-2xl border-[2.5px] px-3.5 py-2 text-left ${
                state.settings.dareVibe === 'cozy'
                  ? 'border-ink bg-emerald text-cream [--btn-shadow:var(--emerald-shadow)]'
                  : 'border-frost/30 bg-ink-surface/75 text-cream'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-display text-base font-extrabold">
                <Sparkles aria-hidden size={16} strokeWidth={2.75} />
                <span>Cozy &amp; Silly</span>
              </span>
              <span className="text-xs opacity-85">Songs, toasts, trivia</span>
            </button>
            <button
              type="button"
              aria-pressed={state.settings.dareVibe === 'spicy'}
              onClick={() => {
                onTap()
                dispatch({ type: 'SET_SETTINGS', patch: { dareVibe: 'spicy' } })
              }}
              className={`tactile-btn tactile-btn-sm flex min-h-16 flex-col justify-center rounded-2xl border-[2.5px] px-3.5 py-2 text-left ${
                state.settings.dareVibe === 'spicy'
                  ? 'border-ink bg-coral text-cream [--btn-shadow:var(--crimson-shadow)]'
                  : 'border-frost/30 bg-ink-surface/75 text-cream'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-display text-base font-extrabold">
                <Flame aria-hidden size={16} strokeWidth={2.75} />
                <span>Spicy Party</span>
              </span>
              <span className="text-xs opacity-85">Bold dares &amp; sips</span>
            </button>
          </div>

          {/* Surprise Twists */}
          <h2 className="mt-8 font-display text-2xl font-extrabold">Surprise twists</h2>
          <div className="mt-3 space-y-2.5 pb-6">
            {toggleSetting(
              'enableDares',
              'Festive Dares 🎤',
              '15-second mini-challenges before opening',
            )}
            {toggleSetting(
              'enableKeepOrTrade',
              'Blind Keep or Trade 😈',
              'Swap mystery boxes or steal opened gifts',
            )}
            {toggleSetting(
              'enableRibbonCards',
              'Ribbon Fate Cards 🛡️',
              'Frost Shield, Peek, Santa Choice, Shuffle',
            )}
            {toggleSetting(
              'enableGuessGiver',
              'Guess the Giver 🔮',
              'Reveal who brought it for Mind Reader MVP',
            )}
          </div>
        </div>

        {/* Sticky Start Footer */}
        <div className="relative border-t border-frost/20 bg-ink/95 px-5 pt-3 pb-safe backdrop-blur-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-ink/95 to-transparent"
          />
          {nameMissing ? (
            <p className="mb-2 text-sm font-semibold text-coral-light">
              Give every friend a name.
            </p>
          ) : null}
          {giftMissing ? (
            <p className="mb-2 text-sm font-semibold text-amber">
              Check in at least 1 wrapped gift under the tree to start!
            </p>
          ) : null}
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              onTap()
              dispatch({ type: 'START_GAME' })
            }}
            className="tactile-btn inline-flex h-16 w-full items-center justify-center gap-3 rounded-2xl border-[3px] border-ink bg-emerald font-display text-2xl font-extrabold text-cream"
            style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
          >
            <Play aria-hidden size={24} strokeWidth={2.75} className="fill-cream text-cream" />
            <span>Start Gift Draw!</span>
          </button>
        </div>
      </div>

      <TeamCustomizeDialog
        team={editingPlayer}
        onClose={() => setEditingPlayerId(null)}
        onUpdate={(playerId, patch) => dispatch({ type: 'UPDATE_PLAYER', playerId, patch })}
      />

      <GiftCheckInModal
        open={checkInOpen}
        players={state.players}
        giftCount={state.gifts.length}
        initialGiverId={checkInGiver}
        onClose={() => setCheckInOpen(false)}
        onAddGift={(payload) => {
          onTap()
          dispatch({ type: 'ADD_GIFT', ...payload })
        }}
      />
    </section>
  )
}
