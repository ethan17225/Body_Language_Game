import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { WORD_PACKS } from '../data/packs.ts'
import {
  globalPackDocSignature,
  parseGlobalPackDoc,
  parseWordLibraryDoc,
  serializeGlobalPackDoc,
  serializeWordLibraryDoc,
  wordLibraryDocSignature,
} from './gameStoreModel.ts'
import {
  EMPTY_WORD_LIBRARY,
  addWordToLibrary,
  addWordToPacks,
  buildGlobalPacksFromLibrary,
  createCategoryInLibrary,
  createCategoryInPacks,
  createDefaultGlobalPacks,
  deleteCategoryInLibrary,
  deleteCategoryInPacks,
  deleteWordFromLibrary,
  deleteWordFromPacks,
  importCategoriesToLibrary,
  importCategoriesToPacks,
  importWordsToCategoryInLibrary,
  importWordsToCategoryInPacks,
  isPackModifiedFromDefaults,
  makeUniquePackId,
  mergeWithBaseGlobalPacks,
  parseCategoryWordsJson,
  parseHomeCategoriesJson,
  resetPackInLibrary,
  resetPackInPacks,
  resolveWordPacks,
  updateCategoryInLibrary,
  updateCategoryInPacks,
  updateWordInLibrary,
  updateWordInPacks,
} from './wordLibrary.ts'

describe('wordLibrary CRUD', () => {
  it('creates, updates, and deletes custom categories and words without mutating WORD_PACKS', () => {
    let lib = EMPTY_WORD_LIBRARY
    const created = createCategoryInLibrary(lib, WORD_PACKS, {
      name: 'Winter Sports',
      emoji: '⛷️',
      description: 'Snow & ice actions',
    })
    lib = created.library
    assert.equal(created.pack.name, 'Winter Sports')
    assert.equal(created.pack.isCustom, true)

    let packs = resolveWordPacks(WORD_PACKS, lib)
    assert.equal(packs.length, WORD_PACKS.length + 1)
    assert.equal(WORD_PACKS.length, 10)

    const added = addWordToLibrary(lib, created.pack.id, {
      text: 'Snowboarding',
      vi: 'Trượt ván tuyết',
      difficulty: 'medium',
    })
    lib = added.library
    packs = resolveWordPacks(WORD_PACKS, lib)
    assert.equal(packs.find((p) => p.id === created.pack.id)?.words.length, 1)

    lib = updateWordInLibrary(lib, added.word.id, {
      text: 'Freestyle Snowboarding',
      vi: 'Trượt ván biểu diễn',
      difficulty: 'hard',
    })
    packs = resolveWordPacks(WORD_PACKS, lib)
    const updatedWord = packs.find((p) => p.id === created.pack.id)?.words[0]
    assert.equal(updatedWord?.text, 'Freestyle Snowboarding')
    assert.equal(updatedWord?.difficulty, 'hard')

    lib = updateCategoryInLibrary(lib, created.pack.id, {
      name: 'Alpine Sports',
      emoji: '🏔️',
      description: 'Mountain fun',
    })
    packs = resolveWordPacks(WORD_PACKS, lib)
    assert.equal(packs.find((p) => p.id === created.pack.id)?.name, 'Alpine Sports')

    lib = deleteWordFromLibrary(lib, added.word.id)
    packs = resolveWordPacks(WORD_PACKS, lib)
    assert.equal(packs.find((p) => p.id === created.pack.id)?.words.length, 0)

    lib = deleteCategoryInLibrary(lib, created.pack.id)
    packs = resolveWordPacks(WORD_PACKS, lib)
    assert.equal(packs.length, WORD_PACKS.length)
  })

  it('edits and deletes built-in words and resets a built-in pack cleanly', () => {
    const firstWord = WORD_PACKS[0]!.words[0]!
    const secondWord = WORD_PACKS[0]!.words[1]!
    let lib = EMPTY_WORD_LIBRARY

    lib = updateWordInLibrary(lib, firstWord.id, {
      text: 'Sprint Fast',
      vi: 'Chạy nhanh',
      difficulty: 'hard',
    })
    lib = deleteWordFromLibrary(lib, secondWord.id)
    const added = addWordToLibrary(lib, WORD_PACKS[0]!.id, {
      text: 'Parkour',
      vi: 'Vượt chướng ngại vật',
      difficulty: 'hard',
    })
    lib = added.library

    let everyday = resolveWordPacks(WORD_PACKS, lib)[0]!
    assert.equal(everyday.words[0]?.text, 'Sprint Fast')
    assert.equal(everyday.words.some((w) => w.id === secondWord.id), false)
    assert.equal(everyday.words.some((w) => w.text === 'Parkour'), true)

    lib = resetPackInLibrary(lib, WORD_PACKS[0]!.id)
    everyday = resolveWordPacks(WORD_PACKS, lib)[0]!
    assert.equal(everyday.words.length, WORD_PACKS[0]!.words.length)
    assert.equal(everyday.words[0]?.text, firstWord.text)
  })
})

describe('wordLibrary JSON batch parsers and imports', () => {
  it('parses Structure 1 (category words) and deduplicates imports', () => {
    const parsed = parseCategoryWordsJson(
      JSON.stringify({
        words: [
          { text: 'Run', vi: 'Chạy', difficulty: 'easy' },
          { text: 'Ice Skating', vi: 'Trượt băng', difficulty: 'medium' },
          { text: 'ice skating', vi: 'Duplicate in same file', difficulty: 'hard' },
        ],
      }),
    )
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return

    const res = importWordsToCategoryInLibrary(
      EMPTY_WORD_LIBRARY,
      WORD_PACKS,
      'everyday',
      parsed.words,
    )
    assert.equal(res.added, 1)
    assert.equal(res.skipped, 2)
  })

  it('rejects Structure 2 inside category mode with helpful guidance', () => {
    const parsed = parseCategoryWordsJson(
      JSON.stringify({
        categories: [{ name: 'Food', words: [{ text: 'Pizza' }] }],
      }),
    )
    assert.equal(parsed.ok, false)
  })

  it('parses Structure 2 (home categories + words) and creates or merges categories', () => {
    const parsed = parseHomeCategoriesJson(
      JSON.stringify({
        categories: [
          {
            name: 'Holiday Drinks',
            emoji: '☕',
            description: 'Warm winter drinks',
            words: [
              { text: 'Eggnog', vi: 'Sữa trứng', difficulty: 'medium' },
              { text: 'Mulled Wine', vi: 'Rượu vang nóng', difficulty: 'hard' },
            ],
          },
          {
            name: 'Animals',
            words: [
              { text: 'Flamingo', vi: 'Hồng hạc', difficulty: 'easy' },
              { text: 'Narwhal', vi: 'Kỳ lân biển', difficulty: 'hard' },
            ],
          },
        ],
      }),
    )
    assert.equal(parsed.ok, true)
    if (!parsed.ok) return

    const res = importCategoriesToLibrary(EMPTY_WORD_LIBRARY, WORD_PACKS, parsed.categories)
    assert.equal(res.createdPackIds.length, 1)
    assert.deepEqual(res.updatedPackIds, ['animals'])
    assert.equal(res.addedWords, 3)
    assert.equal(res.skippedWords, 1)

    const packs = resolveWordPacks(WORD_PACKS, res.library)
    const created = packs.find((p) => p.id === res.createdPackIds[0])
    assert.equal(created?.name, 'Holiday Drinks')
    assert.equal(created?.emoji, '☕')
    assert.equal(created?.words.length, 2)
  })

  it('rejects words-only Structure 1 on home page upload', () => {
    const parsed = parseHomeCategoriesJson(
      JSON.stringify({
        words: [{ text: 'Snowman' }],
      }),
    )
    assert.equal(parsed.ok, false)
  })
})

describe('WordLibraryDoc wordLibrary round-trip', () => {
  it('round-trips wordLibrary in WordLibraryDoc with zero undefined values', () => {
    const imported = importCategoriesToLibrary(EMPTY_WORD_LIBRARY, WORD_PACKS, [
      {
        name: 'Board Games',
        emoji: '🎲',
        description: 'Tabletop classics',
        words: [{ text: 'Catan', vi: 'Cờ Catan', difficulty: 'medium' }],
      },
    ])

    const doc = serializeWordLibraryDoc(imported.library, 5000)
    const parsed = parseWordLibraryDoc(doc)
    assert.ok(parsed?.wordLibrary)
    assert.equal(parsed?.wordLibrary.customPacks[0]?.name, 'Board Games')
    assert.equal(wordLibraryDocSignature(doc), wordLibraryDocSignature(parsed!))
  })
})

describe('GlobalWordPack CRUD, migration, and GlobalPackDoc serialization', () => {
  it('manages built-in and custom packs directly, detects modifications, and resets defaults', () => {
    let packs = createDefaultGlobalPacks(WORD_PACKS)
    assert.equal(packs.length, WORD_PACKS.length)
    assert.equal(isPackModifiedFromDefaults(packs[0]!, WORD_PACKS), false)

    // Edit built-in word and add custom word
    const firstWord = packs[0]!.words[0]!
    packs = updateWordToPacksCheck(packs, firstWord.id)
    assert.equal(isPackModifiedFromDefaults(packs[0]!, WORD_PACKS), true)
    assert.equal(packs[0]!.words[0]?.text, 'Dash')
    assert.equal(packs[0]!.updatedAt, 1000)

    const added = addWordToPacks(
      packs,
      packs[0]!.id,
      { text: 'Somersault', vi: 'Nhào lộn', difficulty: 'hard' },
      2000,
    )
    packs = added.packs
    assert.equal(packs[0]!.words.some((w) => w.text === 'Somersault'), true)

    packs = resetPackInPacks(packs, WORD_PACKS, packs[0]!.id, 3000)
    assert.equal(isPackModifiedFromDefaults(packs[0]!, WORD_PACKS), false)
    assert.equal(packs[0]!.words.length, WORD_PACKS[0]!.words.length)

    // Create, update, import, delete custom category
    const created = createCategoryInPacks(
      packs,
      { name: 'Default', emoji: '❄️', description: 'Reserved slug test' },
      4000,
    )
    assert.notEqual(created.pack.id, 'default')
    packs = created.packs
    packs = updateCategoryInPacks(
      packs,
      created.pack.id,
      { name: 'Snow Day', emoji: '⛄', description: 'Winter fun' },
      5000,
    )
    assert.equal(packs.find((p) => p.id === created.pack.id)?.name, 'Snow Day')

    const wordImport = importWordsToCategoryInPacks(
      packs,
      created.pack.id,
      [
        { text: 'Sledding', vi: 'Trượt tuyết', difficulty: 'easy' },
        { text: 'Sledding', vi: 'Duplicate', difficulty: 'easy' },
      ],
      6000,
    )
    assert.equal(wordImport.added, 1)
    assert.equal(wordImport.skipped, 1)
    packs = deleteWordFromPacks(wordImport.packs, wordImport.packs.at(-1)!.words[0]!.id, 7000)
    assert.equal(packs.find((p) => p.id === created.pack.id)?.words.length, 0)

    packs = deleteCategoryInPacks(packs, created.pack.id)
    assert.equal(packs.length, WORD_PACKS.length)
  })

  it('migrates legacy WordLibraryData and round-trips GlobalPackDoc', () => {
    let lib = EMPTY_WORD_LIBRARY
    const created = createCategoryInLibrary(lib, WORD_PACKS, {
      name: 'Party Snacks',
      emoji: '🍿',
      description: 'Yum',
    })
    lib = addWordToLibrary(created.library, created.pack.id, {
      text: 'Popcorn',
      vi: 'Bỏng ngô',
      difficulty: 'easy',
    }).library
    lib = addWordToLibrary(lib, 'animals', {
      text: 'Capybara',
      vi: 'Chuột lang nước',
      difficulty: 'medium',
    }).library

    const migrated = buildGlobalPacksFromLibrary(WORD_PACKS, lib, 9000)
    const animals = migrated.find((p) => p.id === 'animals')!
    const snacks = migrated.find((p) => p.id === created.pack.id)!
    assert.equal(animals.updatedAt, 9000)
    assert.equal(animals.words.some((w) => w.text === 'Capybara'), true)
    assert.equal(snacks.isCustom, true)
    assert.equal(snacks.words[0]?.text, 'Popcorn')

    const batch = importCategoriesToPacks(
      migrated,
      [
        {
          name: 'Party Snacks',
          emoji: '🍿',
          description: 'Yum',
          words: [
            { text: 'Popcorn', vi: 'Bỏng ngô', difficulty: 'easy' },
            { text: 'Nachos', vi: 'Bánh nachos', difficulty: 'easy' },
          ],
        },
      ],
      10000,
    )
    assert.equal(batch.addedWords, 1)
    assert.equal(batch.skippedWords, 1)

    const merged = mergeWithBaseGlobalPacks([snacks], WORD_PACKS)
    assert.equal(merged.length, WORD_PACKS.length + 1)

    const doc = serializeGlobalPackDoc(snacks, 9000)
    const parsed = parseGlobalPackDoc(doc)
    assert.ok(parsed)
    assert.equal(globalPackDocSignature(doc), globalPackDocSignature(parsed!))
    assert.equal(makeUniquePackId('default', new Set()), 'default-2')
  })
})

function updateWordToPacksCheck(
  packs: ReturnType<typeof createDefaultGlobalPacks>,
  wordId: string,
) {
  return updateWordInPacks(
    packs,
    wordId,
    { text: 'Dash', vi: 'Chạy nước rút', difficulty: 'medium' },
    1000,
  )
}
