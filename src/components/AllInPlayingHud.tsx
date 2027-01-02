import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { Check, Flame, Sparkles, Target } from 'lucide-react'
import { evaluateBetGoal } from '../lib/allInBet.ts'
import type { AllInBetOffer } from '../types/bet.ts'

export function AllInPlayingHud({
  offer,
  rawPoints,
  bestStreak,
  reduced,
  onGoalReached,
}: {
  offer: AllInBetOffer
  rawPoints: number
  bestStreak: number
  reduced: boolean
  onGoalReached: () => void
}) {
  const { achieved, achievedValue } = evaluateBetGoal(offer, rawPoints, bestStreak)
  const prevAchievedRef = useRef(achieved)
  const onGoalReachedRef = useRef(onGoalReached)

  useEffect(() => {
    onGoalReachedRef.current = onGoalReached
  }, [onGoalReached])

  useEffect(() => {
    if (achieved && !prevAchievedRef.current) {
      onGoalReachedRef.current()
    }
    prevAchievedRef.current = achieved
  }, [achieved])

  const ratio = Math.max(0, Math.min(1, achievedValue / Math.max(1, offer.target)))
  const GoalIcon = offer.kind === 'points' ? Target : Flame
  const kindLabel = offer.kind === 'points' ? 'pts' : 'streak'

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
      className={`mt-2 overflow-hidden rounded-2xl border-2 px-3 py-1.5 shadow-[0_3px_0_var(--ink-shadow)] transition-colors duration-200 ${
        achieved
          ? 'border-amber bg-emerald text-cream'
          : 'border-amber/80 bg-ink-surface/90 text-cream'
      }`}
      data-testid="allin-playing-hud"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold tracking-wide uppercase">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {achieved ? (
            <Sparkles aria-hidden size={14} strokeWidth={2.75} className="shrink-0 text-amber" />
          ) : (
            <GoalIcon aria-hidden size={14} strokeWidth={2.75} className="shrink-0 text-amber" />
          )}
          <span className="truncate">
            {achieved
              ? 'All In Hit! ×2 Locked In!'
              : `All In · ${achievedValue}/${offer.target} ${kindLabel}`}
          </span>
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-display text-[11px] font-extrabold ${
            achieved
              ? 'border-ink bg-amber text-ink'
              : 'border-cream/25 bg-ink/60 text-amber'
          }`}
        >
          {achieved ? <Check aria-hidden size={12} strokeWidth={3.5} /> : null}
          {achieved ? '×2' : '×2 / ÷2'}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/60">
        <div
          className="h-full w-full origin-left rounded-full"
          style={{
            transform: `scaleX(${ratio})`,
            backgroundColor: achieved ? '#F5BD4B' : '#E2854E',
            transition: reduced ? 'none' : 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1), background-color 200ms ease',
          }}
        />
      </div>
    </motion.div>
  )
}
