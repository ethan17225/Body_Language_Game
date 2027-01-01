import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { CATEGORY_EMOJI_PRESETS } from '../lib/wordLibrary.ts'
import { CabinDialog } from './CabinDialog.tsx'

export function CreateCategoryDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  onCreate: (input: { name: string; emoji: string; description: string }) => void
}) {
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState<string>(CATEGORY_EMOJI_PRESETS[0])
  const [description, setDescription] = useState('')

  const trimmedName = name.trim()

  const handleClose = () => {
    setName('')
    setEmoji(CATEGORY_EMOJI_PRESETS[0])
    setDescription('')
    onClose()
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!trimmedName) return
    onCreate({
      name: trimmedName,
      emoji: emoji.trim() || '✨',
      description: description.trim(),
    })
    setName('')
    setEmoji(CATEGORY_EMOJI_PRESETS[0])
    setDescription('')
  }

  return (
    <CabinDialog
      open={open}
      title="New Category"
      subtitle="Create a custom word pack for Act & Guess"
      onClose={handleClose}
      footer={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="tactile-btn tactile-btn-sm inline-flex h-12 flex-1 items-center justify-center rounded-2xl border-2 border-frost/30 bg-ink-surface font-display text-base font-extrabold text-cream"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-category-form"
            disabled={!trimmedName}
            className="tactile-btn inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border-[2.5px] border-ink bg-coral font-display text-lg font-extrabold text-cream"
            style={{ ['--btn-shadow' as string]: 'var(--crimson-shadow)' }}
          >
            <Plus aria-hidden size={18} strokeWidth={3} />
            <span>Create</span>
          </button>
        </div>
      }
    >
      <form id="create-category-form" onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="text-xs font-extrabold tracking-wider text-frost uppercase">
            Category name
          </span>
          <input
            type="text"
            value={name}
            maxLength={40}
            autoFocus
            placeholder="e.g. Street Food"
            onChange={(event) => setName(event.target.value)}
            className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-ink bg-cream px-3.5 font-display text-lg font-bold text-ink outline-none placeholder:text-ink/40"
          />
        </label>

        <div>
          <span className="text-xs font-extrabold tracking-wider text-frost uppercase">Emoji</span>
          <div className="mt-1.5 grid grid-cols-6 gap-2">
            {CATEGORY_EMOJI_PRESETS.map((preset) => {
              const selected = emoji === preset
              return (
                <button
                  key={preset}
                  type="button"
                  aria-label={`Select emoji ${preset}`}
                  aria-pressed={selected}
                  onClick={() => setEmoji(preset)}
                  className={`tactile-btn tactile-btn-sm grid h-11 place-items-center rounded-xl border-2 text-xl ${
                    selected
                      ? 'border-amber bg-cream text-ink ring-2 ring-amber'
                      : 'border-frost/25 bg-ink-surface/75 text-cream'
                  }`}
                >
                  <span aria-hidden>{preset}</span>
                </button>
              )
            })}
          </div>
          <label className="mt-2.5 flex items-center gap-2.5">
            <span className="text-xs font-semibold text-frost/80">Or type any emoji:</span>
            <input
              type="text"
              value={emoji}
              maxLength={8}
              onChange={(event) => setEmoji(event.target.value)}
              className="min-h-10 w-20 rounded-xl border-2 border-ink bg-cream px-2.5 text-center text-lg text-ink outline-none"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-extrabold tracking-wider text-frost uppercase">
            Short description (optional)
          </span>
          <input
            type="text"
            value={description}
            maxLength={80}
            placeholder="e.g. Classic night market snacks"
            onChange={(event) => setDescription(event.target.value)}
            className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-ink bg-cream px-3.5 text-sm font-semibold text-ink outline-none placeholder:text-ink/40"
          />
        </label>
      </form>
    </CabinDialog>
  )
}
