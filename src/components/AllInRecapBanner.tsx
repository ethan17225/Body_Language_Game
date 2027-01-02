import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Skull, Sparkles, Trophy } from 'lucide-react'
import { settleBetPoints } from '../lib/allInBet.ts'
import type { TurnBetState } from '../types/bet.ts'

export function AllInRecapBanner({
  bet,
  rawPoints,
  bestStreak,
  reduced,
  onSettleFx,
}: {
  bet: TurnBetState
  rawPoints: number
  bestStreak: number
  reduced: boolean
  onSettleFx: (won: boolean) => void
}) {
  const { summary } = settleBetPoints(rawPoints, bet, bestStreak)
  const firedRef = useRef(false)
  const onSettleFxRef = useRef(onSettleFx)

  useEffect(() => {
    onSettleFxRef.current = onSettleFx
  }, [onSettleFx])

  useEffect(() => {
    if (!summary || !summary.accepted || firedRef.current) return
    firedRef.current = true
    onSettleFxRef.current(summary.won)
  }, [summary])

  if (!summary || !summary.accepted) return null

  const { won, target, kind, finalPoints, achievedValue } = summary
  const kindLabel = kind === 'points' ? 'pts' : 'streak'
  const signedRaw = rawPoints > 0 ? `+${rawPoints}` : String(rawPoints)
  const signedFinal = finalPoints > 0 ? `+${finalPoints}` : String(finalPoints)
  const neutralZero = rawPoints <= 0

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, scale: 0.94, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 22 }}
      className={`mb-6 overflow-hidden rounded-[22px] border-[3px] border-ink p-4 text-cream ${
        won
          ? 'bg-emerald shadow-[0_6px_0_var(--amber-shadow)]'
          : 'bg-foul shadow-[0_6px_0_var(--foul-shadow)]'
      }`}
      data-testid="allin-recap-banner"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-0.5 font-display text-xs font-extrabold tracking-wider uppercase ${
            won ? 'bg-amber text-ink' : 'bg-cream text-ink'
          }`}
        >
          {won ? (
            <>
              <Trophy aria-hidden size={14} strokeWidth={2.75} />
              All In Victory · ×2 Doubled!
              <Sparkles aria-hidden size={13} strokeWidth={2.75} />
            </>
          ) : (
            <>
              <Skull aria-hidden size={14} strokeWidth={2.75} />
              {neutralZero ? 'All In · No Points' : 'All In Busted · Halved ÷2'}
            </>
          )}
        </span>
        <span className="text-xs font-bold text-cream/90">
          {won
            ? `Hit ${achievedValue}/${target} ${kindLabel}`
            : `Needed ${target} ${kindLabel} · got ${achievedValue}`}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-ink/30 bg-ink/35 px-3 py-2.5 font-display font-extrabold tabular-nums">
        <span className="text-lg text-cream/85 sm:text-xl">{signedRaw} raw</span>
        <ArrowRight aria-hidden size={18} strokeWidth={3} className="text-amber" />
        <span
          className={`rounded-full border-2 border-ink px-2.5 py-0.5 text-sm ${
            won ? 'bg-amber text-ink' : 'bg-coral text-cream'
          }`}
        >
          {neutralZero ? '1×' : won ? '×2' : '÷2'}
        </span>
        <ArrowRight aria-hidden size={18} strokeWidth={3} className="text-amber" />
        <motion.span
          key={finalPoints}
          initial={reduced ? false : { scale: 1.22 }}
          animate={{ scale: 1 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 18 }}
          className="text-2xl text-amber sm:text-3xl"
        >
          {signedFinal} pts
        </motion.span>
      </div>
    </motion.div>
  )
}
