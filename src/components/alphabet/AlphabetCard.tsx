import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { chooseSwipe } from '../../hooks/gameEngine.ts'
import type { AlphabetTurnSlot } from '../../types/alphabet.ts'
import type { Outcome } from '../../types/game.ts'

export type AlphabetCardHandle = {
  fling: (outcome: Outcome) => void
}

type Ghost = {
  slot: AlphabetTurnSlot
  outcome: Outcome
  fromX: number
  velocity: number
}

export function AlphabetCard({
  ref,
  slot,
  reduced,
  onResolve,
  onLockedChange,
}: {
  ref?: Ref<AlphabetCardHandle>
  slot: AlphabetTurnSlot | undefined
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
    if (lockedRef.current || !slot) return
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

  return (
    <div className="relative h-full" style={{ perspective: 900 }}>
      <motion.div
        key={slot.word.id}
        className="absolute inset-0 z-10 touch-none"
        style={{ x: dragX, rotate }}
        drag={locked ? false : 'x'}
        dragMomentum={false}
        dragElastic={0}
        initial={reduced ? false : { rotateY: -78, opacity: 0 }}
        animate={{ rotateY: 0, opacity: 1 }}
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
          <LetterBadge letter={slot.letter} />
          <WordBody word={slot.word.word} category={slot.word.category} live />
          <Stamp label="GOT IT!" tone="got" style={{ opacity: gotOpacity }} className="left-4 -rotate-12" />
          <Stamp label="PASS" tone="pass" style={{ opacity: passOpacity }} className="right-4 rotate-12" />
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
      className="pointer-events-none absolute inset-0 z-20"
      style={{ x, y, rotate }}
    >
      <CardShell>
        <LetterBadge letter={ghost.slot.letter} />
        <WordBody word={ghost.slot.word.word} category={ghost.slot.word.category} />
        <Stamp label={stamp} tone={tone} className="left-1/2 -translate-x-1/2 -rotate-6" />
      </CardShell>
    </motion.div>
  )
}

function LetterBadge({ letter }: { letter: string }) {
  return (
    <span className="absolute top-4 left-4 grid h-14 w-14 place-items-center rounded-2xl border-[3px] border-ink bg-ink font-display text-3xl font-extrabold text-cream">
      {letter}
    </span>
  )
}

function WordBody({
  word,
  category,
  live = false,
}: {
  word: string
  category: string
  live?: boolean
}) {
  return (
    <div aria-live={live ? 'polite' : undefined} className="px-5 pt-8 text-center">
      <p className="font-display text-[clamp(2.4rem,10vw,4rem)] leading-none font-extrabold tracking-[-0.04em]">
        {word}
      </p>
      <p className="mt-3 text-lg font-semibold text-ink/65">{category}</p>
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
