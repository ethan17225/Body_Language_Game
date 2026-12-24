import { motion } from 'motion/react'

export type GameTab = 'charades' | 'alphabet'

const TABS: Array<{ id: GameTab; label: string; emoji: string }> = [
  { id: 'charades', label: 'Act & Guess', emoji: '🎭' },
  { id: 'alphabet', label: 'Alphabet Dash', emoji: '🔤' },
]

export function GameTabBar({
  active,
  reduced,
  onChange,
}: {
  active: GameTab
  reduced: boolean
  onChange: (tab: GameTab) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Choose a game"
      className="mx-auto flex w-full max-w-xl gap-1 rounded-full border-2 border-cream/25 bg-cream/10 p-1"
    >
      {TABS.map((tab) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`relative min-h-12 flex-1 rounded-full px-2 font-display text-sm font-extrabold sm:text-base ${
              selected ? 'text-ink' : 'text-cream/80'
            }`}
          >
            {selected ? (
              <motion.span
                layoutId="activeGameTab"
                className="absolute inset-0 rounded-full bg-cream"
                transition={
                  reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 30 }
                }
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
              <span aria-hidden>{tab.emoji}</span>
              <span>{tab.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
