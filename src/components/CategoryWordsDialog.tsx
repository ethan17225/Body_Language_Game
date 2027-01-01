import { useMemo, useState, type FormEvent } from 'react'
import {
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  CATEGORY_EMOJI_PRESETS,
  SAMPLE_CATEGORY_WORDS_JSON,
  parseCategoryWordsJson,
  type ParsedWordInput,
} from '../lib/wordLibrary.ts'
import type { Difficulty, WordCard, WordPack } from '../types/game.ts'
import { CabinDialog } from './CabinDialog.tsx'
import { JsonBatchUploadPanel } from './JsonBatchUploadPanel.tsx'

const DIFFICULTY_OPTIONS: Array<{ value: Difficulty; label: string; badgeBg: string; badgeFg: string }> = [
  { value: 'easy', label: 'Easy', badgeBg: '#DCEFE3', badgeFg: '#1B5634' },
  { value: 'medium', label: 'Medium', badgeBg: '#FBF0D4', badgeFg: '#854D0E' },
  { value: 'hard', label: 'Hard', badgeBg: '#FADBD9', badgeFg: '#8F1D24' },
]

function DifficultySelector({
  value,
  onChange,
}: {
  value: Difficulty
  onChange: (next: Difficulty) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {DIFFICULTY_OPTIONS.map((option) => {
        const selected = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={`min-h-9 rounded-xl border-2 px-2 text-xs font-extrabold uppercase transition-colors ${
              selected
                ? 'border-ink bg-amber text-ink'
                : 'border-ink/20 bg-ink/5 text-ink/75 hover:bg-ink/10'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function CategoryWordsDialog({
  pack,
  isModified,
  onClose,
  onAddWord,
  onUpdateWord,
  onDeleteWord,
  onImportWords,
  onUpdateCategory,
  onDeleteCategory,
  onResetPackDefaults,
}: {
  pack: WordPack | null
  isModified: boolean
  onClose: () => void
  onAddWord: (
    packId: string,
    input: { text: string; vi: string; difficulty: Difficulty },
  ) => void
  onUpdateWord: (
    wordId: string,
    patch: { text: string; vi: string; difficulty: Difficulty },
  ) => void
  onDeleteWord: (wordId: string) => void
  onImportWords: (
    packId: string,
    words: readonly ParsedWordInput[],
  ) => { added: number; skipped: number }
  onUpdateCategory: (
    packId: string,
    patch: { name: string; emoji: string; description: string },
  ) => void
  onDeleteCategory: (packId: string) => void
  onResetPackDefaults: (packId: string) => void
}) {
  const [search, setSearch] = useState('')
  const [panelMode, setPanelMode] = useState<'list' | 'add' | 'upload' | 'edit-category'>('list')
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState(false)

  // Add word state
  const [newText, setNewText] = useState('')
  const [newVi, setNewVi] = useState('')
  const [newDifficulty, setNewDifficulty] = useState<Difficulty>('medium')

  // Inline word edit state
  const [editingWordId, setEditingWordId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [editVi, setEditVi] = useState('')
  const [editDifficulty, setEditDifficulty] = useState<Difficulty>('medium')

  // Category edit state
  const [catName, setCatName] = useState('')
  const [catEmoji, setCatEmoji] = useState('')
  const [catDescription, setCatDescription] = useState('')

  const filteredWords = useMemo(() => {
    if (!pack) return []
    const q = search.trim().toLowerCase()
    if (!q) return pack.words
    return pack.words.filter(
      (word) =>
        word.text.toLowerCase().includes(q) || word.vi.toLowerCase().includes(q),
    )
  }, [pack, search])

  const resetLocalState = () => {
    setSearch('')
    setPanelMode('list')
    setConfirmDeleteCategory(false)
    setNewText('')
    setNewVi('')
    setNewDifficulty('medium')
    setEditingWordId(null)
  }

  const handleClose = () => {
    resetLocalState()
    onClose()
  }

  const handleAddWordSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!pack || !newText.trim()) return
    onAddWord(pack.id, {
      text: newText.trim(),
      vi: newVi.trim(),
      difficulty: newDifficulty,
    })
    setNewText('')
    setNewVi('')
    setNewDifficulty('medium')
    setPanelMode('list')
  }

  const startEditWord = (word: WordCard) => {
    setEditingWordId(word.id)
    setEditText(word.text)
    setEditVi(word.vi)
    setEditDifficulty(word.difficulty)
  }

  const handleSaveWordEdit = (event: FormEvent) => {
    event.preventDefault()
    if (!editingWordId || !editText.trim()) return
    onUpdateWord(editingWordId, {
      text: editText.trim(),
      vi: editVi.trim(),
      difficulty: editDifficulty,
    })
    setEditingWordId(null)
  }

  const openEditCategory = () => {
    if (!pack) return
    setCatName(pack.name)
    setCatEmoji(pack.emoji)
    setCatDescription(pack.description)
    setPanelMode(panelMode === 'edit-category' ? 'list' : 'edit-category')
  }

  const handleSaveCategory = (event: FormEvent) => {
    event.preventDefault()
    if (!pack || !catName.trim()) return
    onUpdateCategory(pack.id, {
      name: catName.trim(),
      emoji: catEmoji.trim() || '✨',
      description: catDescription.trim(),
    })
    setPanelMode('list')
  }

  return (
    <CabinDialog
      open={pack !== null}
      title={pack ? pack.name : ''}
      subtitle={
        pack
          ? `${pack.words.length} ${pack.words.length === 1 ? 'word' : 'words'}${
              pack.description ? ` · ${pack.description}` : ''
            }`
          : undefined
      }
      leading={
        pack ? (
          <span
            aria-hidden
            className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-ink bg-cream text-2xl shadow-[0_3px_0_var(--ink-shadow)]"
          >
            {pack.emoji}
          </span>
        ) : null
      }
      headerActions={
        pack?.isCustom ? (
          <button
            type="button"
            aria-label="Edit category details"
            onClick={openEditCategory}
            className="grid h-10 w-10 place-items-center rounded-xl border-2 border-frost/25 bg-ink-surface/75 text-cream hover:bg-ink-surface"
          >
            <Pencil aria-hidden size={16} strokeWidth={2.5} />
          </button>
        ) : null
      }
      maxWidthClass="w-[min(calc(100%-1.5rem),34rem)]"
      onClose={handleClose}
      footer={
        pack ? (
          <div className="flex items-center justify-between gap-2.5">
            {pack.isCustom ? (
              confirmDeleteCategory ? (
                <div className="flex flex-1 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCategory(pack.id)
                      handleClose()
                    }}
                    className="tactile-btn tactile-btn-sm inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 border-ink bg-foul px-3 font-display text-sm font-extrabold text-cream"
                  >
                    <Trash2 aria-hidden size={15} strokeWidth={2.5} />
                    <span>Confirm Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCategory(false)}
                    className="tactile-btn tactile-btn-sm inline-flex h-11 items-center justify-center rounded-2xl border-2 border-frost/30 bg-ink-surface px-3 text-sm font-bold text-cream"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteCategory(true)}
                  className="tactile-btn tactile-btn-sm inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border-2 border-coral/50 bg-coral/15 px-3.5 text-sm font-bold text-coral-light"
                >
                  <Trash2 aria-hidden size={15} strokeWidth={2.5} />
                  <span>Delete Category</span>
                </button>
              )
            ) : isModified ? (
              <button
                type="button"
                onClick={() => onResetPackDefaults(pack.id)}
                className="tactile-btn tactile-btn-sm inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border-2 border-frost/30 bg-ink-surface px-3.5 text-sm font-bold text-frost"
              >
                <RotateCcw aria-hidden size={15} strokeWidth={2.5} />
                <span>Reset Defaults</span>
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={handleClose}
              className="tactile-btn tactile-btn-sm inline-flex h-11 min-w-24 items-center justify-center rounded-2xl border-2 border-ink bg-cream px-5 font-display text-base font-extrabold text-ink"
            >
              Done
            </button>
          </div>
        ) : null
      }
    >
      {pack ? (
        <div className="space-y-4">
          {/* Action bar */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPanelMode(panelMode === 'add' ? 'list' : 'add')}
              className={`tactile-btn tactile-btn-sm inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 px-3 font-display text-sm font-extrabold ${
                panelMode === 'add'
                  ? 'border-ink bg-amber text-ink'
                  : 'border-ink bg-emerald text-cream'
              }`}
              style={
                panelMode === 'add'
                  ? undefined
                  : { ['--btn-shadow' as string]: 'var(--emerald-shadow)' }
              }
            >
              <Plus aria-hidden size={16} strokeWidth={3} />
              <span>Add Word</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelMode(panelMode === 'upload' ? 'list' : 'upload')}
              className={`tactile-btn tactile-btn-sm inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 px-3 font-display text-sm font-extrabold ${
                panelMode === 'upload'
                  ? 'border-ink bg-amber text-ink'
                  : 'border-frost/30 bg-ink-surface text-cream'
              }`}
            >
              <Upload aria-hidden size={16} strokeWidth={2.75} />
              <span>Upload JSON</span>
            </button>
          </div>

          {/* Edit custom category panel */}
          {panelMode === 'edit-category' && pack.isCustom ? (
            <form
              onSubmit={handleSaveCategory}
              className="space-y-3 rounded-2xl border-2 border-ink bg-cream p-3.5 text-ink shadow-[0_4px_0_var(--ink-shadow)]"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">Edit Category</h2>
                <button
                  type="button"
                  onClick={() => setPanelMode('list')}
                  aria-label="Cancel category edit"
                  className="grid h-8 w-8 place-items-center rounded-lg text-ink/60 hover:bg-ink/10"
                >
                  <X aria-hidden size={16} />
                </button>
              </div>
              <input
                type="text"
                value={catName}
                maxLength={40}
                placeholder="Category name"
                onChange={(event) => setCatName(event.target.value)}
                className="min-h-10 w-full rounded-xl border-2 border-ink/25 bg-white px-3 font-display text-base font-bold text-ink outline-none focus:border-ink"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {CATEGORY_EMOJI_PRESETS.slice(0, 6).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCatEmoji(preset)}
                    className={`grid h-9 w-9 place-items-center rounded-lg border text-lg ${
                      catEmoji === preset ? 'border-ink bg-amber' : 'border-ink/20 bg-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                <input
                  type="text"
                  value={catEmoji}
                  maxLength={8}
                  aria-label="Category emoji"
                  onChange={(event) => setCatEmoji(event.target.value)}
                  className="min-h-9 w-16 rounded-lg border-2 border-ink/25 bg-white px-2 text-center text-base text-ink outline-none focus:border-ink"
                />
              </div>
              <input
                type="text"
                value={catDescription}
                maxLength={80}
                placeholder="Description"
                onChange={(event) => setCatDescription(event.target.value)}
                className="min-h-10 w-full rounded-xl border-2 border-ink/25 bg-white px-3 text-sm font-medium text-ink outline-none focus:border-ink"
              />
              <button
                type="submit"
                disabled={!catName.trim()}
                className="tactile-btn tactile-btn-sm inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-teal font-display text-sm font-extrabold text-cream"
              >
                <Check aria-hidden size={16} strokeWidth={3} />
                <span>Save Category</span>
              </button>
            </form>
          ) : null}

          {/* Add word panel */}
          {panelMode === 'add' ? (
            <form
              onSubmit={handleAddWordSubmit}
              className="space-y-3 rounded-2xl border-2 border-ink bg-cream p-3.5 text-ink shadow-[0_4px_0_var(--ink-shadow)]"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold">Add a Word</h2>
                <button
                  type="button"
                  onClick={() => setPanelMode('list')}
                  aria-label="Close add word form"
                  className="grid h-8 w-8 place-items-center rounded-lg text-ink/60 hover:bg-ink/10"
                >
                  <X aria-hidden size={16} />
                </button>
              </div>
              <input
                type="text"
                value={newText}
                maxLength={100}
                autoFocus
                placeholder="Word or phrase (required)"
                onChange={(event) => setNewText(event.target.value)}
                className="min-h-11 w-full rounded-xl border-2 border-ink/25 bg-white px-3 font-display text-base font-bold text-ink outline-none focus:border-ink"
              />
              <input
                type="text"
                value={newVi}
                maxLength={120}
                placeholder="Vietnamese / hint (optional)"
                onChange={(event) => setNewVi(event.target.value)}
                className="min-h-10 w-full rounded-xl border-2 border-ink/25 bg-white px-3 text-sm font-medium text-ink outline-none focus:border-ink"
              />
              <div>
                <span className="mb-1 block text-xs font-extrabold tracking-wider text-ink/70 uppercase">
                  Difficulty
                </span>
                <DifficultySelector value={newDifficulty} onChange={setNewDifficulty} />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPanelMode('list')}
                  className="tactile-btn tactile-btn-sm inline-flex min-h-10 flex-1 items-center justify-center rounded-xl border-2 border-ink/25 bg-ink/5 text-sm font-bold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newText.trim()}
                  className="tactile-btn tactile-btn-sm inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-emerald font-display text-sm font-extrabold text-cream"
                >
                  <Plus aria-hidden size={16} strokeWidth={3} />
                  <span>Add Word</span>
                </button>
              </div>
            </form>
          ) : null}

          {/* Category-level JSON upload panel (Structure 1) */}
          {panelMode === 'upload' ? (
            <div className="rounded-2xl border-2 border-frost/25 bg-ink-surface/55 p-3.5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-cream">
                  Batch Upload to {pack.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setPanelMode('list')}
                  aria-label="Close JSON upload"
                  className="grid h-8 w-8 place-items-center rounded-lg text-frost hover:bg-ink-surface"
                >
                  <X aria-hidden size={16} />
                </button>
              </div>
              <JsonBatchUploadPanel<ParsedWordInput[]>
                description={`Upload a JSON file containing words to add into "${pack.name}". Duplicate words already in this category are skipped automatically.`}
                sampleJson={SAMPLE_CATEGORY_WORDS_JSON}
                sampleLabel="Sample JSON (words for this category)"
                importButtonLabel={`Add Words to ${pack.name}`}
                parse={(rawText) => {
                  const result = parseCategoryWordsJson(rawText)
                  return result.ok
                    ? { ok: true, data: result.words }
                    : { ok: false, error: result.error }
                }}
                summarize={(words) => {
                  const existing = new Set(pack.words.map((w) => w.text.trim().toLowerCase()))
                  let fresh = 0
                  let dupes = 0
                  const seen = new Set(existing)
                  const previewItems: string[] = []
                  for (const item of words) {
                    const key = item.text.trim().toLowerCase()
                    if (seen.has(key)) {
                      dupes += 1
                    } else {
                      seen.add(key)
                      fresh += 1
                      if (previewItems.length < 5) {
                        previewItems.push(
                          item.vi ? `${item.text} (${item.vi})` : item.text,
                        )
                      }
                    }
                  }
                  if (fresh > 5) previewItems.push(`+ ${fresh - 5} more words`)
                  return {
                    headline: `${fresh} new ${fresh === 1 ? 'word' : 'words'} ready to add${
                      dupes > 0 ? ` (${dupes} duplicate${dupes === 1 ? '' : 's'} skipped)` : ''
                    }`,
                    details: previewItems,
                    canImport: fresh > 0,
                  }
                }}
                onConfirm={(words) => {
                  const res = onImportWords(pack.id, words)
                  return `Added ${res.added} ${res.added === 1 ? 'word' : 'words'} to ${pack.name}${
                    res.skipped > 0 ? ` (${res.skipped} duplicates skipped)` : ''
                  }.`
                }}
              />
            </div>
          ) : null}

          {/* Search box */}
          <label className="flex min-h-11 items-center gap-2.5 rounded-2xl border-2 border-frost/25 bg-ink-surface/75 px-3.5 text-cream focus-within:border-amber">
            <Search aria-hidden size={16} className="shrink-0 text-frost/70" />
            <input
              type="search"
              value={search}
              placeholder={`Search ${pack.words.length} words...`}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full bg-transparent text-sm font-medium text-cream outline-none placeholder:text-frost/55"
            />
          </label>

          {/* Word list */}
          {filteredWords.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-frost/25 bg-ink-surface/40 px-4 py-8 text-center">
              <p className="font-display text-lg font-extrabold text-cream">
                {pack.words.length === 0 ? 'No words yet' : 'No matching words'}
              </p>
              <p className="mt-1 text-sm text-frost/75">
                {pack.words.length === 0
                  ? 'Add a word above or upload a JSON file to fill this category.'
                  : 'Try a different search term.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {filteredWords.map((word) => {
                const isEditing = editingWordId === word.id
                const diffMeta =
                  DIFFICULTY_OPTIONS.find((opt) => opt.value === word.difficulty) ??
                  DIFFICULTY_OPTIONS[1]!

                if (isEditing) {
                  return (
                    <li key={word.id}>
                      <form
                        onSubmit={handleSaveWordEdit}
                        className="space-y-2.5 rounded-2xl border-2 border-amber bg-cream p-3 text-ink shadow-[0_3px_0_var(--ink-shadow)]"
                      >
                        <input
                          type="text"
                          value={editText}
                          maxLength={100}
                          autoFocus
                          aria-label="Edit word text"
                          onChange={(event) => setEditText(event.target.value)}
                          className="min-h-10 w-full rounded-xl border-2 border-ink/25 bg-white px-3 font-display text-base font-bold text-ink outline-none focus:border-ink"
                        />
                        <input
                          type="text"
                          value={editVi}
                          maxLength={120}
                          placeholder="Vietnamese / hint (optional)"
                          aria-label="Edit word translation or hint"
                          onChange={(event) => setEditVi(event.target.value)}
                          className="min-h-9 w-full rounded-xl border-2 border-ink/25 bg-white px-3 text-sm font-medium text-ink outline-none focus:border-ink"
                        />
                        <DifficultySelector value={editDifficulty} onChange={setEditDifficulty} />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingWordId(null)}
                            className="tactile-btn tactile-btn-sm inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border-2 border-ink/25 bg-ink/5 text-xs font-bold text-ink"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={!editText.trim()}
                            className="tactile-btn tactile-btn-sm inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-xl border-2 border-ink bg-emerald font-display text-xs font-extrabold text-cream"
                          >
                            <Check aria-hidden size={14} strokeWidth={3} />
                            <span>Save</span>
                          </button>
                        </div>
                      </form>
                    </li>
                  )
                }

                return (
                  <li
                    key={word.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border-2 border-ink bg-cream px-3.5 py-2.5 text-ink shadow-[0_3px_0_var(--ink-shadow)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-display text-base font-extrabold text-ink">
                          {word.text}
                        </span>
                        <span
                          className="shrink-0 rounded-full border border-ink px-2 py-0.5 text-[10px] font-extrabold uppercase"
                          style={{ backgroundColor: diffMeta.badgeBg, color: diffMeta.badgeFg }}
                        >
                          {diffMeta.label}
                        </span>
                      </div>
                      {word.vi ? (
                        <p lang="vi" className="truncate text-xs font-medium text-ink/65">
                          {word.vi}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Edit ${word.text}`}
                        onClick={() => startEditWord(word)}
                        className="grid h-9 w-9 place-items-center rounded-xl border-2 border-ink/15 text-ink/75 hover:bg-ink/10"
                      >
                        <Pencil aria-hidden size={15} strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${word.text}`}
                        onClick={() => onDeleteWord(word.id)}
                        className="grid h-9 w-9 place-items-center rounded-xl border-2 border-ink/15 text-ink/70 hover:bg-coral/15 hover:text-foul"
                      >
                        <Trash2 aria-hidden size={15} strokeWidth={2.5} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : null}
    </CabinDialog>
  )
}
