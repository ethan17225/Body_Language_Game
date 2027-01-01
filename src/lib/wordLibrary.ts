import { ensureBrowserStorageInitialized } from './browserStorage.ts'
import type {
  CustomPackMeta,
  Difficulty,
  GlobalWordPack,
  WordCard,
  WordLibraryData,
  WordOverride,
  WordPack,
} from '../types/game.ts'

export const WORD_LIBRARY_STORAGE_KEY = 'act-guess-word-library-v1'
export const GLOBAL_PACKS_STORAGE_KEY = 'act-guess-global-packs-v1'
export const RESERVED_PACK_IDS = new Set(['default'])

export const CATEGORY_EMOJI_PRESETS = [
  '🎯',
  '🍕',
  '🎵',
  '✈️',
  '🎬',
  '🐾',
  '🎮',
  '📚',
  '⚽',
  '🎄',
  '😂',
  '🌟',
] as const

export const EMPTY_WORD_LIBRARY: WordLibraryData = {
  customPacks: [],
  addedWords: [],
  wordOverrides: {},
  deletedWordIds: [],
}

export const SAMPLE_CATEGORY_WORDS_JSON = JSON.stringify(
  {
    words: [
      {
        text: 'Snowball Fight',
        vi: 'Ném tuyết',
        difficulty: 'easy',
      },
      {
        text: 'Ice Fishing',
        vi: 'Câu cá trên băng',
        difficulty: 'medium',
      },
    ],
  },
  null,
  2,
)

export const SAMPLE_HOME_CATEGORIES_JSON = JSON.stringify(
  {
    categories: [
      {
        name: 'Winter Food',
        emoji: '🍲',
        description: 'Cozy holiday dishes',
        words: [
          {
            text: 'Hot Pot',
            vi: 'Lẩu nóng',
            difficulty: 'easy',
          },
          {
            text: 'Gingerbread House',
            vi: 'Nhà bánh gừng',
            difficulty: 'medium',
          },
        ],
      },
    ],
  },
  null,
  2,
)

export interface ParsedWordInput {
  text: string
  vi: string
  difficulty: Difficulty
}

export interface ParsedCategoryInput {
  id?: string
  name: string
  emoji: string
  description: string
  words: ParsedWordInput[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function normalizeDifficulty(value: unknown): Difficulty {
  if (typeof value !== 'string') return 'medium'
  const normalized = value.trim().toLowerCase()
  if (normalized === 'easy') return 'easy'
  if (normalized === 'hard') return 'hard'
  return 'medium'
}

export function isWordLibraryEmpty(library: WordLibraryData): boolean {
  return (
    library.customPacks.length === 0 &&
    library.addedWords.length === 0 &&
    Object.keys(library.wordOverrides).length === 0 &&
    library.deletedWordIds.length === 0
  )
}

export function parseWordLibrary(raw: unknown): WordLibraryData {
  if (!isRecord(raw)) {
    return {
      customPacks: [],
      addedWords: [],
      wordOverrides: {},
      deletedWordIds: [],
    }
  }

  const customPacks: CustomPackMeta[] = []
  const seenPackIds = new Set<string>()
  if (Array.isArray(raw.customPacks)) {
    for (const item of raw.customPacks) {
      if (!isRecord(item)) continue
      const id = typeof item.id === 'string' ? item.id.trim() : ''
      const name = typeof item.name === 'string' ? item.name.trim() : ''
      if (!id || !name || seenPackIds.has(id)) continue
      seenPackIds.add(id)
      const emoji =
        typeof item.emoji === 'string' && item.emoji.trim().length > 0
          ? item.emoji.trim().slice(0, 8)
          : '✨'
      const description =
        typeof item.description === 'string' ? item.description.trim().slice(0, 80) : ''
      customPacks.push({
        id,
        name: name.slice(0, 40),
        emoji,
        description,
      })
    }
  }

  const addedWords: WordCard[] = []
  const seenWordIds = new Set<string>()
  if (Array.isArray(raw.addedWords)) {
    for (const item of raw.addedWords) {
      if (!isRecord(item)) continue
      const id = typeof item.id === 'string' ? item.id.trim() : ''
      const text = typeof item.text === 'string' ? item.text.trim() : ''
      const packId = typeof item.packId === 'string' ? item.packId.trim() : ''
      if (!id || !text || !packId || seenWordIds.has(id)) continue
      seenWordIds.add(id)
      const vi = typeof item.vi === 'string' ? item.vi.trim() : ''
      addedWords.push({
        id,
        text: text.slice(0, 100),
        vi: vi.slice(0, 120),
        packId,
        difficulty: normalizeDifficulty(item.difficulty),
      })
    }
  }

  const wordOverrides: Record<string, WordOverride> = {}
  if (isRecord(raw.wordOverrides)) {
    for (const [id, entry] of Object.entries(raw.wordOverrides)) {
      if (!id.trim() || !isRecord(entry)) continue
      const text = typeof entry.text === 'string' ? entry.text.trim() : ''
      if (!text) continue
      const vi = typeof entry.vi === 'string' ? entry.vi.trim() : ''
      wordOverrides[id] = {
        text: text.slice(0, 100),
        vi: vi.slice(0, 120),
        difficulty: normalizeDifficulty(entry.difficulty),
      }
    }
  }

  const deletedWordIds: string[] = []
  const seenDeleted = new Set<string>()
  if (Array.isArray(raw.deletedWordIds)) {
    for (const id of raw.deletedWordIds) {
      if (typeof id !== 'string') continue
      const trimmed = id.trim()
      if (!trimmed || seenDeleted.has(trimmed)) continue
      seenDeleted.add(trimmed)
      deletedWordIds.push(trimmed)
    }
  }

  return {
    customPacks,
    addedWords,
    wordOverrides,
    deletedWordIds,
  }
}

export function normalizeWordLibrary(library: WordLibraryData): WordLibraryData {
  return parseWordLibrary(library)
}

export function loadLocalWordLibrary(): WordLibraryData {
  if (typeof localStorage === 'undefined') {
    return { ...EMPTY_WORD_LIBRARY }
  }
  ensureBrowserStorageInitialized()
  try {
    const raw = localStorage.getItem(WORD_LIBRARY_STORAGE_KEY)
    if (!raw) return { ...EMPTY_WORD_LIBRARY }
    return parseWordLibrary(JSON.parse(raw) as unknown)
  } catch {
    return { ...EMPTY_WORD_LIBRARY }
  }
}

export function saveLocalWordLibrary(library: WordLibraryData): void {
  if (typeof localStorage === 'undefined') return
  try {
    if (isWordLibraryEmpty(library)) {
      localStorage.removeItem(WORD_LIBRARY_STORAGE_KEY)
    } else {
      localStorage.setItem(WORD_LIBRARY_STORAGE_KEY, JSON.stringify(normalizeWordLibrary(library)))
    }
  } catch {
    // Ignore storage quota or private mode failures.
  }
}

export function resolveWordPacks(
  basePacks: readonly WordPack[],
  library: WordLibraryData,
): WordPack[] {
  const deleted = new Set(library.deletedWordIds)
  const addedByPack = new Map<string, WordCard[]>()

  for (const word of library.addedWords) {
    if (deleted.has(word.id)) continue
    const override = library.wordOverrides[word.id]
    const resolved: WordCard = override
      ? { ...word, text: override.text, vi: override.vi, difficulty: override.difficulty }
      : word
    const list = addedByPack.get(word.packId)
    if (list) list.push(resolved)
    else addedByPack.set(word.packId, [resolved])
  }

  const baseIds = new Set(basePacks.map((pack) => pack.id))

  const resolvedBase = basePacks.map((pack) => {
    const baseWords = pack.words
      .filter((word) => !deleted.has(word.id))
      .map((word) => {
        const override = library.wordOverrides[word.id]
        return override
          ? { ...word, text: override.text, vi: override.vi, difficulty: override.difficulty }
          : word
      })
    const added = addedByPack.get(pack.id) ?? []
    return {
      ...pack,
      isCustom: false,
      words: [...baseWords, ...added],
    }
  })

  const resolvedCustom = library.customPacks
    .filter((pack) => !baseIds.has(pack.id))
    .map((pack) => ({
      id: pack.id,
      name: pack.name,
      emoji: pack.emoji,
      description: pack.description,
      isCustom: true,
      words: addedByPack.get(pack.id) ?? [],
    }))

  return [...resolvedBase, ...resolvedCustom]
}

export function isPackModified(packId: string, library: WordLibraryData): boolean {
  const prefix = `${packId}-`
  if (library.addedWords.some((word) => word.packId === packId)) return true
  if (library.deletedWordIds.some((id) => id.startsWith(prefix))) return true
  if (Object.keys(library.wordOverrides).some((id) => id.startsWith(prefix))) return true
  return false
}

function slugifyPackName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  return base || 'custom'
}

export function makeUniquePackId(
  name: string,
  existingIds: ReadonlySet<string>,
  preferredId?: string,
): string {
  if (preferredId) {
    const clean = slugifyPackName(preferredId)
    if (!existingIds.has(clean) && !RESERVED_PACK_IDS.has(clean)) return clean
  }
  const base = slugifyPackName(name)
  if (!existingIds.has(base) && !RESERVED_PACK_IDS.has(base)) return base
  let counter = 2
  while (existingIds.has(`${base}-${counter}`)) {
    counter += 1
  }
  return `${base}-${counter}`
}

export function createCategoryInLibrary(
  library: WordLibraryData,
  basePacks: readonly WordPack[],
  input: { name: string; emoji: string; description: string },
): { library: WordLibraryData; pack: WordPack } {
  const name = input.name.trim().slice(0, 40)
  const emoji = input.emoji.trim().slice(0, 8) || '✨'
  const description = input.description.trim().slice(0, 80) || 'Custom category'
  const existingIds = new Set([
    ...basePacks.map((pack) => pack.id),
    ...library.customPacks.map((pack) => pack.id),
  ])
  const id = makeUniquePackId(name, existingIds)
  const meta: CustomPackMeta = { id, name, emoji, description }
  return {
    library: {
      ...library,
      customPacks: [...library.customPacks, meta],
    },
    pack: {
      ...meta,
      isCustom: true,
      words: [],
    },
  }
}

export function updateCategoryInLibrary(
  library: WordLibraryData,
  packId: string,
  patch: { name: string; emoji: string; description: string },
): WordLibraryData {
  const name = patch.name.trim().slice(0, 40)
  const emoji = patch.emoji.trim().slice(0, 8) || '✨'
  const description = patch.description.trim().slice(0, 80) || 'Custom category'
  if (!name) return library
  return {
    ...library,
    customPacks: library.customPacks.map((pack) =>
      pack.id === packId ? { ...pack, name, emoji, description } : pack,
    ),
  }
}

export function deleteCategoryInLibrary(
  library: WordLibraryData,
  packId: string,
): WordLibraryData {
  const removedWordIds = new Set(
    library.addedWords.filter((word) => word.packId === packId).map((word) => word.id),
  )
  const nextOverrides = { ...library.wordOverrides }
  for (const id of removedWordIds) {
    delete nextOverrides[id]
  }
  return {
    customPacks: library.customPacks.filter((pack) => pack.id !== packId),
    addedWords: library.addedWords.filter((word) => word.packId !== packId),
    wordOverrides: nextOverrides,
    deletedWordIds: library.deletedWordIds.filter((id) => !removedWordIds.has(id)),
  }
}

export function addWordToLibrary(
  library: WordLibraryData,
  packId: string,
  input: { text: string; vi: string; difficulty: Difficulty },
): { library: WordLibraryData; word: WordCard } {
  const word: WordCard = {
    id: `custom-${crypto.randomUUID()}`,
    text: input.text.trim().slice(0, 100),
    vi: input.vi.trim().slice(0, 120),
    packId,
    difficulty: input.difficulty,
  }
  return {
    library: {
      ...library,
      addedWords: [...library.addedWords, word],
    },
    word,
  }
}

export function updateWordInLibrary(
  library: WordLibraryData,
  wordId: string,
  patch: { text: string; vi: string; difficulty: Difficulty },
): WordLibraryData {
  const text = patch.text.trim().slice(0, 100)
  if (!text) return library
  const vi = patch.vi.trim().slice(0, 120)
  const difficulty = patch.difficulty

  const isAdded = library.addedWords.some((word) => word.id === wordId)
  if (isAdded) {
    const nextOverrides = { ...library.wordOverrides }
    delete nextOverrides[wordId]
    return {
      ...library,
      addedWords: library.addedWords.map((word) =>
        word.id === wordId ? { ...word, text, vi, difficulty } : word,
      ),
      wordOverrides: nextOverrides,
    }
  }

  return {
    ...library,
    wordOverrides: {
      ...library.wordOverrides,
      [wordId]: { text, vi, difficulty },
    },
  }
}

export function deleteWordFromLibrary(
  library: WordLibraryData,
  wordId: string,
): WordLibraryData {
  const isAdded = library.addedWords.some((word) => word.id === wordId)
  const nextOverrides = { ...library.wordOverrides }
  delete nextOverrides[wordId]

  if (isAdded) {
    return {
      ...library,
      addedWords: library.addedWords.filter((word) => word.id !== wordId),
      wordOverrides: nextOverrides,
    }
  }

  return {
    ...library,
    wordOverrides: nextOverrides,
    deletedWordIds: library.deletedWordIds.includes(wordId)
      ? library.deletedWordIds
      : [...library.deletedWordIds, wordId],
  }
}

export function resetPackInLibrary(library: WordLibraryData, packId: string): WordLibraryData {
  const prefix = `${packId}-`
  const nextOverrides: Record<string, WordOverride> = {}
  for (const [id, value] of Object.entries(library.wordOverrides)) {
    if (!id.startsWith(prefix)) nextOverrides[id] = value
  }
  return {
    ...library,
    addedWords: library.addedWords.filter((word) => word.packId !== packId),
    wordOverrides: nextOverrides,
    deletedWordIds: library.deletedWordIds.filter((id) => !id.startsWith(prefix)),
  }
}

function parseWordItem(raw: unknown): ParsedWordInput | null {
  if (typeof raw === 'string') {
    const text = raw.trim().slice(0, 100)
    return text ? { text, vi: '', difficulty: 'medium' } : null
  }
  if (!isRecord(raw)) return null
  const textRaw =
    typeof raw.text === 'string'
      ? raw.text
      : typeof raw.word === 'string'
        ? raw.word
        : typeof raw.name === 'string'
          ? raw.name
          : ''
  const text = textRaw.trim().slice(0, 100)
  if (!text) return null
  const viRaw =
    typeof raw.vi === 'string'
      ? raw.vi
      : typeof raw.translation === 'string'
        ? raw.translation
        : typeof raw.hint === 'string'
          ? raw.hint
          : ''
  return {
    text,
    vi: viRaw.trim().slice(0, 120),
    difficulty: normalizeDifficulty(raw.difficulty),
  }
}

export function parseCategoryWordsJson(
  rawText: string,
): { ok: true; words: ParsedWordInput[] } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return { ok: false, error: 'Invalid JSON file. Check syntax and try again.' }
  }

  let rawWords: unknown
  if (Array.isArray(parsed)) {
    rawWords = parsed
  } else if (isRecord(parsed)) {
    if ('categories' in parsed || 'packs' in parsed) {
      return {
        ok: false,
        error:
          'This file uses the multi-category format. Use the Upload JSON button on the home page instead.',
      }
    }
    rawWords = parsed.words
  } else {
    return { ok: false, error: 'Expected a JSON object with a "words" array.' }
  }

  if (!Array.isArray(rawWords)) {
    return { ok: false, error: 'Expected a "words" array (e.g. { "words": [...] }).' }
  }

  const words: ParsedWordInput[] = []
  for (const item of rawWords) {
    const word = parseWordItem(item)
    if (word) words.push(word)
  }

  if (words.length === 0) {
    return {
      ok: false,
      error: 'No valid words found. Each item needs a non-empty "text" field.',
    }
  }

  return { ok: true, words }
}

export function parseHomeCategoriesJson(
  rawText: string,
): { ok: true; categories: ParsedCategoryInput[] } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return { ok: false, error: 'Invalid JSON file. Check syntax and try again.' }
  }

  let rawCategories: unknown[]
  if (Array.isArray(parsed)) {
    rawCategories = parsed
  } else if (isRecord(parsed)) {
    if (Array.isArray(parsed.categories)) {
      rawCategories = parsed.categories
    } else if (Array.isArray(parsed.packs)) {
      rawCategories = parsed.packs
    } else if (typeof parsed.name === 'string' && Array.isArray(parsed.words)) {
      rawCategories = [parsed]
    } else if ('words' in parsed) {
      return {
        ok: false,
        error:
          'This file only lists "words" without a category. Open a category first to upload it, or wrap it in "categories".',
      }
    } else {
      return { ok: false, error: 'Expected a JSON object with a "categories" array.' }
    }
  } else {
    return { ok: false, error: 'Expected a JSON object with a "categories" array.' }
  }

  const categories: ParsedCategoryInput[] = []
  for (const entry of rawCategories) {
    if (!isRecord(entry)) continue
    const name = typeof entry.name === 'string' ? entry.name.trim().slice(0, 40) : ''
    if (!name || !Array.isArray(entry.words)) continue
    const words: ParsedWordInput[] = []
    for (const item of entry.words) {
      const word = parseWordItem(item)
      if (word) words.push(word)
    }
    const emoji =
      typeof entry.emoji === 'string' && entry.emoji.trim().length > 0
        ? entry.emoji.trim().slice(0, 8)
        : '✨'
    const description =
      typeof entry.description === 'string' && entry.description.trim().length > 0
        ? entry.description.trim().slice(0, 80)
        : 'Custom category'
    const id = typeof entry.id === 'string' && entry.id.trim().length > 0 ? entry.id.trim() : undefined
    categories.push({ id, name, emoji, description, words })
  }

  if (categories.length === 0) {
    return {
      ok: false,
      error:
        'No valid categories found. Each category needs a "name" and a "words" array.',
    }
  }

  const totalWords = categories.reduce((sum, category) => sum + category.words.length, 0)
  if (totalWords === 0) {
    return {
      ok: false,
      error: 'Categories were found, but none contain valid words with a "text" field.',
    }
  }

  return { ok: true, categories }
}

export function importWordsToCategoryInLibrary(
  library: WordLibraryData,
  basePacks: readonly WordPack[],
  packId: string,
  incoming: readonly ParsedWordInput[],
): { library: WordLibraryData; added: number; skipped: number } {
  const resolved = resolveWordPacks(basePacks, library)
  const targetPack = resolved.find((pack) => pack.id === packId)
  const existingTexts = new Set(
    (targetPack?.words ?? []).map((word) => word.text.trim().toLowerCase()),
  )

  const newWords: WordCard[] = []
  let skipped = 0
  for (const item of incoming) {
    const key = item.text.trim().toLowerCase()
    if (!key || existingTexts.has(key)) {
      skipped += 1
      continue
    }
    existingTexts.add(key)
    newWords.push({
      id: `custom-${crypto.randomUUID()}`,
      text: item.text.trim().slice(0, 100),
      vi: item.vi.trim().slice(0, 120),
      packId,
      difficulty: item.difficulty,
    })
  }

  return {
    library:
      newWords.length > 0
        ? { ...library, addedWords: [...library.addedWords, ...newWords] }
        : library,
    added: newWords.length,
    skipped,
  }
}

export function importCategoriesToLibrary(
  library: WordLibraryData,
  basePacks: readonly WordPack[],
  categories: readonly ParsedCategoryInput[],
): {
  library: WordLibraryData
  createdPackIds: string[]
  updatedPackIds: string[]
  addedWords: number
  skippedWords: number
} {
  let nextLibrary = library
  const createdPackIds: string[] = []
  const updatedPackIds: string[] = []
  let totalAdded = 0
  let totalSkipped = 0

  for (const category of categories) {
    const currentPacks = resolveWordPacks(basePacks, nextLibrary)
    const matchById = category.id
      ? currentPacks.find((pack) => pack.id === category.id)
      : undefined
    const matchByName = currentPacks.find(
      (pack) => pack.name.trim().toLowerCase() === category.name.trim().toLowerCase(),
    )
    const existing = matchById ?? matchByName

    let targetPackId: string
    if (existing) {
      targetPackId = existing.id
      if (!updatedPackIds.includes(targetPackId) && !createdPackIds.includes(targetPackId)) {
        updatedPackIds.push(targetPackId)
      }
    } else {
      const existingIds = new Set(currentPacks.map((pack) => pack.id))
      targetPackId = makeUniquePackId(category.name, existingIds, category.id)
      const meta: CustomPackMeta = {
        id: targetPackId,
        name: category.name.trim().slice(0, 40),
        emoji: category.emoji.trim().slice(0, 8) || '✨',
        description: category.description.trim().slice(0, 80) || 'Custom category',
      }
      nextLibrary = {
        ...nextLibrary,
        customPacks: [...nextLibrary.customPacks, meta],
      }
      createdPackIds.push(targetPackId)
    }

    const result = importWordsToCategoryInLibrary(
      nextLibrary,
      basePacks,
      targetPackId,
      category.words,
    )
    nextLibrary = result.library
    totalAdded += result.added
    totalSkipped += result.skipped
  }

  return {
    library: nextLibrary,
    createdPackIds,
    updatedPackIds,
    addedWords: totalAdded,
    skippedWords: totalSkipped,
  }
}

export function cleanWordCard(raw: unknown, fallbackPackId?: string): WordCard | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 100) : ''
  const packId =
    typeof raw.packId === 'string' && raw.packId.trim().length > 0
      ? raw.packId.trim()
      : (fallbackPackId ?? '')
  if (!id || !text || !packId) return null
  const vi = typeof raw.vi === 'string' ? raw.vi.trim().slice(0, 120) : ''
  return {
    id,
    text,
    vi,
    packId,
    difficulty: normalizeDifficulty(raw.difficulty),
  }
}

export function cleanGlobalWordPack(
  raw: unknown,
  fallbackId?: string,
  fallbackOrder: number = 0,
): GlobalWordPack | null {
  if (!isRecord(raw)) return null
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim()
      : (fallbackId?.trim() ?? '')
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : ''
  if (!id || RESERVED_PACK_IDS.has(id) || !name) return null
  const emoji =
    typeof raw.emoji === 'string' && raw.emoji.trim().length > 0
      ? raw.emoji.trim().slice(0, 8)
      : '✨'
  const description =
    typeof raw.description === 'string' ? raw.description.trim().slice(0, 80) : ''
  const isCustom = raw.isCustom === true
  const order =
    typeof raw.order === 'number' && Number.isFinite(raw.order)
      ? Math.trunc(raw.order)
      : fallbackOrder
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt >= 0
      ? raw.updatedAt
      : 0
  const words: WordCard[] = []
  const seenWordIds = new Set<string>()
  if (Array.isArray(raw.words)) {
    for (const item of raw.words) {
      const cleaned = cleanWordCard(item, id)
      if (!cleaned || seenWordIds.has(cleaned.id)) continue
      seenWordIds.add(cleaned.id)
      words.push({ ...cleaned, packId: id })
    }
  }
  return {
    id,
    name,
    emoji,
    description,
    isCustom,
    order,
    words,
    updatedAt,
  }
}

export function createDefaultGlobalPacks(basePacks: readonly WordPack[]): GlobalWordPack[] {
  return basePacks.map((pack, index) => ({
    id: pack.id,
    name: pack.name,
    emoji: pack.emoji,
    description: pack.description,
    isCustom: false,
    order: index,
    words: pack.words.map((word) => ({ ...word })),
    updatedAt: 0,
  }))
}

export function sortGlobalPacks(
  packs: readonly GlobalWordPack[],
  basePacks: readonly WordPack[],
): GlobalWordPack[] {
  const baseOrder = new Map(basePacks.map((pack, index) => [pack.id, index]))
  return [...packs].sort((a, b) => {
    const aBase = baseOrder.get(a.id)
    const bBase = baseOrder.get(b.id)
    if (aBase !== undefined && bBase !== undefined) return aBase - bBase
    if (aBase !== undefined) return -1
    if (bBase !== undefined) return 1
    if (a.order !== b.order) return a.order - b.order
    return a.name.localeCompare(b.name)
  })
}

export function buildGlobalPacksFromLibrary(
  basePacks: readonly WordPack[],
  library: WordLibraryData,
  updatedAt: number = 0,
): GlobalWordPack[] {
  const baseIds = new Set(basePacks.map((pack) => pack.id))
  const resolved = resolveWordPacks(basePacks, library)
  return resolved.map((pack, index) => {
    const isCustom = !baseIds.has(pack.id)
    const touched = isCustom || isPackModified(pack.id, library)
    return {
      id: pack.id,
      name: pack.name,
      emoji: pack.emoji,
      description: pack.description,
      isCustom,
      order: index,
      words: pack.words.map((word) => ({ ...word })),
      updatedAt: touched ? updatedAt : 0,
    }
  })
}

export function mergeWithBaseGlobalPacks(
  packs: readonly GlobalWordPack[],
  basePacks: readonly WordPack[],
): GlobalWordPack[] {
  const byId = new Map<string, GlobalWordPack>()
  const baseIds = new Set(basePacks.map((pack) => pack.id))
  for (const [index, pack] of packs.entries()) {
    const cleaned = cleanGlobalWordPack(pack, pack.id, index)
    if (!cleaned) continue
    byId.set(cleaned.id, {
      ...cleaned,
      isCustom: baseIds.has(cleaned.id) ? false : cleaned.isCustom,
    })
  }
  for (const [index, base] of basePacks.entries()) {
    if (!byId.has(base.id)) {
      byId.set(base.id, {
        id: base.id,
        name: base.name,
        emoji: base.emoji,
        description: base.description,
        isCustom: false,
        order: index,
        words: base.words.map((word) => ({ ...word })),
        updatedAt: 0,
      })
    }
  }
  return sortGlobalPacks(Array.from(byId.values()), basePacks)
}

export function loadLocalGlobalPacks(basePacks: readonly WordPack[]): GlobalWordPack[] {
  if (typeof localStorage === 'undefined') {
    return createDefaultGlobalPacks(basePacks)
  }
  ensureBrowserStorageInitialized()
  try {
    const raw = localStorage.getItem(GLOBAL_PACKS_STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .map((item, index) => cleanGlobalWordPack(item, undefined, index))
          .filter((item): item is GlobalWordPack => item !== null)
        if (cleaned.length > 0) {
          return mergeWithBaseGlobalPacks(cleaned, basePacks)
        }
      }
    }
    const legacy = loadLocalWordLibrary()
    if (!isWordLibraryEmpty(legacy)) {
      return buildGlobalPacksFromLibrary(basePacks, legacy, Date.now())
    }
  } catch {
    // Fall back to defaults on parse or storage errors.
  }
  return createDefaultGlobalPacks(basePacks)
}

export function saveLocalGlobalPacks(
  packs: readonly GlobalWordPack[],
  basePacks: readonly WordPack[],
): void {
  if (typeof localStorage === 'undefined') return
  try {
    const normalized = mergeWithBaseGlobalPacks(packs, basePacks)
    localStorage.setItem(GLOBAL_PACKS_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage quota or private mode failures.
  }
}

export function isPackModifiedFromDefaults(
  pack: Pick<WordPack, 'id' | 'name' | 'emoji' | 'description' | 'words'>,
  basePacks: readonly WordPack[],
): boolean {
  const base = basePacks.find((entry) => entry.id === pack.id)
  if (!base) return false
  if (
    pack.name !== base.name ||
    pack.emoji !== base.emoji ||
    pack.description !== base.description ||
    pack.words.length !== base.words.length
  ) {
    return true
  }
  for (let i = 0; i < base.words.length; i += 1) {
    const a = pack.words[i]
    const b = base.words[i]
    if (!a || !b) return true
    if (
      a.id !== b.id ||
      a.text !== b.text ||
      a.vi !== b.vi ||
      a.difficulty !== b.difficulty
    ) {
      return true
    }
  }
  return false
}

export function createCategoryInPacks(
  packs: readonly GlobalWordPack[],
  input: { name: string; emoji: string; description: string },
  now: number = Date.now(),
): { packs: GlobalWordPack[]; pack: GlobalWordPack } {
  const name = input.name.trim().slice(0, 40)
  const emoji = input.emoji.trim().slice(0, 8) || '✨'
  const description = input.description.trim().slice(0, 80) || 'Custom category'
  const existingIds = new Set(packs.map((pack) => pack.id))
  const id = makeUniquePackId(name, existingIds)
  const maxOrder = packs.reduce((max, pack) => Math.max(max, pack.order), -1)
  const created: GlobalWordPack = {
    id,
    name,
    emoji,
    description,
    isCustom: true,
    order: maxOrder + 1,
    words: [],
    updatedAt: now,
  }
  return {
    packs: [...packs, created],
    pack: created,
  }
}

export function updateCategoryInPacks(
  packs: readonly GlobalWordPack[],
  packId: string,
  patch: { name: string; emoji: string; description: string },
  now: number = Date.now(),
): GlobalWordPack[] {
  const name = patch.name.trim().slice(0, 40)
  const emoji = patch.emoji.trim().slice(0, 8) || '✨'
  const description = patch.description.trim().slice(0, 80) || 'Custom category'
  if (!name) return [...packs]
  return packs.map((pack) =>
    pack.id === packId ? { ...pack, name, emoji, description, updatedAt: now } : pack,
  )
}

export function deleteCategoryInPacks(
  packs: readonly GlobalWordPack[],
  packId: string,
): GlobalWordPack[] {
  return packs.filter((pack) => !(pack.id === packId && pack.isCustom))
}

export function addWordToPacks(
  packs: readonly GlobalWordPack[],
  packId: string,
  input: { text: string; vi: string; difficulty: Difficulty },
  now: number = Date.now(),
): { packs: GlobalWordPack[]; word: WordCard } {
  const word: WordCard = {
    id: `custom-${crypto.randomUUID()}`,
    text: input.text.trim().slice(0, 100),
    vi: input.vi.trim().slice(0, 120),
    packId,
    difficulty: input.difficulty,
  }
  return {
    packs: packs.map((pack) =>
      pack.id === packId
        ? { ...pack, words: [...pack.words, word], updatedAt: now }
        : pack,
    ),
    word,
  }
}

export function updateWordInPacks(
  packs: readonly GlobalWordPack[],
  wordId: string,
  patch: { text: string; vi: string; difficulty: Difficulty },
  now: number = Date.now(),
): GlobalWordPack[] {
  const text = patch.text.trim().slice(0, 100)
  if (!text) return [...packs]
  const vi = patch.vi.trim().slice(0, 120)
  const difficulty = patch.difficulty
  return packs.map((pack) => {
    const idx = pack.words.findIndex((word) => word.id === wordId)
    if (idx < 0) return pack
    return {
      ...pack,
      words: pack.words.map((word) =>
        word.id === wordId ? { ...word, text, vi, difficulty } : word,
      ),
      updatedAt: now,
    }
  })
}

export function deleteWordFromPacks(
  packs: readonly GlobalWordPack[],
  wordId: string,
  now: number = Date.now(),
): GlobalWordPack[] {
  return packs.map((pack) => {
    if (!pack.words.some((word) => word.id === wordId)) return pack
    return {
      ...pack,
      words: pack.words.filter((word) => word.id !== wordId),
      updatedAt: now,
    }
  })
}

export function importWordsToCategoryInPacks(
  packs: readonly GlobalWordPack[],
  packId: string,
  incoming: readonly ParsedWordInput[],
  now: number = Date.now(),
): { packs: GlobalWordPack[]; added: number; skipped: number } {
  const targetPack = packs.find((pack) => pack.id === packId)
  const existingTexts = new Set(
    (targetPack?.words ?? []).map((word) => word.text.trim().toLowerCase()),
  )
  const newWords: WordCard[] = []
  let skipped = 0
  for (const item of incoming) {
    const key = item.text.trim().toLowerCase()
    if (!key || existingTexts.has(key)) {
      skipped += 1
      continue
    }
    existingTexts.add(key)
    newWords.push({
      id: `custom-${crypto.randomUUID()}`,
      text: item.text.trim().slice(0, 100),
      vi: item.vi.trim().slice(0, 120),
      packId,
      difficulty: item.difficulty,
    })
  }
  if (newWords.length === 0) {
    return { packs: [...packs], added: 0, skipped }
  }
  return {
    packs: packs.map((pack) =>
      pack.id === packId
        ? { ...pack, words: [...pack.words, ...newWords], updatedAt: now }
        : pack,
    ),
    added: newWords.length,
    skipped,
  }
}

export function importCategoriesToPacks(
  packs: readonly GlobalWordPack[],
  categories: readonly ParsedCategoryInput[],
  now: number = Date.now(),
): {
  packs: GlobalWordPack[]
  createdPackIds: string[]
  updatedPackIds: string[]
  addedWords: number
  skippedWords: number
} {
  let nextPacks = [...packs]
  const createdPackIds: string[] = []
  const updatedPackIds: string[] = []
  let totalAdded = 0
  let totalSkipped = 0

  for (const category of categories) {
    const matchById = category.id
      ? nextPacks.find((pack) => pack.id === category.id)
      : undefined
    const matchByName = nextPacks.find(
      (pack) => pack.name.trim().toLowerCase() === category.name.trim().toLowerCase(),
    )
    const existing = matchById ?? matchByName

    let targetPackId: string
    if (existing) {
      targetPackId = existing.id
      if (!updatedPackIds.includes(targetPackId) && !createdPackIds.includes(targetPackId)) {
        updatedPackIds.push(targetPackId)
      }
    } else {
      const existingIds = new Set(nextPacks.map((pack) => pack.id))
      targetPackId = makeUniquePackId(category.name, existingIds, category.id)
      const maxOrder = nextPacks.reduce((max, pack) => Math.max(max, pack.order), -1)
      const created: GlobalWordPack = {
        id: targetPackId,
        name: category.name.trim().slice(0, 40),
        emoji: category.emoji.trim().slice(0, 8) || '✨',
        description: category.description.trim().slice(0, 80) || 'Custom category',
        isCustom: true,
        order: maxOrder + 1,
        words: [],
        updatedAt: now,
      }
      nextPacks = [...nextPacks, created]
      createdPackIds.push(targetPackId)
    }

    const result = importWordsToCategoryInPacks(nextPacks, targetPackId, category.words, now)
    nextPacks = result.packs
    totalAdded += result.added
    totalSkipped += result.skipped
  }

  return {
    packs: nextPacks,
    createdPackIds,
    updatedPackIds,
    addedWords: totalAdded,
    skippedWords: totalSkipped,
  }
}

export function resetPackInPacks(
  packs: readonly GlobalWordPack[],
  basePacks: readonly WordPack[],
  packId: string,
  now: number = Date.now(),
): GlobalWordPack[] {
  const base = basePacks.find((entry) => entry.id === packId)
  if (!base) return [...packs]
  const baseOrder = basePacks.findIndex((entry) => entry.id === packId)
  return packs.map((pack) =>
    pack.id === packId
      ? {
          id: base.id,
          name: base.name,
          emoji: base.emoji,
          description: base.description,
          isCustom: false,
          order: baseOrder >= 0 ? baseOrder : pack.order,
          words: base.words.map((word) => ({ ...word })),
          updatedAt: now,
        }
      : pack,
  )
}
