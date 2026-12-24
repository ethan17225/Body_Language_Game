import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { chooseSwipe } from '../hooks/gameEngine.ts'
import type { Outcome, WordCard } from '../types/game.ts'

export type CardStackHandle = {
  fling: (outcome: Outcome) => void
}

type Ghost = {
  card: WordCard
  outcome: Outcome
  fromX: number
  velocity: number
}

export function CardStack({
  ref,
  cards,
  reduced,
  onResolve,
  onLockedChange,
}: {
  ref?: Ref<CardStackHandle>
  cards: WordCard[]
  reduced: boolean
  onResolve: (outcome: Outcome) => void
  onLockedChange: (locked: boolean) => void
}) {
  const dragX = useMotionValue(0)
  const rotate = useTransform(dragX, (value) => value / 16)
  const gotOpacity = useTransform(dragX, [24, 130], [0, 1])
  const passOpacity = useTransform(dragX, [-24, -130], [0, 1])
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const [locked, setLocked] = useState(false)
  const lockedRef = useRef(false)
  const startedAt = useRef(0)
  const unlockTimer = useRef<number | null>(null)
  const snap = useRef<{ stop: () => void } | null>(null)
  const mounted = useRef(true)
  const top = cards[0]
  const [introId] = useState(() => cards[0]?.id ?? '')
  const behind = cards.slice(1, 3)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (unlockTimer.current !== null) window.clearTimeout(unlockTimer.current)
    }
  }, [])

  function releaseLock() {
    const wait = Math.max(0, 250 - (performance.now() - startedAt.current))
    if (unlockTimer.current !== null) window.clearTimeout(unlockTimer.current)
    unlockTimer.current = window.setTimeout(() => {
      if (!mounted.current) return
      lockedRef.current = false
      setLocked(false)
      onLockedChange(false)
    }, wait)
  }

  function commit(outcome: Outcome, velocity: number, fromX: number) {
    if (lockedRef.current || !top) return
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

  return (
    <div className="relative h-full" style={{ perspective: 900 }}>
      {behind
        .map((card, index) => ({ card, index }))
        .reverse()
        .map(({ card, index }) => (
          <motion.div
            key={card.id}
            className="absolute inset-x-0 top-0 bottom-8"
            initial={false}
            animate={{ y: index === 0 ? 18 : 34, scale: index === 0 ? 0.95 : 0.9 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 350, damping: 26 }}
          >
            <CardShell />
          </motion.div>
        ))}
      {top ? (
        <motion.div
          key={top.id}
          className="absolute inset-x-0 top-0 bottom-8 z-10 touch-none"
          style={{ x: dragX, rotate }}
          drag={locked ? false : 'x'}
          dragMomentum={false}
          dragElastic={0}
          initial={
            reduced
              ? false
              : top.id === introId
                ? { rotateY: -78, opacity: 0 }
                : { scale: 0.95, y: 18 }
          }
          animate={{ rotateY: 0, opacity: 1, scale: 1, y: 0 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 350, damping: 26 }}
          onDragStart={() => snap.current?.stop()}
          onDragEnd={(_, info) => {
            if (lockedRef.current) return
            const choice = chooseSwipe(info.offset.x, info.velocity.x)
            if (!choice) {
              snap.current = animate(dragX, 0, {
                type: 'spring',
                stiffness: 350,
                damping: 26,
                velocity: info.velocity.x,
              })
              return
            }
            commit(choice, info.velocity.x, dragX.get())
          }}
        >
          <CardShell>
            <CardWord card={top} live />
            <Stamp label="GOT IT!" tone="got" style={{ opacity: gotOpacity }} className="left-4 -rotate-12" />
            <Stamp label="PASS" tone="pass" style={{ opacity: passOpacity }} className="right-4 rotate-12" />
          </CardShell>
        </motion.div>
      ) : null}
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
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    const targetX = ghost.outcome === 'got-it' ? 700 : ghost.outcome === 'passed' ? -700 : 0
    const targetY = ghost.outcome === 'foul' ? 560 : 0
    const spring = { type: 'spring' as const, stiffness: 350, damping: 26 }
    const xAnim = animate(x, targetX, { ...spring, velocity: ghost.velocity })
    const yAnim = animate(y, targetY, spring)
    let stopped = false
    void Promise.all([xAnim, yAnim]).then(() => {
      if (!stopped) onDoneRef.current()
    })
    return () => {
      stopped = true
      xAnim.stop()
      yAnim.stop()
    }
  }, [ghost, x, y])

  const stamp =
    ghost.outcome === 'got-it' ? 'GOT IT!' : ghost.outcome === 'passed' ? 'PASS' : 'FOUL'
  const tone = ghost.outcome === 'got-it' ? 'got' : ghost.outcome === 'passed' ? 'pass' : 'foul'

  return (
    <motion.div
      className="pointer-events-none absolute inset-x-0 top-0 bottom-8 z-20"
      style={{ x, y, rotate }}
    >
      <CardShell>
        <CardWord card={ghost.card} />
        <Stamp label={stamp} tone={tone} className="left-1/2 -translate-x-1/2 -rotate-6" />
      </CardShell>
    </motion.div>
  )
}

function CardWord({ card, live = false }: { card: WordCard; live?: boolean }) {
  return (
    <div aria-live={live ? 'polite' : undefined} className="px-5 text-center">
      <p className="font-display text-[clamp(2.6rem,11vw,4.25rem)] leading-none font-extrabold tracking-[-0.04em]">
        {card.text}
      </p>
      <p lang="vi" className="mt-3 text-2xl font-semibold text-ink/65">
        {card.vi}
      </p>
    </div>
  )
}

function CardShell({ children }: { children?: ReactNode }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center rounded-[1.6rem] border-[3px] border-ink bg-cream text-ink shadow-[8px_10px_0_#07070c]">
      {children}
    </div>
  )
}

function Stamp({
  label,
  tone,
  className,
  style,
}: {
  label: string
  tone: 'got' | 'pass' | 'foul'
  className?: string
  style?: { opacity: ReturnType<typeof useMotionValue<number>> }
}) {
  const toneClass =
    tone === 'got'
      ? 'bg-emerald text-white'
      : tone === 'pass'
        ? 'bg-amber text-ink'
        : 'bg-foul text-white'
  return (
    <motion.div
      style={style}
      className={`pointer-events-none absolute top-6 rounded-xl border-4 border-ink px-3 py-1 font-display text-4xl font-extrabold ${toneClass} ${className ?? ''}`}
    >
      {label}
    </motion.div>
  )
}
