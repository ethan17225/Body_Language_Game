import { motion } from 'motion/react'
import { Gift, Sparkles, Trophy } from 'lucide-react'
import { getWrappedGifts } from '../../hooks/giftEngine.ts'
import type { GiftGameState } from '../../types/gifts.ts'

export function GiftBonusPromptScreen({
  state,
  reduced,
  onBonusRound,
  onFinish,
}: {
  state: GiftGameState
  reduced: boolean
  onBonusRound: () => void
  onFinish: () => void
}) {
  const left = getWrappedGifts(state).length

  return (
    <section
      className="stage-grid flex h-full flex-col items-center justify-center px-5 pt-safe pb-safe text-center text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 35%, rgb(245 189 75 / 0.25) 0%, transparent 62%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24 }}
        className="w-full max-w-md rounded-[30px] border-[3px] border-ink bg-cream p-6 text-ink shadow-[0_10px_0_var(--ink-shadow)]"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-amber px-3.5 py-1 font-display text-xs font-extrabold text-ink uppercase">
          <Sparkles aria-hidden size={14} strokeWidth={2.75} />
          <span>Everyone Got a Gift!</span>
        </span>
        <span aria-hidden className="mt-4 block text-6xl">
          🎁
        </span>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-ink">
          {left} Bonus {left === 1 ? 'Gift' : 'Gifts'} Left!
        </h1>
        <p className="mt-2 text-sm font-semibold text-ink/75">
          Every friend has opened {state.roundNumber}{' '}
          {state.roundNumber === 1 ? 'gift' : 'gifts'}. Want everyone to re-enter the wheel for the
          extra boxes under the tree?
        </p>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={onBonusRound}
            className="tactile-btn inline-flex h-15 w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-xl font-extrabold text-cream"
            style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
          >
            <Gift aria-hidden size={22} strokeWidth={2.75} />
            <span>Start Bonus Round!</span>
          </button>
          <button
            type="button"
            onClick={onFinish}
            className="tactile-btn tactile-btn-sm inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-amber font-display text-base font-extrabold text-ink"
            style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
          >
            <Trophy aria-hidden size={19} strokeWidth={2.75} />
            <span>Finish &amp; Show Awards</span>
          </button>
        </div>
      </motion.div>
    </section>
  )
}
