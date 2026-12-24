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
      className="flex gap-2 overflow-x-auto overscroll-x-contain px-1 py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              animate={
                current
                  ? { scale: 1.15 }
                  : { scale: 1 }
              }
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18 }}
              className={`relative h-12 w-12 [transform-style:preserve-3d] ${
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
      ? 'bg-emerald text-white border-emerald'
      : status === 'passed'
        ? 'bg-amber/20 text-amber border-amber'
        : status === 'foul'
          ? 'bg-foul/30 text-foul border-foul'
          : status === 'current'
            ? 'bg-cream text-ink border-ink'
            : 'bg-cream/10 text-cream border-cream/35'

  return (
    <motion.div
      aria-hidden={isBack}
      initial={false}
      animate={{ rotateY: isBack ? (flipped ? 0 : 180) : flipped ? 180 : 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className={`absolute inset-0 grid place-items-center rounded-xl border-2 font-display text-xl font-extrabold [backface-visibility:hidden] ${tone}`}
      style={{
        boxShadow: status === 'current' ? `0 0 0 3px ${teamColor}` : undefined,
      }}
    >
      {status === 'foul' ? '✕' : letter}
      {status === 'passed' ? (
        <span className="absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full bg-amber" />
      ) : null}
    </motion.div>
  )
}
