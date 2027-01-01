import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { WORD_PACKS } from '../data/packs.ts'
import {
  addWordToLibrary,
  createCategoryInLibrary,
  deleteCategoryInLibrary,
  deleteWordFromLibrary,
  importCategoriesToLibrary,
  importWordsToCategoryInLibrary,
  loadLocalWordLibrary,
  normalizeWordLibrary,
  resetPackInLibrary,
  resolveWordPacks,
  saveLocalWordLibrary,
  updateCategoryInLibrary,
  updateWordInLibrary,
  type ParsedCategoryInput,
  type ParsedWordInput,
} from '../lib/wordLibrary.ts'
import type { Difficulty, WordCard, WordLibraryData, WordPack } from '../types/game.ts'

export interface WordLibraryActions {
  library: WordLibraryData
  packs: WordPack[]
  getPacks: () => readonly WordPack[]
  hydrateLibrary: (next: WordLibraryData) => void
  addCategory: (input: { name: string; emoji: string; description: string }) => WordPack
  updateCategory: (
    packId: string,
    patch: { name: string; emoji: string; description: string },
  ) => void
  deleteCategory: (packId: string) => void
  addWord: (
    packId: string,
    input: { text: string; vi: string; difficulty: Difficulty },
  ) => WordCard
  updateWord: (
    wordId: string,
    patch: { text: string; vi: string; difficulty: Difficulty },
  ) => void
  deleteWord: (wordId: string) => void
  importCategoryWords: (
    packId: string,
    words: readonly ParsedWordInput[],
  ) => { added: number; skipped: number }
  importCategoriesBatch: (categories: readonly ParsedCategoryInput[]) => {
    createdPackIds: string[]
    updatedPackIds: string[]
    addedWords: number
    skippedWords: number
  }
  resetPackDefaults: (packId: string) => void
}

export function useWordLibrary(): WordLibraryActions {
  const [library, setLibrary] = useState<WordLibraryData>(() => loadLocalWordLibrary())
  const libraryRef = useRef(library)
  const packs = useMemo(() => resolveWordPacks(WORD_PACKS, library), [library])
  const packsRef = useRef<readonly WordPack[]>(packs)

  useEffect(() => {
    libraryRef.current = library
    packsRef.current = packs
    saveLocalWordLibrary(library)
  }, [library, packs])

  const commitLibrary = useCallback((next: WordLibraryData) => {
    libraryRef.current = next
    packsRef.current = resolveWordPacks(WORD_PACKS, next)
    setLibrary(next)
  }, [])

  const hydrateLibrary = useCallback(
    (next: WordLibraryData) => {
      commitLibrary(normalizeWordLibrary(next))
    },
    [commitLibrary],
  )

  const addCategory = useCallback(
    (input: { name: string; emoji: string; description: string }) => {
      const result = createCategoryInLibrary(libraryRef.current, WORD_PACKS, input)
      commitLibrary(result.library)
      return result.pack
    },
    [commitLibrary],
  )

  const updateCategory = useCallback(
    (packId: string, patch: { name: string; emoji: string; description: string }) => {
      commitLibrary(updateCategoryInLibrary(libraryRef.current, packId, patch))
    },
    [commitLibrary],
  )

  const deleteCategory = useCallback(
    (packId: string) => {
      commitLibrary(deleteCategoryInLibrary(libraryRef.current, packId))
    },
    [commitLibrary],
  )

  const addWord = useCallback(
    (packId: string, input: { text: string; vi: string; difficulty: Difficulty }) => {
      const result = addWordToLibrary(libraryRef.current, packId, input)
      commitLibrary(result.library)
      return result.word
    },
    [commitLibrary],
  )

  const updateWord = useCallback(
    (wordId: string, patch: { text: string; vi: string; difficulty: Difficulty }) => {
      commitLibrary(updateWordInLibrary(libraryRef.current, wordId, patch))
    },
    [commitLibrary],
  )

  const deleteWord = useCallback(
    (wordId: string) => {
      commitLibrary(deleteWordFromLibrary(libraryRef.current, wordId))
    },
    [commitLibrary],
  )

  const importCategoryWords = useCallback(
    (packId: string, words: readonly ParsedWordInput[]) => {
      const result = importWordsToCategoryInLibrary(
        libraryRef.current,
        WORD_PACKS,
        packId,
        words,
      )
      commitLibrary(result.library)
      return { added: result.added, skipped: result.skipped }
    },
    [commitLibrary],
  )

  const importCategoriesBatch = useCallback(
    (categories: readonly ParsedCategoryInput[]) => {
      const result = importCategoriesToLibrary(libraryRef.current, WORD_PACKS, categories)
      commitLibrary(result.library)
      return {
        createdPackIds: result.createdPackIds,
        updatedPackIds: result.updatedPackIds,
        addedWords: result.addedWords,
        skippedWords: result.skippedWords,
      }
    },
    [commitLibrary],
  )

  const resetPackDefaults = useCallback(
    (packId: string) => {
      commitLibrary(resetPackInLibrary(libraryRef.current, packId))
    },
    [commitLibrary],
  )

  const getPacks = useCallback(() => packsRef.current, [])

  return {
    library,
    packs,
    getPacks,
    hydrateLibrary,
    addCategory,
    updateCategory,
    deleteCategory,
    addWord,
    updateWord,
    deleteWord,
    importCategoryWords,
    importCategoriesBatch,
    resetPackDefaults,
  }
}
