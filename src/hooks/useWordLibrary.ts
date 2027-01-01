import { useCallback, useEffect, useRef, useState } from 'react'
import { WORD_PACKS } from '../data/packs.ts'
import {
  addWordToPacks,
  createCategoryInPacks,
  deleteCategoryInPacks,
  deleteWordFromPacks,
  importCategoriesToPacks,
  importWordsToCategoryInPacks,
  isPackModifiedFromDefaults,
  loadLocalGlobalPacks,
  mergeWithBaseGlobalPacks,
  resetPackInPacks,
  saveLocalGlobalPacks,
  updateCategoryInPacks,
  updateWordInPacks,
  type ParsedCategoryInput,
  type ParsedWordInput,
} from '../lib/wordLibrary.ts'
import type { Difficulty, GlobalWordPack, WordCard, WordPack } from '../types/game.ts'

export interface WordLibraryActions {
  globalPacks: GlobalWordPack[]
  packs: WordPack[]
  getPacks: () => readonly WordPack[]
  hydrateGlobalPacks: (next: readonly GlobalWordPack[]) => void
  isPackModified: (packId: string) => boolean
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
  const [globalPacks, setGlobalPacks] = useState<GlobalWordPack[]>(() =>
    loadLocalGlobalPacks(WORD_PACKS),
  )
  const packsRef = useRef<GlobalWordPack[]>(globalPacks)

  useEffect(() => {
    packsRef.current = globalPacks
    saveLocalGlobalPacks(globalPacks, WORD_PACKS)
  }, [globalPacks])

  const commitPacks = useCallback((next: readonly GlobalWordPack[]) => {
    const normalized = mergeWithBaseGlobalPacks(next, WORD_PACKS)
    packsRef.current = normalized
    setGlobalPacks(normalized)
    return normalized
  }, [])

  const hydrateGlobalPacks = useCallback(
    (next: readonly GlobalWordPack[]) => {
      commitPacks(next)
    },
    [commitPacks],
  )

  const isPackModified = useCallback((packId: string) => {
    const pack = packsRef.current.find((entry) => entry.id === packId)
    if (!pack || pack.isCustom) return false
    return isPackModifiedFromDefaults(pack, WORD_PACKS)
  }, [])

  const addCategory = useCallback(
    (input: { name: string; emoji: string; description: string }) => {
      const result = createCategoryInPacks(packsRef.current, input, Date.now())
      commitPacks(result.packs)
      return result.pack
    },
    [commitPacks],
  )

  const updateCategory = useCallback(
    (packId: string, patch: { name: string; emoji: string; description: string }) => {
      commitPacks(updateCategoryInPacks(packsRef.current, packId, patch, Date.now()))
    },
    [commitPacks],
  )

  const deleteCategory = useCallback(
    (packId: string) => {
      commitPacks(deleteCategoryInPacks(packsRef.current, packId))
    },
    [commitPacks],
  )

  const addWord = useCallback(
    (packId: string, input: { text: string; vi: string; difficulty: Difficulty }) => {
      const result = addWordToPacks(packsRef.current, packId, input, Date.now())
      commitPacks(result.packs)
      return result.word
    },
    [commitPacks],
  )

  const updateWord = useCallback(
    (wordId: string, patch: { text: string; vi: string; difficulty: Difficulty }) => {
      commitPacks(updateWordInPacks(packsRef.current, wordId, patch, Date.now()))
    },
    [commitPacks],
  )

  const deleteWord = useCallback(
    (wordId: string) => {
      commitPacks(deleteWordFromPacks(packsRef.current, wordId, Date.now()))
    },
    [commitPacks],
  )

  const importCategoryWords = useCallback(
    (packId: string, words: readonly ParsedWordInput[]) => {
      const result = importWordsToCategoryInPacks(packsRef.current, packId, words, Date.now())
      commitPacks(result.packs)
      return { added: result.added, skipped: result.skipped }
    },
    [commitPacks],
  )

  const importCategoriesBatch = useCallback(
    (categories: readonly ParsedCategoryInput[]) => {
      const result = importCategoriesToPacks(packsRef.current, categories, Date.now())
      commitPacks(result.packs)
      return {
        createdPackIds: result.createdPackIds,
        updatedPackIds: result.updatedPackIds,
        addedWords: result.addedWords,
        skippedWords: result.skippedWords,
      }
    },
    [commitPacks],
  )

  const resetPackDefaults = useCallback(
    (packId: string) => {
      commitPacks(resetPackInPacks(packsRef.current, WORD_PACKS, packId, Date.now()))
    },
    [commitPacks],
  )

  const getPacks = useCallback(() => packsRef.current, [])

  return {
    globalPacks,
    packs: globalPacks,
    getPacks,
    hydrateGlobalPacks,
    isPackModified,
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
