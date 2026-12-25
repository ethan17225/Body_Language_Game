import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronUp, Shield, X } from 'lucide-react'
import {
  getOpenedGifts,
  getWrappedGifts,
  isOwnGiftTapBlocked,
} from '../../hooks/giftEngine.ts'
import type { GiftGameState } from '../../types/gifts.ts'
import { SoundToggle } from '../SoundToggle.tsx'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { GiftVisual } from './GiftBoxArt.tsx'

function StylizedPineTree({ reduced }: { reduced: boolean }) {
  return (
    <div className="relative mx-auto flex w-full max-w-[260px] justify-center select-none">
      <svg viewBox="0 0 260 150" className="w-full" aria-hidden="true">
        {/* Glow behind star */}
        <circle cx="130" cy="22" r="22" fill="#F5BD4B" fillOpacity="0.22" />
        {/* Trunk */}
        <rect
          x="114"
          y="124"
          width="32"
          height="22"
          rx="5"
          fill="#6E3014"
          stroke="#0A1620"
          strokeWidth="3.5"
        />
        {/* Bottom tier */}
        <path
          d="M130 58 L228 128 L32 128 Z"
          fill="#1F633B"
          stroke="#0A1620"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {/* Mid tier */}
        <path
          d="M130 38 L202 96 L58 96 Z"
          fill="#2A7A4B"
          stroke="#0A1620"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {/* Top tier */}
        <path
          d="M130 22 L176 66 L84 66 Z"
          fill="#37935B"
          stroke="#0A1620"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {/* Snow garland trim */}
        <path
          d="M96 64 Q130 74 164 64"
          fill="none"
          stroke="#F8F5EC"
          strokeWidth="4"
          strokeLinecap="round"
          strokeOpacity="0.82"
        />
        <path
          d="M72 95 Q130 109 188 95"
          fill="none"
          stroke="#F8F5EC"
          strokeWidth="4"
          strokeLinecap="round"
          strokeOpacity="0.82"
        />
        {/* Glowing lights */}
        {[
          { cx: 112, cy: 52, c: '#F5BD4B', delay: '0s' },
          { cx: 148, cy: 54, c: '#F47670', delay: '0.4s' },
          { cx: 92, cy: 86, c: '#59AEC2', delay: '0.8s' },
          { cx: 130, cy: 84, c: '#F5BD4B', delay: '0.2s' },
          { cx: 168, cy: 88, c: '#F47670', delay: '0.6s' },
          { cx: 68, cy: 118, c: '#F5BD4B', delay: '1.0s' },
          { cx: 108, cy: 116, c: '#F47670', delay: '0.3s' },
          { cx: 152, cy: 118, c: '#59AEC2', delay: '0.7s' },
          { cx: 192, cy: 116, c: '#F5BD4B', delay: '0.5s' },
        ].map((orn, idx) => (
          <circle
            key={idx}
            cx={orn.cx}
            cy={orn.cy}
            r="5.5"
            fill={orn.c}
            stroke="#0A1620"
            strokeWidth="2"
            className={reduced ? '' : 'live-dot-pulse'}
            style={reduced ? undefined : { animationDelay: orn.delay }}
          />
        ))}
        {/* Star topper */}
        <path
          d="M130 4 L134.8 14.5 L146 15.8 L137.8 23.4 L140 34.5 L130 28.8 L120 34.5 L122.2 23.4 L114 15.8 L125.2 14.5 Z"
          fill="#F5BD4B"
          stroke="#142938"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

export function GiftTreeScreen({
  state,
  muted,
  reduced,
  onTapGift,
  onBlockedOwnGift,
  onEndEarly,
  onToggleMuted,
}: {
  state: GiftGameState
  muted: boolean
  reduced: boolean
  onTapGift: (giftId: string) => void
  onBlockedOwnGift: () => void
  onEndEarly: () => void
  onToggleMuted: () => void
}) {
  const [shakingGiftId, setShakingGiftId] = useState<string | null>(null)
  const [ownToast, setOwnToast] = useState<string | null>(null)
  const [showOpened, setShowOpened] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const activePlayer = state.activePlayerId
    ? (state.players.find((p) => p.id === state.activePlayerId) ?? null)
    : null
  const wrapped = useMemo(() => getWrappedGifts(state), [state])
  const opened = useMemo(() => getOpenedGifts(state), [state])

  const handleGiftPress = (giftId: string) => {
    if (isOwnGiftTapBlocked(state, giftId)) {
      onBlockedOwnGift()
      setShakingGiftId(giftId)
      setOwnToast('Santa says pick a different box! 🎅')
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        setShakingGiftId(null)
        setOwnToast(null)
        timerRef.current = null
      }, 2200)
      return
    }
    onTapGift(giftId)
  }

  return (
    <section
      className="stage-grid flex h-full flex-col text-cream"
      style={{
        backgroundImage: `
          radial-gradient(ellipse at 50% 0%, rgb(42 122 75 / 0.34) 0%, rgb(245 189 75 / 0.1) 42%, transparent 66%),
          radial-gradient(rgb(194 215 222 / 0.075) 1.25px, transparent 1.25px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        {/* Sticky Top Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 px-5 pt-safe pb-2">
          <button
            type="button"
            aria-label="End gift draw"
            onClick={onEndEarly}
            className="tactile-btn tactile-btn-sm inline-flex h-11 items-center gap-1.5 rounded-xl border-2 border-frost/30 bg-ink-surface/85 px-3 text-xs font-extrabold text-cream"
          >
            <X aria-hidden size={15} strokeWidth={2.75} />
            <span>End</span>
          </button>

          {activePlayer ? (
            <div className="tactile-pill flex min-w-0 items-center gap-2 rounded-full border-2 border-ink bg-cream py-1 pr-3.5 pl-1.5 text-ink">
              <TeamAvatar team={activePlayer} size="sm" />
              <span className="truncate font-display text-sm font-extrabold sm:text-base">
                {activePlayer.name}&apos;s Pick
              </span>
            </div>
          ) : null}

          <SoundToggle muted={muted} tone="cream" onToggle={onToggleMuted} />
        </header>

        {/* Scrollable Tree & Gifts */}
        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-safe">
          <StylizedPineTree reduced={reduced} />

          <div className="mt-1 text-center">
            <h1 className="font-display text-2xl font-extrabold text-cream drop-shadow-[0_3px_0_var(--ink-shadow)] sm:text-3xl">
              Tap a wrapped gift!
            </h1>
            <p className="mt-0.5 text-xs font-semibold text-frost/80">
              {wrapped.length} {wrapped.length === 1 ? 'box' : 'boxes'} waiting under the tree
            </p>
          </div>

          <AnimatePresence>
            {ownToast ? (
              <motion.div
                role="alert"
                initial={reduced ? false : { opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-3 rounded-2xl border-2 border-coral-light bg-coral/90 px-4 py-2.5 text-center font-display text-sm font-extrabold text-cream shadow-[0_4px_0_var(--crimson-shadow)]"
              >
                {ownToast}
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Wrapped Gift Grid */}
          <div className="mt-4 grid grid-cols-2 gap-3 pb-4">
            {wrapped.map((gift, idx) => {
              const isShaking = shakingGiftId === gift.id
              return (
                <motion.button
                  key={gift.id}
                  type="button"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { delay: Math.min(idx, 6) * 0.04, duration: 0.22 }
                  }
                  onClick={() => handleGiftPress(gift.id)}
                  className={`tactile-btn card-hover-lift flex flex-col overflow-hidden rounded-[24px] border-[2.5px] border-ink bg-cream p-2.5 text-left text-ink ${
                    isShaking ? 'stage-shake ring-4 ring-coral-light' : ''
                  }`}
                >
                  <GiftVisual gift={gift} size="md" showShield={false} />
                  <div className="mt-2 min-w-0 px-0.5">
                    {gift.label ? (
                      <p className="truncate font-display text-sm leading-tight font-extrabold text-ink">
                        {gift.label}
                      </p>
                    ) : (
                      <p className="font-display text-sm leading-tight font-extrabold text-ink">
                        Mystery Box #{gift.number}
                      </p>
                    )}
                    {gift.clue ? (
                      <p className="mt-0.5 line-clamp-2 text-xs font-medium text-ink/70 italic">
                        &ldquo;{gift.clue}&rdquo;
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs font-medium text-ink/50">No clue — pure luck!</p>
                    )}
                  </div>
                </motion.button>
              )
            })}
          </div>

          {/* Expandable Opened Gifts Tray */}
          {opened.length > 0 ? (
            <div className="mt-2 mb-4 rounded-2xl border-2 border-frost/25 bg-ink-surface/80 p-3">
              <button
                type="button"
                aria-expanded={showOpened}
                onClick={() => setShowOpened((prev) => !prev)}
                className="flex min-h-10 w-full items-center justify-between gap-2 font-display text-base font-extrabold text-cream"
              >
                <span>Already opened ({opened.length})</span>
                {showOpened ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
              <AnimatePresence initial={false}>
                {showOpened ? (
                  <motion.ul
                    initial={reduced ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={reduced ? undefined : { opacity: 0, height: 0 }}
                    className="mt-2.5 space-y-2 overflow-hidden border-t border-frost/15 pt-2.5"
                  >
                    {opened.map((gift) => {
                      const owner = gift.ownerId
                        ? (state.players.find((p) => p.id === gift.ownerId) ?? null)
                        : null
                      return (
                        <li
                          key={gift.id}
                          className="flex items-center gap-2.5 rounded-xl bg-ink/55 p-2"
                        >
                          <GiftVisual gift={gift} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-sm font-extrabold text-cream">
                              {gift.revealedContents || gift.label || `Gift #${gift.number}`}
                            </p>
                            {owner ? (
                              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-frost/85">
                                <TeamAvatar team={owner} size="xs" />
                                <span>{owner.name}</span>
                              </p>
                            ) : null}
                          </div>
                          {gift.shielded ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-bright/60 bg-teal/30 px-2 py-0.5 text-[11px] font-extrabold text-cream">
                              <Shield size={11} strokeWidth={3} />
                              <span>Locked</span>
                            </span>
                          ) : null}
                        </li>
                      )
                    })}
                  </motion.ul>
                ) : null}
              </AnimatePresence>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
