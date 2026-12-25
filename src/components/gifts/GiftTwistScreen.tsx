import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import {
  ArrowLeftRight,
  Check,
  Flame,
  Gift,
  RotateCcw,
  Shield,
  Shuffle,
  SkipForward,
  Sparkles,
  Timer,
} from 'lucide-react'
import { RIBBON_FATES } from '../../data/giftPrompts.ts'
import {
  getEligiblePlayers,
  getStealableOpenedGifts,
  getSwappableWrappedGifts,
  getUnshieldedOpenedGifts,
} from '../../hooks/giftEngine.ts'
import type { GiftAction, GiftGameState } from '../../types/gifts.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { GiftVisual } from './GiftBoxArt.tsx'

export function GiftTwistScreen({
  state,
  muted,
  reduced,
  dispatch,
  onTap,
  onSwap,
  onChime,
  onTick,
  onToggleMuted,
}: {
  state: GiftGameState
  muted: boolean
  reduced: boolean
  dispatch: (action: GiftAction) => void
  onTap: () => void
  onSwap: () => void
  onChime: () => void
  onTick: () => void
  onToggleMuted: () => void
}) {
  const twist = state.activeTwist
  const pendingGift = state.pendingGiftId
    ? (state.gifts.find((g) => g.id === state.pendingGiftId) ?? null)
    : null
  const activePlayer = state.activePlayerId
    ? (state.players.find((p) => p.id === state.activePlayerId) ?? null)
    : null

  // Dare timer
  const initialSeconds = twist?.kind === 'dare' ? twist.prompt.seconds : 15
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds)
  const [timerRunning, setTimerRunning] = useState(false)
  const timerRef = useRef<number | null>(null)
  const callbacksRef = useRef({ onTick, onChime })
  useEffect(() => {
    callbacksRef.current = { onTick, onChime }
  }, [onTick, onChime])

  useEffect(() => {
    setSecondsLeft(initialSeconds)
    setTimerRunning(false)
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [state.turnNumber, initialSeconds])

  useEffect(() => {
    if (!timerRunning) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
      return
    }
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false)
          callbacksRef.current.onChime()
          return 0
        }
        callbacksRef.current.onTick()
        return prev - 1
      })
    }, 1000)
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }, [timerRunning])

  // Sub-panel selection for Keep-or-Trade & Gift Shuffle
  const [kotPanel, setKotPanel] = useState<'none' | 'wrapped' | 'opened'>('none')
  const [shufflePick, setShufflePick] = useState<string[]>([])

  useEffect(() => {
    setKotPanel('none')
    setShufflePick([])
  }, [state.turnNumber])

  const swappableWrapped = useMemo(
    () =>
      state.activePlayerId && state.pendingGiftId
        ? getSwappableWrappedGifts(state, state.activePlayerId, state.pendingGiftId)
        : [],
    [state],
  )
  const stealableOpened = useMemo(
    () =>
      state.activePlayerId && state.pendingGiftId
        ? getStealableOpenedGifts(state, state.activePlayerId, state.pendingGiftId)
        : [],
    [state],
  )
  const unshieldedOpened = useMemo(() => getUnshieldedOpenedGifts(state), [state])

  const santaChoiceCandidates = useMemo(() => {
    if (!state.activePlayerId || !state.pendingGiftId) return []
    return getEligiblePlayers({
      ...state,
      gifts: state.gifts.filter((g) => g.id !== state.pendingGiftId),
      players: state.players.map((p) =>
        p.id === state.activePlayerId
          ? { ...p, giftsClaimedCount: p.giftsClaimedCount + 1 }
          : p,
      ),
    }).filter((p) => p.id !== state.activePlayerId)
  }, [state])

  if (!twist || !pendingGift || !activePlayer) return null

  const toggleShuffleGift = (id: string) => {
    onTap()
    setShufflePick((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id)
      if (prev.length >= 2) return [prev[1]!, id]
      return [...prev, id]
    })
  }

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 15%, rgb(245 189 75 / 0.22) 0%, rgb(201 56 52 / 0.1) 42%, transparent 66%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-5 pt-safe pb-safe">
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 pt-1">
          <div className="tactile-pill flex min-w-0 items-center gap-2 rounded-full border-2 border-ink bg-cream py-1 pr-3.5 pl-1.5 text-ink">
            <TeamAvatar team={activePlayer} size="sm" />
            <span className="truncate font-display text-sm font-extrabold">{activePlayer.name}</span>
          </div>
          <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
        </header>

        <div className="stage-scroll flex min-h-0 flex-1 flex-col justify-center overflow-y-auto py-4">
          <motion.div
            key={`${twist.kind}-${state.turnNumber}`}
            initial={reduced ? false : { opacity: 0, scale: 0.9, rotateY: 16 }}
            animate={{ opacity: 1, scale: 1, rotateY: 0 }}
            transition={
              reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 24 }
            }
            className="rounded-[28px] border-[3px] border-ink bg-cream p-5 text-ink shadow-[0_8px_0_var(--ink-shadow)]"
          >
            {/* DARE TWIST */}
            {twist.kind === 'dare' ? (
              <div className="flex flex-col items-center text-center">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1 font-display text-xs font-extrabold uppercase ${
                    twist.prompt.vibe === 'spicy'
                      ? 'bg-coral text-cream'
                      : 'bg-emerald text-cream'
                  }`}
                >
                  {twist.prompt.vibe === 'spicy' ? (
                    <Flame size={13} strokeWidth={3} />
                  ) : (
                    <Sparkles size={13} strokeWidth={3} />
                  )}
                  <span>{twist.prompt.vibe === 'spicy' ? 'Spicy Dare' : 'Festive Dare'}</span>
                </span>

                <span aria-hidden className="mt-4 text-5xl">
                  {twist.prompt.emoji}
                </span>

                <h1 className="mt-3 font-display text-2xl leading-snug font-extrabold text-ink sm:text-[1.7rem]">
                  {twist.prompt.en}
                </h1>
                <p className="mt-2.5 rounded-2xl bg-cream-deck px-3.5 py-2.5 text-sm font-semibold text-ink/85">
                  {twist.prompt.vi}
                </p>

                {/* Optional 15s timer */}
                <button
                  type="button"
                  onClick={() => {
                    onTap()
                    if (secondsLeft === 0) setSecondsLeft(twist.prompt.seconds)
                    setTimerRunning((r) => !r)
                  }}
                  className={`tactile-btn tactile-btn-sm mt-5 inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-ink px-5 font-display text-lg font-extrabold tabular-nums ${
                    timerRunning
                      ? 'bg-coral text-cream [--btn-shadow:var(--crimson-shadow)]'
                      : secondsLeft === 0
                        ? 'bg-amber text-ink [--btn-shadow:var(--amber-shadow)]'
                        : 'bg-ink text-cream'
                  }`}
                >
                  <Timer aria-hidden size={18} strokeWidth={2.75} />
                  <span>
                    {timerRunning
                      ? `${secondsLeft}s — Tap to Pause`
                      : secondsLeft === 0
                        ? "Time's up! Restart?"
                        : `Start ${secondsLeft}s Timer`}
                  </span>
                </button>

                <div className="mt-6 grid w-full grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onTap()
                      setTimerRunning(false)
                      dispatch({ type: 'RESOLVE_DARE', status: 'skipped' })
                    }}
                    className="tactile-btn tactile-btn-sm inline-flex h-14 items-center justify-center gap-1 rounded-2xl border-2 border-ink bg-cream-deck font-display text-sm font-extrabold text-ink"
                  >
                    <SkipForward aria-hidden size={16} strokeWidth={2.75} />
                    <span>Skip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChime()
                      setTimerRunning(false)
                      dispatch({ type: 'RESOLVE_DARE', status: 'done' })
                    }}
                    className="tactile-btn col-span-2 inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-lg font-extrabold text-cream"
                    style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                  >
                    <Check aria-hidden size={20} strokeWidth={3} />
                    <span>Done! Unwrap Gift</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* KEEP OR TRADE */}
            {twist.kind === 'keep-or-trade' ? (
              <div className="flex flex-col items-center text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-amber px-3 py-1 font-display text-xs font-extrabold text-ink uppercase">
                  <ArrowLeftRight size={13} strokeWidth={3} />
                  <span>Keep or Trade?</span>
                </span>

                <div className="mt-4">
                  <GiftVisual gift={pendingGift} size="sm" className="mx-auto h-24 w-24 rounded-2xl" />
                  <p className="mt-2 font-display text-xl font-extrabold text-ink">
                    You picked {pendingGift.label || `Box #${pendingGift.number}`}!
                  </p>
                  <p className="text-xs font-semibold text-ink/70">
                    Decide <strong>before</strong> tearing the paper! / Quyết định trước khi xé quà!
                  </p>
                </div>

                {kotPanel === 'none' ? (
                  <div className="mt-5 w-full space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onTap()
                        dispatch({ type: 'KEEP_GIFT' })
                      }}
                      className="tactile-btn inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-lg font-extrabold text-cream"
                      style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                    >
                      <Gift aria-hidden size={20} strokeWidth={2.75} />
                      <span>Keep My Box &amp; Open!</span>
                    </button>

                    {swappableWrapped.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          onTap()
                          setKotPanel('wrapped')
                        }}
                        className="tactile-btn tactile-btn-sm inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-teal font-display text-base font-extrabold text-cream"
                        style={{ ['--btn-shadow' as string]: 'var(--teal-shadow)' }}
                      >
                        <Shuffle aria-hidden size={18} strokeWidth={2.75} />
                        <span>Blind Swap (Unopened Box)</span>
                      </button>
                    ) : null}

                    {stealableOpened.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          onTap()
                          setKotPanel('opened')
                        }}
                        className="tactile-btn tactile-btn-sm inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-coral font-display text-base font-extrabold text-cream"
                        style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
                      >
                        <span aria-hidden>😈</span>
                        <span>Steal an Opened Gift!</span>
                      </button>
                    ) : null}
                  </div>
                ) : kotPanel === 'wrapped' ? (
                  <div className="mt-4 w-full space-y-2.5 text-left">
                    <p className="text-center text-xs font-extrabold text-ink/75 uppercase">
                      Pick a mystery box to swap with:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {swappableWrapped.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            onSwap()
                            dispatch({ type: 'SWAP_WRAPPED_GIFT', targetGiftId: g.id })
                          }}
                          className="tactile-btn tactile-btn-sm flex flex-col items-center gap-1.5 rounded-2xl border-2 border-ink bg-cream-deck p-2 text-center"
                        >
                          <GiftVisual gift={g} size="sm" showShield={false} />
                          <span className="w-full truncate font-display text-xs font-extrabold text-ink">
                            {g.label || `Box #${g.number}`}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setKotPanel('none')}
                      className="tactile-btn tactile-btn-sm h-11 w-full rounded-xl border-2 border-ink/25 bg-cream font-display text-sm font-extrabold text-ink"
                    >
                      Back
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 w-full space-y-2 text-left">
                    <p className="text-center text-xs font-extrabold text-ink/75 uppercase">
                      Steal whose opened gift? They open your mystery box!
                    </p>
                    <div className="space-y-2">
                      {stealableOpened.map((g) => {
                        const owner = g.ownerId
                          ? (state.players.find((p) => p.id === g.ownerId) ?? null)
                          : null
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              onSwap()
                              dispatch({ type: 'STEAL_OPENED_GIFT', targetGiftId: g.id })
                            }}
                            className="tactile-btn tactile-btn-sm flex w-full items-center gap-2.5 rounded-2xl border-2 border-ink bg-cream-deck p-2.5 text-left"
                          >
                            <GiftVisual gift={g} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-sm font-extrabold text-ink">
                                {g.revealedContents || g.label || `Gift #${g.number}`}
                              </p>
                              {owner ? (
                                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-ink/75">
                                  <TeamAvatar team={owner} size="xs" />
                                  <span>{owner.name}</span>
                                </p>
                              ) : null}
                            </div>
                            <span className="shrink-0 rounded-full border border-ink bg-coral px-2.5 py-1 text-xs font-extrabold text-cream">
                              Steal
                            </span>
                          </button>
                        )
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setKotPanel('none')}
                      className="tactile-btn tactile-btn-sm h-11 w-full rounded-xl border-2 border-ink/25 bg-cream font-display text-sm font-extrabold text-ink"
                    >
                      Back
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            {/* RIBBON FATE CARD */}
            {twist.kind === 'ribbon' ? (
              <div className="flex flex-col items-center text-center">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1 font-display text-xs font-extrabold text-ink uppercase"
                  style={{ backgroundColor: RIBBON_FATES[twist.fate].accent }}
                >
                  <Shield size={13} strokeWidth={3} />
                  <span>Ribbon Fate Card</span>
                </span>

                <span aria-hidden className="mt-4 text-5xl">
                  {RIBBON_FATES[twist.fate].emoji}
                </span>
                <h1 className="mt-2 font-display text-3xl font-extrabold text-ink">
                  {twist.titleEn}
                </h1>
                <p className="text-sm font-extrabold text-coral">{twist.titleVi}</p>
                <p className="mt-3 text-sm font-semibold text-ink/85">{twist.descEn}</p>
                <p className="mt-1.5 rounded-2xl bg-cream-deck px-3.5 py-2 text-xs font-semibold text-ink/80">
                  {twist.descVi}
                </p>

                {twist.fate === 'santas-choice' && santaChoiceCandidates.length > 0 ? (
                  <div className="mt-5 w-full space-y-2.5">
                    <p className="text-xs font-extrabold tracking-wider text-ink/70 uppercase">
                      Who goes next?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {santaChoiceCandidates.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onChime()
                            dispatch({
                              type: 'RESOLVE_RIBBON',
                              choice: { action: 'santas-choice', nextPlayerId: p.id },
                            })
                          }}
                          className="tactile-btn tactile-btn-sm flex min-h-12 items-center gap-2 rounded-2xl border-2 border-ink bg-cream-deck px-3 py-2 text-left"
                        >
                          <TeamAvatar team={p} size="sm" />
                          <span className="truncate font-display text-sm font-extrabold text-ink">
                            {p.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : twist.fate === 'gift-shuffle' && unshieldedOpened.length >= 2 ? (
                  <div className="mt-5 w-full space-y-2.5">
                    <p className="text-xs font-extrabold tracking-wider text-ink/70 uppercase">
                      Pick 2 opened gifts to swap ({shufflePick.length}/2):
                    </p>
                    <div className="space-y-2">
                      {unshieldedOpened.map((g) => {
                        const picked = shufflePick.includes(g.id)
                        const owner = g.ownerId
                          ? (state.players.find((p) => p.id === g.ownerId) ?? null)
                          : null
                        return (
                          <button
                            key={g.id}
                            type="button"
                            aria-pressed={picked}
                            onClick={() => toggleShuffleGift(g.id)}
                            className={`tactile-btn tactile-btn-sm flex w-full items-center gap-2.5 rounded-2xl border-2 p-2 text-left ${
                              picked
                                ? 'border-ink bg-amber text-ink'
                                : 'border-ink/25 bg-cream-deck text-ink'
                            }`}
                          >
                            <GiftVisual gift={g} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-sm font-extrabold">
                                {g.revealedContents || g.label || `Gift #${g.number}`}
                              </p>
                              {owner ? (
                                <p className="text-xs font-semibold opacity-75">{owner.name}</p>
                              ) : null}
                            </div>
                            {picked ? <Check size={18} strokeWidth={3.5} /> : null}
                          </button>
                        )
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={shufflePick.length !== 2}
                      onClick={() => {
                        onSwap()
                        dispatch({
                          type: 'RESOLVE_RIBBON',
                          choice: {
                            action: 'gift-shuffle',
                            firstGiftId: shufflePick[0]!,
                            secondGiftId: shufflePick[1]!,
                          },
                        })
                      }}
                      className="tactile-btn inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-coral font-display text-lg font-extrabold text-cream"
                      style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
                    >
                      <Shuffle aria-hidden size={20} strokeWidth={2.75} />
                      <span>Swap These Two!</span>
                    </button>
                  </div>
                ) : twist.fate === 'pass-circle' && unshieldedOpened.length >= 2 ? (
                  <div className="mt-5 grid w-full grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSwap()
                        dispatch({
                          type: 'RESOLVE_RIBBON',
                          choice: { action: 'pass-circle', direction: 'left' },
                        })
                      }}
                      className="tactile-btn inline-flex h-14 items-center justify-center gap-1.5 rounded-2xl border-[3px] border-ink bg-teal font-display text-lg font-extrabold text-cream"
                      style={{ ['--btn-shadow' as string]: 'var(--teal-shadow)' }}
                    >
                      <RotateCcw aria-hidden size={18} strokeWidth={2.75} />
                      <span>Pass Left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSwap()
                        dispatch({
                          type: 'RESOLVE_RIBBON',
                          choice: { action: 'pass-circle', direction: 'right' },
                        })
                      }}
                      className="tactile-btn inline-flex h-14 items-center justify-center gap-1.5 rounded-2xl border-[3px] border-ink bg-emerald font-display text-lg font-extrabold text-cream"
                      style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                    >
                      <span>Pass Right</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onChime()
                      dispatch({ type: 'RESOLVE_RIBBON', choice: { action: 'ack' } })
                    }}
                    className="tactile-btn mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-lg font-extrabold text-cream"
                    style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                  >
                    <Gift aria-hidden size={20} strokeWidth={2.75} />
                    <span>Awesome! Unwrap Gift</span>
                  </button>
                )}
              </div>
            ) : null}

            {/* SANTA'S EMERGENCY SWAP */}
            {twist.kind === 'emergency-swap' ? (
              <div className="flex flex-col items-center text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-coral px-3 py-1 font-display text-xs font-extrabold text-cream uppercase">
                  <span>🎅 Santa&apos;s Emergency Swap!</span>
                </span>
                <h1 className="mt-3 font-display text-2xl font-extrabold text-ink">
                  Oops — the last box is yours!
                </h1>
                <p className="mt-1 text-sm font-semibold text-ink/75">
                  Pick an already-opened gift to trade with. That friend gets to open your mystery
                  box!
                </p>

                <div className="mt-4 w-full space-y-2 text-left">
                  {stealableOpened.map((g) => {
                    const owner = g.ownerId
                      ? (state.players.find((p) => p.id === g.ownerId) ?? null)
                      : null
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          onSwap()
                          dispatch({ type: 'RESOLVE_EMERGENCY_SWAP', targetGiftId: g.id })
                        }}
                        className="tactile-btn tactile-btn-sm flex w-full items-center gap-2.5 rounded-2xl border-2 border-ink bg-cream-deck p-2.5 text-left"
                      >
                        <GiftVisual gift={g} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-sm font-extrabold text-ink">
                            {g.revealedContents || g.label || `Gift #${g.number}`}
                          </p>
                          {owner ? (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-ink/75">
                              <TeamAvatar team={owner} size="xs" />
                              <span>{owner.name}</span>
                            </p>
                          ) : null}
                        </div>
                        <span className="shrink-0 rounded-full border border-ink bg-emerald px-2.5 py-1 text-xs font-extrabold text-cream">
                          Swap
                        </span>
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onTap()
                    dispatch({ type: 'FORCE_UNWRAP_OWN' })
                  }}
                  className="mt-3 text-xs font-bold text-ink/60 underline"
                >
                  Open my own gift instead
                </button>
              </div>
            ) : null}
          </motion.div>
        </div>
      </div>
    </section>
  )
}
