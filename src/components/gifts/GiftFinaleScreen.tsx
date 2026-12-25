import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Flame, Home, RotateCcw, Shield, Shuffle, Sparkles, Trophy } from 'lucide-react'
import { computeGiftAwards } from '../../hooks/giftEngine.ts'
import { triggerConfettiBurst } from '../../lib/fxSignals.ts'
import type { GiftGameState } from '../../types/gifts.ts'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { GiftVisual } from './GiftBoxArt.tsx'

export function GiftFinaleScreen({
  state,
  reduced,
  onVictory,
  onPlayAgain,
  onBackToSetup,
}: {
  state: GiftGameState
  reduced: boolean
  onVictory: () => void
  onPlayAgain: () => void
  onBackToSetup: () => void
}) {
  const firedRef = useRef(false)
  useEffect(() => {
    if (firedRef.current) return
    firedRef.current = true
    onVictory()
    triggerConfettiBurst(['#F5BD4B', '#C93834', '#2A7A4B', '#59AEC2', '#F8F5EC'])
  }, [onVictory])

  const awards = useMemo(() => computeGiftAwards(state), [state])
  const openedGifts = useMemo(
    () => state.gifts.filter((g) => g.status === 'opened'),
    [state.gifts],
  )
  const playerById = useMemo(
    () => new Map(state.players.map((p) => [p.id, p])),
    [state.players],
  )

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 18%, rgb(245 189 75 / 0.28) 0%, rgb(42 122 75 / 0.14) 44%, transparent 70%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6">
          <div className="text-center">
            <span className="tactile-pill inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-amber px-4 py-1 font-display text-xs font-extrabold tracking-wider text-ink uppercase">
              <Trophy aria-hidden size={14} strokeWidth={2.75} />
              <span>Merry Christmas Nhà 33!</span>
            </span>
            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-[-0.04em] text-cream drop-shadow-[0_4px_0_var(--ink-shadow)]">
              Gift Tree Finale
            </h1>
            <p className="mt-1 text-sm font-semibold text-frost/85">
              {openedGifts.length} {openedGifts.length === 1 ? 'gift' : 'gifts'} unwrapped across{' '}
              {state.completedTurns.length}{' '}
              {state.completedTurns.length === 1 ? 'turn' : 'turns'}
            </p>
          </div>

          {/* Award Cards */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border-[2.5px] border-ink bg-cream p-3.5 text-center text-ink shadow-[0_5px_0_var(--ink-shadow)]">
              <Sparkles aria-hidden size={22} className="mx-auto text-teal" strokeWidth={2.75} />
              <p className="mt-1 text-[11px] font-extrabold tracking-wider text-ink/65 uppercase">
                Mind Reader MVP
              </p>
              <p className="mt-1 font-display text-lg leading-tight font-extrabold">
                {awards.mindReaders.length > 0
                  ? awards.mindReaders.map((p) => p.name).join(' & ')
                  : 'All Mystery!'}
              </p>
              {awards.mindReaders.length > 0 ? (
                <p className="mt-0.5 text-xs font-bold text-emerald">
                  {awards.mindReaders[0]!.correctGuesses} right
                </p>
              ) : null}
            </div>

            <div className="rounded-2xl border-[2.5px] border-ink bg-cream p-3.5 text-center text-ink shadow-[0_5px_0_var(--ink-shadow)]">
              <Flame aria-hidden size={22} className="mx-auto text-coral" strokeWidth={2.75} />
              <p className="mt-1 text-[11px] font-extrabold tracking-wider text-ink/65 uppercase">
                Dare Champion
              </p>
              <p className="mt-1 font-display text-lg leading-tight font-extrabold">
                {awards.dareChampions.length > 0
                  ? awards.dareChampions.map((p) => p.name).join(' & ')
                  : 'All Chill'}
              </p>
              {awards.dareChampions.length > 0 ? (
                <p className="mt-0.5 text-xs font-bold text-coral">
                  {awards.dareChampions[0]!.daresCompleted} completed
                </p>
              ) : null}
            </div>

            <div className="rounded-2xl border-[2.5px] border-ink bg-cream p-3.5 text-center text-ink shadow-[0_5px_0_var(--ink-shadow)]">
              <Shuffle aria-hidden size={22} className="mx-auto text-terracotta" strokeWidth={2.75} />
              <p className="mt-1 text-[11px] font-extrabold tracking-wider text-ink/65 uppercase">
                Most-Traded Gift
              </p>
              <p className="mt-1 font-display text-lg leading-tight font-extrabold">
                {awards.mostTradedGift
                  ? awards.mostTradedGift.revealedContents ||
                    awards.mostTradedGift.label ||
                    `Gift #${awards.mostTradedGift.number}`
                  : 'Zero Steals'}
              </p>
              {awards.mostTradedGift ? (
                <p className="mt-0.5 text-xs font-bold text-terracotta">
                  {awards.mostTradedGift.swapCount} swaps
                </p>
              ) : null}
            </div>
          </div>

          {/* Gift Exchange Map */}
          <h2 className="mt-7 font-display text-2xl font-extrabold">Gift Exchange Map</h2>
          <ul className="mt-3 space-y-2.5">
            {state.gifts.map((gift, idx) => {
              const giver = gift.giverId ? (playerById.get(gift.giverId) ?? null) : null
              const owner = gift.ownerId ? (playerById.get(gift.ownerId) ?? null) : null
              return (
                <motion.li
                  key={gift.id}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced ? { duration: 0 } : { delay: Math.min(idx, 8) * 0.04, duration: 0.2 }
                  }
                  className="flex items-center gap-3 rounded-2xl border-2 border-frost/25 bg-ink-surface/85 p-3 shadow-[0_4px_0_var(--ink-shadow)]"
                >
                  <GiftVisual gift={gift} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-extrabold text-cream">
                      {gift.revealedContents || gift.label || `Gift #${gift.number}`}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-frost/90">
                      <span className="inline-flex items-center gap-1">
                        {giver ? (
                          <>
                            <TeamAvatar team={giver} size="xs" />
                            <span>{giver.name}</span>
                          </>
                        ) : (
                          <span>🎅 Santa</span>
                        )}
                      </span>
                      <ArrowRight aria-hidden size={12} className="text-amber" />
                      <span className="inline-flex items-center gap-1">
                        {owner ? (
                          <>
                            <TeamAvatar team={owner} size="xs" />
                            <span className="text-amber">{owner.name}</span>
                          </>
                        ) : (
                          <span className="text-frost/60">Unopened</span>
                        )}
                      </span>
                    </div>
                  </div>
                  {gift.shielded ? (
                    <span
                      aria-label="Shielded"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-teal-bright/60 bg-teal/35 text-cream"
                    >
                      <Shield size={13} strokeWidth={2.75} />
                    </span>
                  ) : null}
                </motion.li>
              )
            })}
          </ul>
        </div>

        {/* Actions */}
        <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-frost/20 bg-ink/95 px-5 pt-3 pb-safe backdrop-blur-sm">
          <button
            type="button"
            onClick={onPlayAgain}
            className="tactile-btn inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-amber font-display text-lg font-extrabold text-ink"
            style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
          >
            <RotateCcw aria-hidden size={20} strokeWidth={2.75} />
            <span>New Exchange</span>
          </button>
          <button
            type="button"
            onClick={onBackToSetup}
            className="tactile-btn inline-flex h-14 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-cream font-display text-lg font-extrabold text-ink"
          >
            <Home aria-hidden size={20} strokeWidth={2.75} />
            <span>Setup</span>
          </button>
        </footer>
      </div>
    </section>
  )
}
