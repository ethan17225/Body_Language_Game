import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { animate, motion, useIsPresent, useMotionValue, useTransform } from 'motion/react'
import { Check, SkipForward, Ban } from 'lucide-react'
import { WORD_PACKS } from '../data/packs.ts'
import { chooseSwipe } from '../hooks/gameEngine.ts'
import { getFireStreakSpec } from '../lib/fireStreakConfig.ts'
import type { Difficulty, Outcome, WordCard, WordPack } from '../types/game.ts'
import { CardFireEmbers, FireStreakBadge } from './FireStreakBadge.tsx'

export type CardStackHandle = {
  fling: (outcome: Outcome) => void
}

type Ghost = {
  card: WordCard
  outcome: Outcome
  fromX: number
  velocity: number
}

const DIFFICULTY_STYLES: Record<Difficulty, { bg: string; fg: string; label: string }> = {
  easy: { bg: '#DCEFE3', fg: '#1B5634', label: 'EASY' },
  medium: { bg: '#FBF0D4', fg: '#854D0E', label: 'MED' },
  hard: { bg: '#FADBD9', fg: '#8F1D24', label: 'HARD' },
}

export function CardStack({
  ref,
  cards,
  packs = WORD_PACKS,
  streak,
  teamColor,
  reduced,
  onResolve,
  onLockedChange,
}: {
  ref?: Ref<CardStackHandle>
  cards: WordCard[]
  packs?: readonly WordPack[]
  streak: number
  teamColor: string
  reduced: boolean
  onResolve: (outcome: Outcome) => void
  onLockedChange: (locked: boolean) => void
}) {
  const packMeta = useMemo(() => new Map(packs.map((pack) => [pack.id, pack])), [packs])
  const dragX = useMotionValue(0)
  const rotate = useTransform(dragX, (value) => value / 16)
  const gotOpacity = useTransform(dragX, [24, 120], [0, 1])
  const passOpacity = useTransform(dragX, [-24, -120], [0, 1])
  const gotScale = useTransform(dragX, [24, 120], [0.88, 1.06])
  const passScale = useTransform(dragX, [-24, -120], [0.88, 1.06])
  const cardBorderTint = useTransform(
    dragX,
    [-110, -28, 0, 28, 110],
    ['#F5BD4B', '#142938', getFireStreakSpec(streak).tier >= 2 ? getFireStreakSpec(streak).palette.border : '#142938', '#142938', '#2A7A4B'],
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
  const top = cards[0]
  const [introId] = useState(() => cards[0]?.id ?? '')
  const behind = cards.slice(1, 3)
  const fireSpec = getFireStreakSpec(streak)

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
    if (lockedRef.current || !top || !isPresentRef.current) return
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
    setGhost({ card: top, outcome, fromX, velocity })
    onResolve(outcome)
  }

  useImperativeHandle(ref, () => ({
    fling(outcome: Outcome) {
      const velocity = outcome === 'got-it' ? 1600 : outcome === 'passed' ? -1600 : 0
      commit(outcome, velocity, dragX.get())
    },
  }))

  const activeShadow = fireSpec.active
    ? `0 10px 0 ${fireSpec.palette.shadow}, 0 0 ${fireSpec.glowPx}px ${fireSpec.palette.glow}, 0 0 ${Math.round(fireSpec.glowPx * 1.65)}px ${fireSpec.palette.glowOuter}`
    : '8px 10px 0 #0A1620'

  return (
    <div className="relative h-full overflow-visible" style={{ perspective: 900 }}>
      {/* Fanned physical deck cards peeking behind */}
      {behind
        .map((card, index) => ({ card, index }))
        .reverse()
        .map(({ card, index }) => (
          <motion.div
            key={card.id}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 bottom-6"
            initial={false}
            animate={{
              x: index === 0 ? 7 : -7,
              y: index === 0 ? 11 : 19,
              rotate: index === 0 ? 1.8 : -2.4,
              scale: index === 0 ? 0.96 : 0.92,
              opacity: index === 0 ? 0.92 : 0.72,
            }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 26 }}
          >
            <div className="h-full w-full rounded-[1.6rem] border-[3px] border-ink bg-cream-deck shadow-[0_6px_0_var(--ink-shadow)]" />
          </motion.div>
        ))}

      {/* Non-clipping frame for FireStreakBadge & rising ember sparks */}
      {top ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 z-30 overflow-visible">
          <FireStreakBadge streak={streak} reduced={reduced} />
          <CardFireEmbers streak={streak} reduced={reduced} />
        </div>
      ) : null}

      {top ? (
        <motion.div
          key={top.id}
          className="absolute inset-x-0 top-0 bottom-6 z-10 touch-none"
          style={{ x: dragX, rotate }}
          drag="x"
          dragListener={!locked && isPresent}
          dragMomentum={false}
          dragElastic={0}
          initial={
            reduced
              ? false
              : top.id === introId
                ? { rotateY: -68, opacity: 0, scale: 0.94 }
                : { scale: 0.94, y: 14, opacity: 0.6 }
          }
          animate={{ rotateY: 0, opacity: 1, scale: 1, y: 0 }}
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
            borderColor={fireSpec.active ? fireSpec.palette.border : undefined}
            dynamicBorderColor={cardBorderTint}
            boxShadow={activeShadow}
            rimBackground={fireSpec.active ? fireSpec.palette.rimGradient : teamColor}
            rimAnimated={fireSpec.tier >= 3 && !reduced}
          >
            <CardMetaBar card={top} pack={packMeta.get(top.packId)} />
            <CardWord card={top} live />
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
      ) : null}

      {ghost ? (
        <FlyingCard
          ghost={ghost}
          pack={packMeta.get(ghost.card.packId)}
          teamColor={teamColor}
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

function FlyingCard({
  ghost,
  pack,
  teamColor,
  onDone,
}: {
  ghost: Ghost
  pack?: WordPack
  teamColor: string
  onDone: () => void
}) {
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
      className="pointer-events-none absolute inset-x-0 top-0 bottom-6 z-20"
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
        <CardMetaBar card={ghost.card} pack={pack} fallbackColor={teamColor} />
        <CardWord card={ghost.card} />
        <Stamp label={stamp} tone={tone} icon={icon} className="left-1/2 -translate-x-1/2 -rotate-6" />
      </CardShell>
    </motion.div>
  )
}

function CardMetaBar({
  card,
  pack,
}: {
  card: WordCard
  pack?: WordPack
  fallbackColor?: string
}) {
  const diff = DIFFICULTY_STYLES[card.difficulty]
  return (
    <div className="pointer-events-none absolute inset-x-4 top-5 flex items-center justify-between gap-2">
      <span className="inline-flex min-w-0 items-center gap-1 rounded-full border-2 border-ink/15 bg-ink/6 px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-ink/75 uppercase">
        {pack ? <span aria-hidden>{pack.emoji}</span> : null}
        <span className="truncate">{pack?.name ?? 'Word'}</span>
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

const VIETNAMESE_MAIN_PACKS = new Set(['vn-idioms', 'vn-culture'])

function CardWord({ card, live = false }: { card: WordCard; live?: boolean }) {
  const isViMain = VIETNAMESE_MAIN_PACKS.has(card.packId)
  const charLen = card.text.length
  const sizeClass =
    charLen >= 22
      ? 'text-[clamp(1.65rem,6.5vw,2.65rem)] leading-[1.12]'
      : charLen >= 13 || card.text.includes(' ')
        ? 'text-[clamp(2rem,8vw,3.35rem)] leading-[1.08]'
        : 'text-[clamp(2.5rem,10.5vw,4.35rem)] leading-[1.02]'
  const subSizeClass = card.vi.length >= 26 ? 'text-lg sm:text-xl' : 'text-2xl'

  return (
    <div aria-live={live ? 'polite' : undefined} className="px-5 pt-6 text-center">
      <p
        lang={isViMain ? 'vi' : undefined}
        className={`font-display font-extrabold tracking-[-0.03em] text-balance break-words ${sizeClass}`}
      >
        {card.text}
      </p>
      <p lang={isViMain ? 'en' : 'vi'} className={`mt-3 font-semibold text-ink/65 text-balance ${subSizeClass}`}>
        {card.vi}
      </p>
    </div>
  )
}

function CardShell({
  children,
  borderColor,
  dynamicBorderColor,
  boxShadow,
  rimBackground,
  rimAnimated = false,
}: {
  children?: ReactNode
  borderColor?: string
  dynamicBorderColor?: ReturnType<typeof useTransform<number, string>>
  boxShadow: string
  rimBackground: string
  rimAnimated?: boolean
}) {
  return (
    <motion.div
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[1.6rem] border-[3px] bg-cream text-ink"
      style={{
        borderColor: dynamicBorderColor ?? borderColor ?? '#142938',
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
      className={`pointer-events-none absolute top-14 inline-flex items-center gap-1.5 rounded-2xl border-[3px] border-ink px-3.5 py-1.5 font-display text-2xl font-extrabold tracking-wide uppercase sm:text-3xl ${toneClass} ${className ?? ''}`}
    >
      {icon}
      <span>{label}</span>
    </motion.div>
  )
}
