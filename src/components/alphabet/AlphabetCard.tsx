import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { animate, motion, useIsPresent, useMotionValue, useTransform } from 'motion/react'
import { Ban, Check, SkipForward } from 'lucide-react'
import { chooseSwipe } from '../../hooks/gameEngine.ts'
import { getFireStreakSpec } from '../../lib/fireStreakConfig.ts'
import type { AlphabetTurnSlot } from '../../types/alphabet.ts'
import type { Difficulty, Outcome } from '../../types/game.ts'
import { CardFireEmbers, FireStreakBadge } from '../FireStreakBadge.tsx'

export type AlphabetCardHandle = {
  fling: (outcome: Outcome) => void
}

type Ghost = {
  slot: AlphabetTurnSlot
  outcome: Outcome
  fromX: number
  velocity: number
}

const DIFFICULTY_STYLES: Record<Difficulty, { bg: string; fg: string; label: string }> = {
  easy: { bg: '#DCEFE3', fg: '#1B5634', label: 'EASY' },
  medium: { bg: '#FBF0D4', fg: '#854D0E', label: 'MED' },
  hard: { bg: '#FADBD9', fg: '#8F1D24', label: 'HARD' },
}

export function AlphabetCard({
  ref,
  slot,
  streak,
  teamColor,
  reduced,
  onResolve,
  onLockedChange,
}: {
  ref?: Ref<AlphabetCardHandle>
  slot: AlphabetTurnSlot | undefined
  streak: number
  teamColor: string
  reduced: boolean
  onResolve: (outcome: Outcome) => void
  onLockedChange: (locked: boolean) => void
}) {
  const dragX = useMotionValue(0)
  const rotate = useTransform(dragX, (value) => value / 16)
  const gotOpacity = useTransform(dragX, [24, 120], [0, 1])
  const passOpacity = useTransform(dragX, [-24, -120], [0, 1])
  const gotScale = useTransform(dragX, [24, 120], [0.88, 1.06])
  const passScale = useTransform(dragX, [-24, -120], [0.88, 1.06])
  const fireSpec = getFireStreakSpec(streak)
  const cardBorderTint = useTransform(
    dragX,
    [-110, -28, 0, 28, 110],
    ['#F5BD4B', '#142938', fireSpec.tier >= 2 ? fireSpec.palette.border : '#142938', '#142938', '#2A7A4B'],
  )
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const [locked, setLocked] = useState(false)
  const lockedRef = useRef(false)
  const startedAt = useRef(0)
  const unlockTimer = useRef<number | null>(null)
  const snap = useRef<{ stop: () => void } | null>(null)
  const isPresent = useIsPresent()
  const isPresentRef = useRef(isPresent)
  const mounted = useRef(true)

  useEffect(() => {
    isPresentRef.current = isPresent
  }, [isPresent])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (unlockTimer.current !== null) window.clearTimeout(unlockTimer.current)
    }
  }, [])

  function releaseLock() {
    const wait = Math.max(0, 180 - (performance.now() - startedAt.current))
    if (unlockTimer.current !== null) window.clearTimeout(unlockTimer.current)
    unlockTimer.current = window.setTimeout(() => {
      if (!mounted.current || !isPresentRef.current) return
      lockedRef.current = false
      setLocked(false)
      onLockedChange(false)
    }, wait)
  }

  function commit(outcome: Outcome, velocity: number, fromX: number) {
    if (lockedRef.current || !slot || !isPresentRef.current) return
    lockedRef.current = true
    setLocked(true)
    onLockedChange(true)
    startedAt.current = performance.now()
    snap.current?.stop()
    dragX.set(0)
    if (reduced) {
      onResolve(outcome)
      releaseLock()
      return
    }
    setGhost({ slot, outcome, fromX, velocity })
    onResolve(outcome)
  }

  useImperativeHandle(ref, () => ({
    fling(outcome: Outcome) {
      const velocity = outcome === 'got-it' ? 1600 : outcome === 'passed' ? -1600 : 0
      commit(outcome, velocity, dragX.get())
    },
  }))

  if (!slot) {
    return (
      <div className="grid h-full place-items-center rounded-[1.6rem] border-[3px] border-cream/30 bg-cream/5 px-6 text-center text-cream/80">
        Ladder cleared — hold for the recap.
      </div>
    )
  }

  const activeShadow = fireSpec.active
    ? `0 10px 0 ${fireSpec.palette.shadow}, 0 0 ${fireSpec.glowPx}px ${fireSpec.palette.glow}, 0 0 ${Math.round(fireSpec.glowPx * 1.65)}px ${fireSpec.palette.glowOuter}`
    : '8px 10px 0 #0A1620'

  return (
    <div className="relative h-full overflow-visible" style={{ perspective: 900 }}>
      {/* Two fanned peeking deck cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 bottom-5 rounded-[1.6rem] border-[3px] border-ink bg-cream-deck/80 shadow-[0_6px_0_var(--ink-shadow)]"
        style={{ transform: 'translate3d(-7px, 16px, 0) rotate(-2.4deg) scale(0.93)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 bottom-5 rounded-[1.6rem] border-[3px] border-ink bg-cream-deck shadow-[0_5px_0_var(--ink-shadow)]"
        style={{ transform: 'translate3d(7px, 9px, 0) rotate(1.8deg) scale(0.96)' }}
      />

      {/* Non-clipping frame for FireStreakBadge & rising ember sparks */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 z-30 overflow-visible">
        <FireStreakBadge streak={streak} reduced={reduced} />
        <CardFireEmbers streak={streak} reduced={reduced} />
      </div>

      <motion.div
        key={slot.word.id}
        className="absolute inset-x-0 top-0 bottom-5 z-10 touch-none"
        style={{ x: dragX, rotate }}
        drag="x"
        dragListener={!locked && isPresent}
        dragMomentum={false}
        dragElastic={0}
        initial={reduced ? false : { rotateY: -68, opacity: 0, scale: 0.94 }}
        animate={{ rotateY: 0, opacity: 1, scale: 1 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 27 }}
        onDragStart={() => snap.current?.stop()}
        onDragEnd={(_, info) => {
          if (lockedRef.current) return
          const choice = chooseSwipe(info.offset.x, info.velocity.x)
          if (!choice) {
            snap.current = animate(dragX, 0, {
              type: 'spring',
              stiffness: 380,
              damping: 26,
              velocity: info.velocity.x,
            })
            return
          }
          commit(choice, info.velocity.x, dragX.get())
        }}
      >
        <CardShell
          dynamicBorderColor={cardBorderTint}
          boxShadow={activeShadow}
          rimBackground={fireSpec.active ? fireSpec.palette.rimGradient : teamColor}
          rimAnimated={fireSpec.tier >= 3 && !reduced}
        >
          <CardTopMeta letter={slot.letter} difficulty={slot.word.difficulty} />
          <WordBody word={slot.word.word} vi={slot.word.vi} category={slot.word.category} live />
          <Stamp
            label="GOT IT!"
            tone="got"
            icon={<Check aria-hidden size={22} strokeWidth={3.5} />}
            style={{ opacity: gotOpacity, scale: gotScale }}
            className="left-4 -rotate-10"
          />
          <Stamp
            label="PASS"
            tone="pass"
            icon={<SkipForward aria-hidden size={20} strokeWidth={3} />}
            style={{ opacity: passOpacity, scale: passScale }}
            className="right-4 rotate-10"
          />
        </CardShell>
      </motion.div>

      {ghost ? (
        <FlyingCard
          ghost={ghost}
          onDone={() => {
            if (!mounted.current) return
            setGhost(null)
            releaseLock()
          }}
        />
      ) : null}
    </div>
  )
}

function FlyingCard({ ghost, onDone }: { ghost: Ghost; onDone: () => void }) {
  const x = useMotionValue(ghost.fromX)
  const y = useMotionValue(0)
  const rotate = useTransform(x, (value) => value / 14)
  const opacity = useMotionValue(1)
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    const targetX = ghost.outcome === 'got-it' ? 680 : ghost.outcome === 'passed' ? -680 : 0
    const targetY = ghost.outcome === 'foul' ? 540 : -28
    const tween = { duration: 0.22, ease: [0.32, 0, 0.67, 0] as const }
    const xAnim = animate(x, targetX, tween)
    const yAnim = animate(y, targetY, tween)
    const fadeAnim = animate(opacity, 0.15, { duration: 0.22, ease: 'easeOut' })
    let stopped = false
    void Promise.all([xAnim, yAnim, fadeAnim]).then(() => {
      if (!stopped) onDoneRef.current()
    })
    return () => {
      stopped = true
      xAnim.stop()
      yAnim.stop()
      fadeAnim.stop()
    }
  }, [ghost, opacity, x, y])

  const stamp =
    ghost.outcome === 'got-it' ? 'GOT IT!' : ghost.outcome === 'passed' ? 'PASS' : 'FOUL'
  const tone = ghost.outcome === 'got-it' ? 'got' : ghost.outcome === 'passed' ? 'pass' : 'foul'
  const icon =
    ghost.outcome === 'got-it' ? (
      <Check aria-hidden size={22} strokeWidth={3.5} />
    ) : ghost.outcome === 'passed' ? (
      <SkipForward aria-hidden size={20} strokeWidth={3} />
    ) : (
      <Ban aria-hidden size={20} strokeWidth={3} />
    )

  return (
    <motion.div
      className="pointer-events-none absolute inset-x-0 top-0 bottom-5 z-20"
      style={{ x, y, rotate, opacity }}
    >
      <CardShell
        rimBackground={
          tone === 'got' ? '#2A7A4B' : tone === 'pass' ? '#F5BD4B' : '#941E2A'
        }
        boxShadow={
          tone === 'got'
            ? '0 10px 0 #134227'
            : tone === 'pass'
              ? '0 10px 0 #8F560E'
              : '0 10px 0 #4B0B13'
        }
      >
        <CardTopMeta letter={ghost.slot.letter} difficulty={ghost.slot.word.difficulty} />
        <WordBody word={ghost.slot.word.word} vi={ghost.slot.word.vi} category={ghost.slot.word.category} />
        <Stamp label={stamp} tone={tone} icon={icon} className="left-1/2 -translate-x-1/2 -rotate-6" />
      </CardShell>
    </motion.div>
  )
}

function CardTopMeta({ letter, difficulty }: { letter: string; difficulty: Difficulty }) {
  const diff = DIFFICULTY_STYLES[difficulty]
  return (
    <div className="pointer-events-none absolute inset-x-4 top-5 flex items-start justify-between gap-2">
      <span className="grid h-12 w-12 place-items-center rounded-2xl border-[3px] border-ink bg-amber font-display text-2xl font-extrabold text-ink shadow-[0_3px_0_var(--ink-shadow)] sm:h-14 sm:w-14 sm:text-3xl">
        {letter}
      </span>
      <span
        className="shrink-0 rounded-full border-2 border-ink px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider uppercase"
        style={{ backgroundColor: diff.bg, color: diff.fg }}
      >
        {diff.label}
      </span>
    </div>
  )
}

function WordBody({
  word,
  vi,
  category,
  live = false,
}: {
  word: string
  vi: string
  category: string
  live?: boolean
}) {
  const wordSizeClass =
    word.length >= 13
      ? 'text-[clamp(2rem,8.4vw,3.3rem)] leading-[1.05]'
      : 'text-[clamp(2.3rem,9.8vw,3.9rem)] leading-[1.02]'
  const viSizeClass = vi.length >= 22 ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'

  return (
    <div aria-live={live ? 'polite' : undefined} className="px-5 pt-10 text-center">
      <p className={`font-display font-extrabold tracking-[-0.04em] break-words ${wordSizeClass}`}>
        {word}
      </p>
      <p lang="vi" className={`mt-2.5 font-semibold text-ink/70 text-balance ${viSizeClass}`}>
        {vi}
      </p>
      <p className="mt-3 inline-block rounded-full border border-ink/15 bg-ink/6 px-3 py-0.5 text-xs font-extrabold tracking-wider text-ink/60 uppercase">
        {category}
      </p>
    </div>
  )
}

function CardShell({
  children,
  dynamicBorderColor,
  boxShadow,
  rimBackground,
  rimAnimated = false,
}: {
  children?: ReactNode
  dynamicBorderColor?: ReturnType<typeof useTransform<number, string>>
  boxShadow: string
  rimBackground: string
  rimAnimated?: boolean
}) {
  return (
    <motion.div
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[1.6rem] border-[3px] bg-cream text-ink"
      style={{
        borderColor: dynamicBorderColor ?? '#142938',
        boxShadow,
      }}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 ${rimAnimated ? 'fire-rim-animated h-3' : 'h-2.5'}`}
        style={{ background: rimBackground }}
      />
      {children}
    </motion.div>
  )
}

function Stamp({
  label,
  tone,
  icon,
  className,
  style,
}: {
  label: string
  tone: 'got' | 'pass' | 'foul'
  icon: ReactNode
  className?: string
  style?: {
    opacity?: ReturnType<typeof useTransform<number, number>>
    scale?: ReturnType<typeof useTransform<number, number>>
  }
}) {
  const toneClass =
    tone === 'got'
      ? 'bg-emerald text-cream shadow-[0_4px_0_var(--emerald-shadow)]'
      : tone === 'pass'
        ? 'bg-amber text-ink shadow-[0_4px_0_var(--amber-shadow)]'
        : 'bg-foul text-cream shadow-[0_4px_0_var(--foul-shadow)]'
  return (
    <motion.div
      style={style}
      className={`pointer-events-none absolute top-16 inline-flex items-center gap-1.5 rounded-2xl border-[3px] border-ink px-3.5 py-1.5 font-display text-2xl font-extrabold tracking-wide uppercase sm:text-3xl ${toneClass} ${className ?? ''}`}
    >
      {icon}
      <span>{label}</span>
    </motion.div>
  )
}
