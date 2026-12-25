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
      ? 'border-ink bg-cream/85 text-ink [--btn-shadow:#07070c]'
      : 'border-cream/65 bg-ink/80 text-cream [--btn-shadow:#07070c]'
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
