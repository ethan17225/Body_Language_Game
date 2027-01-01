import { motion } from 'motion/react'

export type GameTab = 'charades' | 'alphabet' | 'gifts' | 'history'

const TABS: Array<{ id: GameTab; label: string; shortLabel: string; emoji: string }> = [
  { id: 'charades', label: 'Act & Guess', shortLabel: 'Act', emoji: '🎭' },
  { id: 'alphabet', label: 'Alphabet', shortLabel: 'A–Z', emoji: '🔤' },
  { id: 'gifts', label: 'Gift Tree', shortLabel: 'Gifts', emoji: '🎁' },
  { id: 'history', label: 'History', shortLabel: 'Log', emoji: '🏆' },
]

export function GameTabBar({
  active,
  reduced,
  inProgress,
  onChange,
}: {
  active: GameTab
  reduced: boolean
  inProgress?: { charades: boolean; alphabet: boolean; gifts?: boolean; history?: boolean }
  onChange: (tab: GameTab) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Choose a game"
      className="tactile-pill mx-auto flex w-full max-w-xl gap-1 rounded-full border-2 border-frost/30 bg-ink-surface/90 p-1 backdrop-blur-md"
    >
      {TABS.map((tab) => {
        const selected = tab.id === active
        const live =
          (tab.id === 'charades' && inProgress?.charades) ||
          (tab.id === 'alphabet' && inProgress?.alphabet) ||
          (tab.id === 'gifts' && inProgress?.gifts) ||
          (tab.id === 'history' && inProgress?.history)
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`relative min-h-11 min-w-0 flex-1 rounded-full px-1 font-display text-xs font-extrabold sm:px-2 sm:text-sm ${
              selected ? 'text-ink' : 'text-cream/80'
            }`}
          >
            {selected ? (
              <motion.span
                layoutId="activeGameTab"
                className="absolute inset-0 rounded-full border-2 border-ink bg-cream shadow-[0_2px_0_var(--ink-shadow)]"
                transition={
                  reduced ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 30 }
                }
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center justify-center gap-1">
              <span aria-hidden>{tab.emoji}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
              {live ? (
                <span
                  aria-label="Game in progress"
                  className={`live-dot-pulse h-2 w-2 shrink-0 rounded-full ${selected ? 'bg-coral' : 'bg-coral-light'}`}
                />
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
