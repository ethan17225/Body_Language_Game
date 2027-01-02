import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { Crown, Flame, Shield, Skull, Target, TrendingUp, Zap } from 'lucide-react'
import type { AllInBetOffer, AllInGoalKind } from '../types/bet.ts'
import type { Team } from '../types/game.ts'
import { TeamAvatar } from './TeamAvatar.tsx'

const AMBIENT_EMBERS = [
  { left: '8%', bottom: '18%', size: 6, dur: '2.9s', delay: '0s', dx: '14px', rise: '-160px' },
  { left: '19%', bottom: '12%', size: 5, dur: '3.3s', delay: '0.6s', dx: '-10px', rise: '-190px' },
  { left: '32%', bottom: '8%', size: 4, dur: '2.6s', delay: '1.2s', dx: '12px', rise: '-140px' },
  { left: '52%', bottom: '14%', size: 5, dur: '3.1s', delay: '0.3s', dx: '-8px', rise: '-175px' },
  { left: '68%', bottom: '10%', size: 6, dur: '2.8s', delay: '1.5s', dx: '16px', rise: '-185px' },
  { left: '82%', bottom: '16%', size: 4, dur: '3.4s', delay: '0.9s', dx: '-14px', rise: '-155px' },
  { left: '91%', bottom: '22%', size: 5, dur: '2.7s', delay: '1.8s', dx: '-10px', rise: '-165px' },
  { left: '42%', bottom: '6%', size: 4, dur: '3.0s', delay: '2.1s', dx: '10px', rise: '-130px' },
] as const

export function AllInBetStage({
  team,
  offer,
  reduced,
  onTick,
  onRevealLock,
  onAccept,
  onDecline,
}: {
  team: Team
  offer: AllInBetOffer
  reduced: boolean
  onTick: () => void
  onRevealLock: () => void
  onAccept: () => void
  onDecline: () => void
}) {
  const offerKey = `${offer.kind}:${offer.target}`
  const [spin, setSpin] = useState<{ key: string; step: number; kind: AllInGoalKind; target: number }>({
    key: offerKey,
    step: reduced ? 6 : 0,
    kind: offer.kind,
    target: offer.target,
  })
  const onTickRef = useRef(onTick)
  const onRevealLockRef = useRef(onRevealLock)
  const lockedAudioRef = useRef<string | null>(null)

  useEffect(() => {
    onTickRef.current = onTick
    onRevealLockRef.current = onRevealLock
  }, [onRevealLock, onTick])

  useEffect(() => {
    if (reduced) {
      if (lockedAudioRef.current !== offerKey) {
        lockedAudioRef.current = offerKey
        onRevealLockRef.current()
      }
      return
    }

    lockedAudioRef.current = null
    const steps = 6
    let step = 0
    const interval = window.setInterval(() => {
      step += 1
      if (step >= steps) {
        window.clearInterval(interval)
        setSpin({ key: offerKey, step: steps, kind: offer.kind, target: offer.target })
        if (lockedAudioRef.current !== offerKey) {
          lockedAudioRef.current = offerKey
          onRevealLockRef.current()
        }
        return
      }
      const nextKind: AllInGoalKind = step % 2 === 0 ? 'points' : 'streak'
      const jitter = Math.max(
        2,
        offer.target + (((step * 3) % 5) - 2),
      )
      setSpin({
        key: offerKey,
        step,
        kind: nextKind,
        target: nextKind === 'streak' ? Math.max(2, Math.min(8, jitter)) : Math.max(3, jitter),
      })
      onTickRef.current()
    }, 85)

    return () => window.clearInterval(interval)
  }, [offer.kind, offer.target, offerKey, reduced])

  const locked = reduced || (spin.key === offerKey && spin.step >= 6)
  const displayKind: AllInGoalKind = locked ? offer.kind : spin.kind
  const displayTarget: number = locked ? offer.target : spin.target

  const GoalIcon = displayKind === 'points' ? Target : Flame
  const goalHeadline =
    displayKind === 'points' ? `SCORE ${displayTarget}+ PTS` : `HIT ${displayTarget}× STREAK`
  const goalHint =
    displayKind === 'points'
      ? 'Reach this score in your turn before the buzzer.'
      : 'Guess this many words in a row without passing.'

  const tensionTone =
    offer.deficit > 0
      ? 'border-amber/75 bg-coral/25 text-cream'
      : offer.isTiedForLead
        ? 'border-amber bg-amber/20 text-amber'
        : 'border-emerald-bright/65 bg-emerald/25 text-cream'

  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between gap-3 py-2">
      {!reduced ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {AMBIENT_EMBERS.map((ember, idx) => (
            <span
              key={idx}
              className="allin-float-ember"
              style={
                {
                  left: ember.left,
                  bottom: ember.bottom,
                  width: ember.size,
                  height: ember.size,
                  backgroundColor: idx % 3 === 0 ? '#C93834' : idx % 2 === 0 ? '#F5BD4B' : '#E2854E',
                  '--ember-dur': ember.dur,
                  '--ember-delay': ember.delay,
                  '--ember-dx': ember.dx,
                  '--ember-rise': ember.rise,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      <div className="relative z-10 flex w-full flex-1 flex-col items-center justify-center gap-3 text-center">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          className="flex flex-col items-center gap-2"
        >
          <span className="tactile-pill inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-amber px-3.5 py-1 font-display text-xs font-extrabold tracking-widest text-ink uppercase">
            <Zap aria-hidden size={14} strokeWidth={2.75} className="fill-ink text-ink" />
            Final Round · Last Chance
          </span>

          <div className="mt-1 flex items-center gap-2.5">
            <TeamAvatar team={team} size="md" className="shadow-[0_4px_0_var(--ink-shadow)]" />
            <div className="text-left">
              <p className="text-xs font-bold tracking-wider text-amber uppercase">
                Comeback Offer
              </p>
              <h1 className="font-display text-2xl leading-tight font-extrabold text-cream sm:text-3xl">
                {team.name}
              </h1>
            </div>
          </div>

          <p
            className={`inline-flex max-w-sm items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold sm:text-sm ${tensionTone}`}
          >
            {offer.deficit > 0 ? (
              <TrendingUp aria-hidden size={14} strokeWidth={2.75} className="shrink-0 text-amber" />
            ) : (
              <Crown aria-hidden size={14} strokeWidth={2.75} className="shrink-0 text-amber" />
            )}
            <span>{offer.reason}</span>
          </p>
        </motion.div>

        {/* Animated Fate Contract Card */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 24, delay: 0.05 }}
          className="relative w-full max-w-sm rounded-[28px] p-[3.5px] shadow-[0_8px_0_var(--crimson-shadow)] allin-rim-flow"
        >
          {locked && !reduced ? (
            <span
              aria-hidden="true"
              className="fire-shockwave-ring text-amber"
              style={{ borderRadius: '30px' }}
            />
          ) : null}

          <div className="overflow-hidden rounded-[24px] border-[2.5px] border-ink bg-cream text-ink">
            <div className="flex items-center justify-center gap-2 border-b-[2.5px] border-ink bg-coral px-4 py-2 text-cream">
              <Flame aria-hidden size={16} strokeWidth={2.75} className="fill-amber text-amber" />
              <span className="font-display text-sm font-extrabold tracking-[0.14em] uppercase">
                All In or Die
              </span>
              <Skull aria-hidden size={16} strokeWidth={2.5} className="text-cream" />
            </div>

            <div className="px-4 py-4">
              <p className="text-[11px] font-extrabold tracking-[0.16em] text-ink/55 uppercase">
                {locked ? 'Your Final-Round Goal' : 'Rolling Your Goal…'}
              </p>

              <motion.div
                key={locked ? 'locked' : `spin-${displayTarget}-${displayKind}`}
                initial={reduced ? false : locked ? { scale: 1.09, y: -2 } : { scale: 0.96, opacity: 0.7 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 20 }}
                className="mt-2 flex flex-col items-center gap-1"
              >
                <div className="flex items-center justify-center gap-2.5">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink ${
                      displayKind === 'points' ? 'bg-teal text-cream' : 'bg-amber text-ink'
                    }`}
                  >
                    <GoalIcon aria-hidden size={22} strokeWidth={2.75} />
                  </span>
                  <p className="font-display text-3xl leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums sm:text-4xl">
                    {goalHeadline}
                  </p>
                </div>
                <p className="mt-1 min-h-[2.2em] max-w-[28ch] text-xs font-semibold text-ink/70 sm:text-sm">
                  {locked ? goalHint : 'Locking dynamic target for your match…'}
                </p>
              </motion.div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-2xl border-2 border-ink bg-emerald px-3 py-2 text-cream shadow-[0_3px_0_var(--emerald-shadow)]">
                  <p className="text-[10px] font-extrabold tracking-widest text-cream/85 uppercase">
                    Reach Goal
                  </p>
                  <p className="mt-0.5 font-display text-2xl leading-none font-extrabold tabular-nums">
                    ×2 PTS
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-ink bg-foul px-3 py-2 text-cream shadow-[0_3px_0_var(--foul-shadow)]">
                  <p className="text-[10px] font-extrabold tracking-widest text-cream/85 uppercase">
                    Fall Short
                  </p>
                  <p className="mt-0.5 font-display text-2xl leading-none font-extrabold tabular-nums">
                    ÷2 PTS
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <footer className="relative z-10 flex w-full max-w-sm shrink-0 flex-col gap-2.5">
        <button
          type="button"
          onClick={onAccept}
          className="tactile-btn allin-shimmer allin-seal-pulse inline-flex min-h-15 w-full items-center justify-center gap-2.5 rounded-full border-[3px] border-amber bg-coral px-5 font-display text-xl font-extrabold tracking-wide text-cream uppercase sm:min-h-16 sm:text-2xl"
          style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
        >
          <Flame aria-hidden size={24} strokeWidth={2.75} className="fill-amber text-amber" />
          <span>All In or Die!</span>
        </button>

        <button
          type="button"
          onClick={onDecline}
          className="tactile-btn tactile-btn-sm inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-frost/40 bg-ink-surface/85 px-5 font-display text-base font-extrabold text-cream"
        >
          <Shield aria-hidden size={18} strokeWidth={2.5} className="text-frost" />
          <span>Play Safe (1× Points)</span>
        </button>
      </footer>
    </div>
  )
}
