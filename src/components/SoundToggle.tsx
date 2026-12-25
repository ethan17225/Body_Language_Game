import { Volume2, VolumeX } from 'lucide-react'

export function SoundToggle({
  muted,
  tone,
  onToggle,
}: {
  muted: boolean
  tone: 'ink' | 'cream'
  onToggle: () => void
}) {
  const Icon = muted ? VolumeX : Volume2
  const style =
    tone === 'ink'
      ? 'border-ink bg-cream/90 text-ink [--btn-shadow:var(--ink-shadow)]'
      : 'border-frost/55 bg-ink-surface/90 text-cream [--btn-shadow:var(--ink-shadow)]'
  return (
    <button
      type="button"
      aria-pressed={!muted}
      aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
      onClick={onToggle}
      className={`tactile-btn tactile-btn-sm grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 ${style}`}
    >
      <Icon aria-hidden size={20} strokeWidth={2.5} />
    </button>
  )
}
