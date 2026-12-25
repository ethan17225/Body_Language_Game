import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import type { AlphabetTurnSlot } from '../../types/alphabet.ts'

export function AlphabetRibbon({
  slots,
  reduced,
  teamColor,
}: {
  slots: readonly AlphabetTurnSlot[]
  reduced: boolean
  teamColor: string
}) {
  const currentRef = useRef<HTMLLIElement | null>(null)

  useEffect(() => {
    currentRef.current?.scrollIntoView({
      behavior: reduced ? 'instant' : 'smooth',
      inline: 'center',
      block: 'nearest',
    })
  }, [reduced, slots])

  return (
    <ol
      aria-label="Alphabetical ladder"
      className="flex gap-2 overflow-x-auto overscroll-x-contain px-1.5 py-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {slots.map((slot) => {
        const current = slot.status === 'current'
        return (
          <li
            key={`${slot.letter}-${slot.word.id}`}
            ref={current ? currentRef : null}
            className="shrink-0"
            style={{ perspective: 600 }}
          >
            <motion.div
              animate={current ? { scale: 1.16, y: -1 } : { scale: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 20 }}
              className={`relative h-11 w-11 [transform-style:preserve-3d] sm:h-12 sm:w-12 ${
                current ? 'z-10' : 'z-0'
              }`}
            >
              <TileFace
                face="front"
                status={slot.status}
                letter={slot.letter}
                teamColor={teamColor}
                flipped={slot.status === 'got-it'}
                reduced={reduced}
              />
              <TileFace
                face="back"
                status="got-it"
                letter="✓"
                teamColor={teamColor}
                flipped={slot.status === 'got-it'}
                reduced={reduced}
              />
            </motion.div>
          </li>
        )
      })}
    </ol>
  )
}

function TileFace({
  face,
  status,
  letter,
  teamColor,
  flipped,
  reduced,
}: {
  face: 'front' | 'back'
  status: AlphabetTurnSlot['status'] | 'got-it'
  letter: string
  teamColor: string
  flipped: boolean
  reduced: boolean
}) {
  const isBack = face === 'back'
  const tone =
    status === 'got-it'
      ? 'bg-emerald text-cream border-ink shadow-[0_3px_0_var(--emerald-shadow)]'
      : status === 'passed'
        ? 'bg-amber/20 text-amber border-amber shadow-[0_2px_0_var(--amber-shadow)]'
        : status === 'foul'
          ? 'bg-foul/40 text-coral-light border-foul shadow-[0_2px_0_var(--foul-shadow)]'
          : status === 'current'
            ? 'bg-cream text-ink border-ink'
            : 'bg-ink-surface/80 text-cream border-frost/35'

  return (
    <motion.div
      aria-hidden={isBack}
      initial={false}
      animate={{ rotateY: isBack ? (flipped ? 0 : 180) : flipped ? 180 : 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
      className={`absolute inset-0 grid place-items-center rounded-xl border-2 font-display text-lg font-extrabold [backface-visibility:hidden] sm:text-xl ${tone}`}
      style={{
        boxShadow:
          status === 'current'
            ? `0 0 0 3px ${teamColor}, 0 3px 0 #0A1620, 0 0 18px ${teamColor}66`
            : undefined,
      }}
    >
      {status === 'foul' ? '✕' : letter}
      {status === 'passed' ? (
        <span className="absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full bg-amber" />
      ) : null}
    </motion.div>
  )
}
