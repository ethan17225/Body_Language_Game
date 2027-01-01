import {
  SAMPLE_HOME_CATEGORIES_JSON,
  parseHomeCategoriesJson,
  type ParsedCategoryInput,
} from '../lib/wordLibrary.ts'
import type { WordPack } from '../types/game.ts'
import { CabinDialog } from './CabinDialog.tsx'
import { JsonBatchUploadPanel } from './JsonBatchUploadPanel.tsx'

export function HomeJsonUploadDialog({
  open,
  packs,
  onClose,
  onImportCategories,
}: {
  open: boolean
  packs: readonly WordPack[]
  onClose: () => void
  onImportCategories: (categories: readonly ParsedCategoryInput[]) => {
    createdPackIds: string[]
    updatedPackIds: string[]
    addedWords: number
    skippedWords: number
  }
}) {
  return (
    <CabinDialog
      open={open}
      title="Upload Categories JSON"
      subtitle="Create new categories or add words to existing ones in batch"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="tactile-btn tactile-btn-sm inline-flex h-12 w-full items-center justify-center rounded-2xl border-2 border-frost/30 bg-ink-surface font-display text-base font-extrabold text-cream"
        >
          Done
        </button>
      }
    >
      <JsonBatchUploadPanel<ParsedCategoryInput[]>
        description="Upload a JSON file containing one or more categories and their words. New categories are created automatically; matching category names receive new words."
        sampleJson={SAMPLE_HOME_CATEGORIES_JSON}
        sampleLabel="Sample JSON (categories + words)"
        importButtonLabel="Create Categories & Import Words"
        parse={(rawText) => {
          const result = parseHomeCategoriesJson(rawText)
          return result.ok
            ? { ok: true, data: result.categories }
            : { ok: false, error: result.error }
        }}
        summarize={(categories) => {
          const existingById = new Set(packs.map((pack) => pack.id))
          const existingByName = new Set(packs.map((pack) => pack.name.trim().toLowerCase()))
          let newCount = 0
          let mergeCount = 0
          let wordCount = 0
          const details: string[] = []

          for (const category of categories) {
            const exists =
              (category.id ? existingById.has(category.id) : false) ||
              existingByName.has(category.name.trim().toLowerCase())
            if (exists) mergeCount += 1
            else newCount += 1
            wordCount += category.words.length
            if (details.length < 5) {
              details.push(
                `${category.emoji} ${category.name}: ${category.words.length} words (${
                  exists ? 'merge into existing' : 'new category'
                })`,
              )
            }
          }
          if (categories.length > 5) {
            details.push(`+ ${categories.length - 5} more categories`)
          }

          return {
            headline: `Ready to import ${categories.length} ${
              categories.length === 1 ? 'category' : 'categories'
            } (${newCount} new, ${mergeCount} existing) · ${wordCount} words`,
            details,
            canImport: wordCount > 0,
          }
        }}
        onConfirm={(categories) => {
          const result = onImportCategories(categories)
          const totalCats = result.createdPackIds.length + result.updatedPackIds.length
          return `Imported ${result.addedWords} words across ${totalCats} ${
            totalCats === 1 ? 'category' : 'categories'
          }${result.skippedWords > 0 ? ` (${result.skippedWords} duplicates skipped)` : ''}.`
        }}
      />
    </CabinDialog>
  )
}
