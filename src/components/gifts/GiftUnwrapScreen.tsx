import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Check, Gift, Sparkles, Trophy } from 'lucide-react'
import { getWrappedGifts } from '../../hooks/giftEngine.ts'
import { triggerConfettiBurst } from '../../lib/fxSignals.ts'
import type { GiftAction, GiftGameState } from '../../types/gifts.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { GiftVisual } from './GiftBoxArt.tsx'

export function GiftUnwrapScreen({
  state,
  muted,
  reduced,
  dispatch,
  onUnwrapSfx,
  onCorrectGuess,
  onWrongGuess,
  onTap,
  onToggleMuted,
}: {
  state: GiftGameState
  muted: boolean
  reduced: boolean
  dispatch: (action: GiftAction) => void
  onUnwrapSfx: () => void
  onCorrectGuess: () => void
  onWrongGuess: () => void
  onTap: () => void
  onToggleMuted: () => void
}) {
  const [selectedGuessId, setSelectedGuessId] = useState<string | null>(null)

  const ctx = state.unwrapContext
  const gift = state.pendingGiftId
    ? (state.gifts.find((g) => g.id === state.pendingGiftId) ?? null)
    : null
  const unwrapper = ctx
    ? (state.players.find((p) => p.id === ctx.unwrapperId) ?? null)
    : null
  const realGiver = gift?.giverId
    ? (state.players.find((p) => p.id === gift.giverId) ?? null)
    : null
  const guessOptions = useMemo(
    () => state.players.filter((p) => p.id !== ctx?.unwrapperId),
    [state.players, ctx?.unwrapperId],
  )
  const wrappedLeft = getWrappedGifts(state).length

  if (!ctx || !gift || !unwrapper) return null

  const handleTearOpen = () => {
    onUnwrapSfx()
    triggerConfettiBurst([unwrapper.color, '#F5BD4B', '#C93834', '#2A7A4B', '#F8F5EC'])
    dispatch({ type: 'UNWRAP_GIFT' })
  }

  const handleGuess = (id: string | null) => {
    if (id !== null && realGiver && id === realGiver.id) {
      onCorrectGuess()
      triggerConfettiBurst(['#F5BD4B', '#4EB374', '#F8F5EC'])
    } else if (id !== null) {
      onWrongGuess()
    } else {
      onTap()
    }
    setSelectedGuessId(null)
    dispatch({ type: 'SUBMIT_GIVER_GUESS', guessedGiverId: id })
  }

  const stolenBy = ctx.stolenByPlayerId
    ? (state.players.find((p) => p.id === ctx.stolenByPlayerId) ?? null)
    : null

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 25%, rgb(245 189 75 / 0.24) 0%, rgb(42 122 75 / 0.14) 44%, transparent 68%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-5 pt-safe pb-safe">
        <header className="flex shrink-0 items-center justify-between gap-2 pt-1">
          <div className="tactile-pill flex min-w-0 items-center gap-2 rounded-full border-2 border-ink bg-cream py-1 pr-3.5 pl-1.5 text-ink">
            <TeamAvatar team={unwrapper} size="sm" />
            <span className="truncate font-display text-sm font-extrabold">
              {unwrapper.name}&apos;s Gift
            </span>
          </div>
          <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
        </header>

        <div className="stage-scroll flex min-h-0 flex-1 flex-col justify-center overflow-y-auto py-4">
          {state.lastBanner ? (
            <div className="mb-3 rounded-2xl border-2 border-amber/70 bg-amber/15 px-3.5 py-2 text-center text-xs font-extrabold text-amber">
              {state.lastBanner}
            </div>
          ) : null}

          {ctx.step === 'ready' ? (
            <motion.div
              key="ready"
              initial={reduced ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-5 text-center"
            >
              {stolenBy ? (
                <p className="rounded-full border border-coral-light/60 bg-coral/25 px-3.5 py-1 text-xs font-bold text-cream">
                  {stolenBy.name} took your opened gift — now you get this mystery box!
                </p>
              ) : null}

              <div className={reduced ? '' : 'stage-float'}>
                <GiftVisual gift={gift} size="lg" />
              </div>

              <div>
                <h1 className="font-display text-3xl font-extrabold text-cream drop-shadow-[0_4px_0_var(--ink-shadow)]">
                  {gift.label || `Mystery Box #${gift.number}`}
                </h1>
                {gift.clue ? (
                  <p className="mt-1.5 text-base font-semibold text-amber italic">
                    &ldquo;{gift.clue}&rdquo;
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={handleTearOpen}
                className="tactile-btn inline-flex h-17 w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl border-[3px] border-ink bg-coral font-display text-2xl font-extrabold text-cream"
                style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
              >
                <Gift aria-hidden size={24} strokeWidth={2.75} />
                <span>Tear Open Gift!</span>
              </button>
            </motion.div>
          ) : null}

          {ctx.step === 'guess' ? (
            <motion.div
              key="guess"
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 rounded-[28px] border-[3px] border-ink bg-cream p-5 text-ink shadow-[0_8px_0_var(--ink-shadow)]"
            >
              <div className="text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-amber px-3 py-1 font-display text-xs font-extrabold text-ink uppercase">
                  <Sparkles size={13} strokeWidth={3} />
                  <span>Guess the Giver!</span>
                </span>
                <h1 className="mt-2 font-display text-2xl font-extrabold">
                  Who brought this gift?
                </h1>
                <p className="text-xs font-semibold text-ink/70">
                  Đoán xem ai là người tặng món quà này!
                </p>
              </div>

              <label className="block">
                <span className="text-xs font-bold tracking-wider text-ink/70 uppercase">
                  What&apos;s inside? (optional note for steals)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={gift.revealedContents}
                  onChange={(e) =>
                    dispatch({
                      type: 'SET_GIFT_CONTENTS',
                      giftId: gift.id,
                      contents: e.target.value,
                    })
                  }
                  placeholder="e.g. Scented candle, Lego set, coffee beans…"
                  className="mt-1 min-h-12 w-full rounded-2xl border-2 border-ink bg-cream-deck px-3.5 text-sm font-semibold text-ink placeholder:text-ink/45 outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                {guessOptions.map((player) => {
                  const selected = selectedGuessId === player.id
                  return (
                    <button
                      key={player.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        onTap()
                        setSelectedGuessId(player.id)
                      }}
                      className={`tactile-btn tactile-btn-sm flex min-h-13 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left ${
                        selected
                          ? 'border-ink bg-amber text-ink'
                          : 'border-ink/25 bg-cream-deck text-ink'
                      }`}
                    >
                      <TeamAvatar team={player} size="sm" />
                      <span className="truncate font-display text-sm font-extrabold">
                        {player.name}
                      </span>
                      {selected ? <Check size={16} strokeWidth={3.5} className="ml-auto shrink-0" /> : null}
                    </button>
                  )
                })}
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleGuess(null)}
                  className="tactile-btn tactile-btn-sm h-13 rounded-2xl border-2 border-ink/25 bg-cream font-display text-sm font-extrabold text-ink/80"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={!selectedGuessId}
                  onClick={() => handleGuess(selectedGuessId)}
                  className="tactile-btn col-span-2 inline-flex h-13 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-base font-extrabold text-cream"
                  style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                >
                  <span>Reveal Giver!</span>
                </button>
              </div>
            </motion.div>
          ) : null}

          {ctx.step === 'revealed' ? (
            <motion.div
              key="revealed"
              initial={reduced ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={
                reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24 }
              }
              className="space-y-4 rounded-[28px] border-[3px] border-ink bg-cream p-5 text-center text-ink shadow-[0_8px_0_var(--ink-shadow)]"
            >
              {!realGiver ? (
                <>
                  <span className="text-5xl" aria-hidden>
                    🎅
                  </span>
                  <h1 className="font-display text-3xl font-extrabold text-ink">
                    Santa Bonus Gift!
                  </h1>
                  <p className="text-sm font-semibold text-ink/75">
                    A surprise extra gift under the Nhà 33 tree!
                  </p>
                </>
              ) : (
                <>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3.5 py-1 font-display text-xs font-extrabold uppercase ${
                      gift.guessCorrect === true
                        ? 'bg-emerald text-cream'
                        : gift.guessCorrect === false
                          ? 'bg-coral text-cream'
                          : 'bg-amber text-ink'
                    }`}
                  >
                    {gift.guessCorrect === true
                      ? '🎯 Mind Reader! Correct!'
                      : gift.guessCorrect === false
                        ? '😄 Plot Twist!'
                        : '🎁 The Real Giver'}
                  </span>

                  {realGiver ? (
                    <div className="flex flex-col items-center gap-2 pt-1">
                      <TeamAvatar
                        team={realGiver}
                        size="lg"
                        className="shadow-[0_5px_0_var(--ink-shadow)]"
                      />
                      <h1 className="font-display text-3xl font-extrabold text-ink">
                        From {realGiver.name}!
                      </h1>
                    </div>
                  ) : null}
                </>
              )}

              <label className="block text-left">
                <span className="text-xs font-bold tracking-wider text-ink/70 uppercase">
                  What&apos;s inside? (saved for trades &amp; finale)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={gift.revealedContents}
                  onChange={(e) =>
                    dispatch({
                      type: 'SET_GIFT_CONTENTS',
                      giftId: gift.id,
                      contents: e.target.value,
                    })
                  }
                  placeholder="Type what you unwrapped…"
                  className="mt-1 min-h-12 w-full rounded-2xl border-2 border-ink bg-cream-deck px-3.5 text-sm font-semibold text-ink placeholder:text-ink/45 outline-none"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  onTap()
                  dispatch({ type: 'ADVANCE_TURN' })
                }}
                className="tactile-btn inline-flex h-15 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-xl font-extrabold text-cream"
                style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
              >
                {wrappedLeft === 0 ? (
                  <>
                    <Trophy aria-hidden size={22} strokeWidth={2.75} />
                    <span>See Finale &amp; Awards!</span>
                  </>
                ) : (
                  <>
                    <span>Next Turn</span>
                    <ArrowRight aria-hidden size={22} strokeWidth={2.75} />
                  </>
                )}
              </button>
            </motion.div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
