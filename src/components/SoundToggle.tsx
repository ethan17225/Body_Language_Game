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
  const color = tone === 'ink' ? 'border-ink text-ink' : 'border-cream text-cream'
  return (
    <button
      type="button"
      aria-pressed={!muted}
      aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
      onClick={onToggle}
      className={`grid h-12 w-12 place-items-center rounded-full border-2 ${color}`}
    >
      <Icon aria-hidden size={22} />
    </button>
  )
}
