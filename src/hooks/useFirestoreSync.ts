import { useCallback, useEffect, useRef, useState } from 'react'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import { WORD_PACKS } from '../data/packs.ts'
import {
  clearInProgressDoc,
  deleteHistoryEntry,
  saveHistoryEntry,
  subscribeHistory,
  subscribeInProgressDoc,
  subscribeTeamsDoc,
  writeInProgressDoc,
  writeTeamsDoc,
} from '../lib/firestoreStore.ts'
import {
  hydrateAlphabetInProgress,
  hydrateCharadesInProgress,
  hydrateGiftInProgress,
  inProgressAlphabetSignature,
  inProgressCharadesSignature,
  inProgressGiftSignature,
  loadLocalHistory,
  saveLocalHistory,
  serializeAlphabetInProgress,
  serializeCharadesInProgress,
  serializeGiftInProgress,
  serializeTeamsDoc,
  teamsDocSignature,
} from '../lib/gameStoreModel.ts'
import type { AlphabetAction, AlphabetState } from '../types/alphabet.ts'
import type { Action, GameState } from '../types/game.ts'
import type { GiftAction, GiftGameState } from '../types/gifts.ts'
import type { GameHistoryEntry, GameType, SyncStatus, TeamsDoc } from '../types/storage.ts'
import { reduceAlphabet } from './alphabetEngine.ts'
import { reduce } from './gameEngine.ts'

const TEAMS_DEBOUNCE_MS = 400
const IN_PROGRESS_DEBOUNCE_MS = 250

function formatFirestoreError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message
    if (message.includes('permission-denied') || message.toLowerCase().includes('permissions')) {
      return 'Firestore denied access. Update your Firestore security rules to allow read/write.'
    }
    return message
  }
  return 'Unable to reach Firestore.'
}

export function useFirestoreSync({
  charades,
  charadesDispatch,
  alphabet,
  alphabetDispatch,
  gifts,
  giftsDispatch,
}: {
  charades: GameState
  charadesDispatch: (action: Action) => void
  alphabet: AlphabetState
  alphabetDispatch: (action: AlphabetAction) => void
  gifts: GiftGameState
  giftsDispatch: (action: GiftAction) => void
}) {
  const [history, setHistory] = useState<GameHistoryEntry[]>(() => loadLocalHistory())
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [initialActiveInProgressTab, setInitialActiveInProgressTab] = useState<GameType | null>(
    () => {
      if (charades.phase !== 'SETUP') return 'charades'
      if (alphabet.phase !== 'SETUP') return 'alphabet'
      if (gifts.phase !== 'SETUP' && gifts.phase !== 'FINALE') return 'gifts'
      return null
    },
  )

  const charadesRef = useRef(charades)
  const alphabetRef = useRef(alphabet)
  const giftsRef = useRef(gifts)
  const charadesDispatchRef = useRef(charadesDispatch)
  const alphabetDispatchRef = useRef(alphabetDispatch)
  const giftsDispatchRef = useRef(giftsDispatch)
  useEffect(() => {
    charadesRef.current = charades
    alphabetRef.current = alphabet
    giftsRef.current = gifts
    charadesDispatchRef.current = charadesDispatch
    alphabetDispatchRef.current = alphabetDispatch
    giftsDispatchRef.current = giftsDispatch
  }, [charades, alphabet, gifts, charadesDispatch, alphabetDispatch, giftsDispatch])

  const teamsHydratedRef = useRef(false)
  const initialLocalTeamsSigRef = useRef<string | null>(null)
  if (initialLocalTeamsSigRef.current === null) {
    initialLocalTeamsSigRef.current = teamsDocSignature(serializeTeamsDoc(charades, alphabet))
  }
  const teamsEditAtRef = useRef(0)
  const inFlightTeamsWritesRef = useRef(0)
  const inProgressHydratedRef = useRef<Record<GameType, boolean>>({
    charades: false,
    alphabet: false,
    gifts: false,
  })
  const lastTeamsSigRef = useRef<string | null>(null)
  const lastRemoteTeamsSigRef = useRef<string | null>(null)
  const lastInProgressSigRef = useRef<Record<GameType, string | null>>({
    charades: null,
    alphabet: null,
    gifts: null,
  })

  const teamsTimerRef = useRef<number | null>(null)
  const pendingTeamsDocRef = useRef<{ doc: TeamsDoc; sig: string } | null>(null)

  const charadesTimerRef = useRef<number | null>(null)
  const pendingCharadesDocRef = useRef<{
    doc: NonNullable<ReturnType<typeof serializeCharadesInProgress>>
    sig: string
  } | null>(null)

  const alphabetTimerRef = useRef<number | null>(null)
  const pendingAlphabetDocRef = useRef<{
    doc: NonNullable<ReturnType<typeof serializeAlphabetInProgress>>
    sig: string
  } | null>(null)

  const giftsTimerRef = useRef<number | null>(null)
  const pendingGiftsDocRef = useRef<{
    doc: NonNullable<ReturnType<typeof serializeGiftInProgress>>
    sig: string
  } | null>(null)

  const resolvedCountRef = useRef({
    teams: false,
    charades: false,
    alphabet: false,
    gifts: false,
    history: false,
  })
  const hasSubErrorRef = useRef(false)

  const markResolved = useCallback((key: keyof typeof resolvedCountRef.current, error?: unknown) => {
    resolvedCountRef.current[key] = true
    if (error !== undefined) {
      hasSubErrorRef.current = true
      setSyncStatus('error')
      setSyncError(formatFirestoreError(error))
      return
    }
    const r = resolvedCountRef.current
    if (!hasSubErrorRef.current && r.teams && r.charades && r.alphabet && r.gifts && r.history) {
      setSyncStatus('synced')
      setSyncError(null)
    }
  }, [])

  const reportWriteError = useCallback((error: unknown) => {
    setSyncStatus('error')
    setSyncError(formatFirestoreError(error))
  }, [])

  const markWriteOk = useCallback(() => {
    if (!hasSubErrorRef.current) {
      const r = resolvedCountRef.current
      if (r.teams && r.charades && r.alphabet && r.gifts && r.history) {
        setSyncStatus('synced')
        setSyncError(null)
      }
    }
  }, [])

  const flushTeams = useCallback(() => {
    if (teamsTimerRef.current !== null) {
      window.clearTimeout(teamsTimerRef.current)
      teamsTimerRef.current = null
    }
    const pending = pendingTeamsDocRef.current
    if (!pending) return
    pendingTeamsDocRef.current = null
    lastTeamsSigRef.current = pending.sig
    lastRemoteTeamsSigRef.current = pending.sig
    inFlightTeamsWritesRef.current += 1
    void writeTeamsDoc(pending.doc)
      .then(markWriteOk)
      .catch(reportWriteError)
      .finally(() => {
        inFlightTeamsWritesRef.current = Math.max(0, inFlightTeamsWritesRef.current - 1)
      })
  }, [markWriteOk, reportWriteError])

  const flushCharades = useCallback(() => {
    if (charadesTimerRef.current !== null) {
      window.clearTimeout(charadesTimerRef.current)
      charadesTimerRef.current = null
    }
    const pending = pendingCharadesDocRef.current
    if (!pending) return
    pendingCharadesDocRef.current = null
    lastInProgressSigRef.current.charades = pending.sig
    void writeInProgressDoc('charades', pending.doc).then(markWriteOk).catch(reportWriteError)
  }, [markWriteOk, reportWriteError])

  const flushAlphabet = useCallback(() => {
    if (alphabetTimerRef.current !== null) {
      window.clearTimeout(alphabetTimerRef.current)
      alphabetTimerRef.current = null
    }
    const pending = pendingAlphabetDocRef.current
    if (!pending) return
    pendingAlphabetDocRef.current = null
    lastInProgressSigRef.current.alphabet = pending.sig
    void writeInProgressDoc('alphabet', pending.doc).then(markWriteOk).catch(reportWriteError)
  }, [markWriteOk, reportWriteError])

  const flushGifts = useCallback(() => {
    if (giftsTimerRef.current !== null) {
      window.clearTimeout(giftsTimerRef.current)
      giftsTimerRef.current = null
    }
    const pending = pendingGiftsDocRef.current
    if (!pending) return
    pendingGiftsDocRef.current = null
    lastInProgressSigRef.current.gifts = pending.sig
    void writeInProgressDoc('gifts', pending.doc).then(markWriteOk).catch(reportWriteError)
  }, [markWriteOk, reportWriteError])

  const flushAll = useCallback(() => {
    flushTeams()
    flushCharades()
    flushAlphabet()
    flushGifts()
  }, [flushAlphabet, flushCharades, flushGifts, flushTeams])

  useEffect(() => {
    const unsubTeams = subscribeTeamsDoc(
      (remote) => {
        const isFirst = !teamsHydratedRef.current
        teamsHydratedRef.current = true
        const hasLocalPending =
          pendingTeamsDocRef.current !== null || inFlightTeamsWritesRef.current > 0
        if (remote) {
          const sig = teamsDocSignature(remote)
          if (hasLocalPending) {
            if (isFirst && pendingTeamsDocRef.current !== null) {
              flushTeams()
            }
          } else if (remote.updatedAt < teamsEditAtRef.current) {
            // Ignore stale remote snapshot older than the last local edit.
          } else if (sig !== lastTeamsSigRef.current && sig !== lastRemoteTeamsSigRef.current) {
            const charadesAction: Action = {
              type: 'HYDRATE_SETUP',
              saved: {
                teams: remote.teams,
                muted: remote.muted,
                selectedPackIds: remote.charadesSettings.selectedPackIds,
                timerSeconds: remote.charadesSettings.timerSeconds,
                strictMode: remote.charadesSettings.strictMode,
                seenIds: remote.charadesSettings.seenIds,
              },
            }
            const alphabetAction: AlphabetAction = {
              type: 'HYDRATE_SETUP',
              teams: remote.teams,
              saved: {
                ladderLength: remote.alphabetSettings.ladderLength,
                startMode: remote.alphabetSettings.startMode,
                timerSeconds: remote.alphabetSettings.timerSeconds,
                strictMode: remote.alphabetSettings.strictMode,
                seenIds: remote.alphabetSettings.seenIds,
              },
            }
            const nextCharades = reduce(charadesRef.current, charadesAction, {
              packs: WORD_PACKS,
              rand: Math.random,
            })
            const nextAlphabet = reduceAlphabet(alphabetRef.current, alphabetAction, {
              words: ALPHABET_WORDS,
              rand: Math.random,
            })
            lastRemoteTeamsSigRef.current = sig
            lastTeamsSigRef.current = teamsDocSignature(
              serializeTeamsDoc(nextCharades, nextAlphabet),
            )
            teamsEditAtRef.current = remote.updatedAt
            charadesDispatchRef.current(charadesAction)
            alphabetDispatchRef.current(alphabetAction)
          }
        } else if (isFirst) {
          if (pendingTeamsDocRef.current !== null) {
            flushTeams()
          } else {
            const seed = serializeTeamsDoc(charadesRef.current, alphabetRef.current)
            const sig = teamsDocSignature(seed)
            lastTeamsSigRef.current = sig
            lastRemoteTeamsSigRef.current = sig
            inFlightTeamsWritesRef.current += 1
            void writeTeamsDoc(seed)
              .then(markWriteOk)
              .catch(reportWriteError)
              .finally(() => {
                inFlightTeamsWritesRef.current = Math.max(0, inFlightTeamsWritesRef.current - 1)
              })
          }
        }
        markResolved('teams')
      },
      (error) => {
        teamsHydratedRef.current = true
        markResolved('teams', error)
      },
    )

    const unsubCharades = subscribeInProgressDoc(
      'charades',
      (raw) => {
        const isFirst = !inProgressHydratedRef.current.charades
        inProgressHydratedRef.current.charades = true
        if (raw !== null) {
          const hydrated = hydrateCharadesInProgress(raw, WORD_PACKS, charadesRef.current.muted)
          if (hydrated) {
            const serialized = serializeCharadesInProgress(hydrated)
            if (serialized) {
              const sig = inProgressCharadesSignature(serialized)
              if (sig !== lastInProgressSigRef.current.charades) {
                lastInProgressSigRef.current.charades = sig
                charadesDispatchRef.current({ type: 'HYDRATE_IN_PROGRESS', state: hydrated })
                if (isFirst) {
                  setInitialActiveInProgressTab((prev) => prev ?? 'charades')
                }
              }
            }
          }
        } else if (isFirst) {
          const localDoc = serializeCharadesInProgress(charadesRef.current)
          if (localDoc) {
            const sig = inProgressCharadesSignature(localDoc)
            lastInProgressSigRef.current.charades = sig
            void writeInProgressDoc('charades', localDoc).then(markWriteOk).catch(reportWriteError)
          } else {
            lastInProgressSigRef.current.charades = null
          }
        } else {
          if (charadesTimerRef.current !== null) {
            window.clearTimeout(charadesTimerRef.current)
            charadesTimerRef.current = null
          }
          pendingCharadesDocRef.current = null
          lastInProgressSigRef.current.charades = null
          if (charadesRef.current.phase !== 'SETUP') {
            charadesDispatchRef.current({ type: 'END_GAME' })
          }
        }
        markResolved('charades')
      },
      (error) => {
        inProgressHydratedRef.current.charades = true
        markResolved('charades', error)
      },
    )

    const unsubAlphabet = subscribeInProgressDoc(
      'alphabet',
      (raw) => {
        const isFirst = !inProgressHydratedRef.current.alphabet
        inProgressHydratedRef.current.alphabet = true
        if (raw !== null) {
          const hydrated = hydrateAlphabetInProgress(raw, ALPHABET_WORDS)
          if (hydrated) {
            const serialized = serializeAlphabetInProgress(hydrated)
            if (serialized) {
              const sig = inProgressAlphabetSignature(serialized)
              if (sig !== lastInProgressSigRef.current.alphabet) {
                lastInProgressSigRef.current.alphabet = sig
                alphabetDispatchRef.current({ type: 'HYDRATE_IN_PROGRESS', state: hydrated })
                if (isFirst) {
                  setInitialActiveInProgressTab((prev) => prev ?? 'alphabet')
                }
              }
            }
          }
        } else if (isFirst) {
          const localDoc = serializeAlphabetInProgress(alphabetRef.current)
          if (localDoc) {
            const sig = inProgressAlphabetSignature(localDoc)
            lastInProgressSigRef.current.alphabet = sig
            void writeInProgressDoc('alphabet', localDoc).then(markWriteOk).catch(reportWriteError)
          } else {
            lastInProgressSigRef.current.alphabet = null
          }
        } else {
          if (alphabetTimerRef.current !== null) {
            window.clearTimeout(alphabetTimerRef.current)
            alphabetTimerRef.current = null
          }
          pendingAlphabetDocRef.current = null
          lastInProgressSigRef.current.alphabet = null
          if (alphabetRef.current.phase !== 'SETUP') {
            alphabetDispatchRef.current({ type: 'END_GAME' })
          }
        }
        markResolved('alphabet')
      },
      (error) => {
        inProgressHydratedRef.current.alphabet = true
        markResolved('alphabet', error)
      },
    )

    const unsubGifts = subscribeInProgressDoc(
      'gifts',
      (raw) => {
        const isFirst = !inProgressHydratedRef.current.gifts
        inProgressHydratedRef.current.gifts = true
        if (raw !== null) {
          const hydrated = hydrateGiftInProgress(raw)
          if (hydrated) {
            const serialized = serializeGiftInProgress(hydrated)
            if (serialized) {
              const sig = inProgressGiftSignature(serialized)
              if (sig !== lastInProgressSigRef.current.gifts) {
                lastInProgressSigRef.current.gifts = sig
                giftsDispatchRef.current({ type: 'HYDRATE_IN_PROGRESS', state: hydrated })
                if (isFirst && hydrated.phase !== 'FINALE') {
                  setInitialActiveInProgressTab((prev) => prev ?? 'gifts')
                }
              }
            }
          }
        } else if (isFirst) {
          const localDoc = serializeGiftInProgress(giftsRef.current)
          if (localDoc) {
            const sig = inProgressGiftSignature(localDoc)
            lastInProgressSigRef.current.gifts = sig
            void writeInProgressDoc('gifts', localDoc).then(markWriteOk).catch(reportWriteError)
          } else {
            lastInProgressSigRef.current.gifts = null
          }
        } else {
          if (giftsTimerRef.current !== null) {
            window.clearTimeout(giftsTimerRef.current)
            giftsTimerRef.current = null
          }
          pendingGiftsDocRef.current = null
          lastInProgressSigRef.current.gifts = null
          if (giftsRef.current.phase !== 'SETUP' && giftsRef.current.phase !== 'FINALE') {
            giftsDispatchRef.current({ type: 'END_GAME' })
          }
        }
        markResolved('gifts')
      },
      (error) => {
        inProgressHydratedRef.current.gifts = true
        markResolved('gifts', error)
      },
    )

    const unsubHistory = subscribeHistory(
      (entries) => {
        setHistory(entries)
        saveLocalHistory(entries)
        markResolved('history')
      },
      (error) => {
        markResolved('history', error)
      },
    )

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushAll()
    }
    window.addEventListener('pagehide', flushAll)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.removeEventListener('pagehide', flushAll)
      document.removeEventListener('visibilitychange', onVisibility)
      flushAll()
      unsubTeams()
      unsubCharades()
      unsubAlphabet()
      unsubGifts()
      unsubHistory()
    }
  }, [flushAll, flushTeams, markResolved, markWriteOk, reportWriteError])

  // Debounced teams/default write
  useEffect(() => {
    const nextDoc = serializeTeamsDoc(charades, alphabet)
    const sig = teamsDocSignature(nextDoc)
    if (!teamsHydratedRef.current) {
      if (sig === initialLocalTeamsSigRef.current) return
      teamsEditAtRef.current = nextDoc.updatedAt
      pendingTeamsDocRef.current = { doc: nextDoc, sig }
      return
    }
    if (sig === lastTeamsSigRef.current) return
    teamsEditAtRef.current = nextDoc.updatedAt
    pendingTeamsDocRef.current = { doc: nextDoc, sig }
    if (teamsTimerRef.current !== null) window.clearTimeout(teamsTimerRef.current)
    teamsTimerRef.current = window.setTimeout(flushTeams, TEAMS_DEBOUNCE_MS)
  }, [charades, alphabet, flushTeams])

  // Debounced inProgressGames/charades write
  useEffect(() => {
    if (!inProgressHydratedRef.current.charades) return
    const nextDoc = serializeCharadesInProgress(charades)
    if (!nextDoc) return
    const sig = inProgressCharadesSignature(nextDoc)
    if (sig === lastInProgressSigRef.current.charades) return
    pendingCharadesDocRef.current = { doc: nextDoc, sig }
    if (charadesTimerRef.current !== null) window.clearTimeout(charadesTimerRef.current)
    charadesTimerRef.current = window.setTimeout(flushCharades, IN_PROGRESS_DEBOUNCE_MS)
  }, [charades, flushCharades])

  // Debounced inProgressGames/alphabet write
  useEffect(() => {
    if (!inProgressHydratedRef.current.alphabet) return
    const nextDoc = serializeAlphabetInProgress(alphabet)
    if (!nextDoc) return
    const sig = inProgressAlphabetSignature(nextDoc)
    if (sig === lastInProgressSigRef.current.alphabet) return
    pendingAlphabetDocRef.current = { doc: nextDoc, sig }
    if (alphabetTimerRef.current !== null) window.clearTimeout(alphabetTimerRef.current)
    alphabetTimerRef.current = window.setTimeout(flushAlphabet, IN_PROGRESS_DEBOUNCE_MS)
  }, [alphabet, flushAlphabet])

  // Debounced inProgressGames/gifts write
  useEffect(() => {
    if (!inProgressHydratedRef.current.gifts) return
    const nextDoc = serializeGiftInProgress(gifts)
    if (!nextDoc) return
    const sig = inProgressGiftSignature(nextDoc)
    if (sig === lastInProgressSigRef.current.gifts) return
    pendingGiftsDocRef.current = { doc: nextDoc, sig }
    if (giftsTimerRef.current !== null) window.clearTimeout(giftsTimerRef.current)
    giftsTimerRef.current = window.setTimeout(flushGifts, IN_PROGRESS_DEBOUNCE_MS)
  }, [gifts, flushGifts])

  const recordHistory = useCallback(
    (entry: GameHistoryEntry) => {
      setHistory((prev) => {
        const next = [entry, ...prev.filter((item) => item.id !== entry.id)]
        saveLocalHistory(next)
        return next
      })
      void saveHistoryEntry(entry).then(markWriteOk).catch(reportWriteError)
    },
    [markWriteOk, reportWriteError],
  )

  const removeHistory = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id)
        saveLocalHistory(next)
        return next
      })
      void deleteHistoryEntry(id).then(markWriteOk).catch(reportWriteError)
    },
    [markWriteOk, reportWriteError],
  )

  const clearInProgress = useCallback(
    (gameType: GameType) => {
      if (gameType === 'charades') {
        if (charadesTimerRef.current !== null) {
          window.clearTimeout(charadesTimerRef.current)
          charadesTimerRef.current = null
        }
        pendingCharadesDocRef.current = null
      } else if (gameType === 'alphabet') {
        if (alphabetTimerRef.current !== null) {
          window.clearTimeout(alphabetTimerRef.current)
          alphabetTimerRef.current = null
        }
        pendingAlphabetDocRef.current = null
      } else {
        if (giftsTimerRef.current !== null) {
          window.clearTimeout(giftsTimerRef.current)
          giftsTimerRef.current = null
        }
        pendingGiftsDocRef.current = null
      }
      lastInProgressSigRef.current[gameType] = null
      void clearInProgressDoc(gameType).then(markWriteOk).catch(reportWriteError)
    },
    [markWriteOk, reportWriteError],
  )

  return {
    history,
    syncStatus,
    syncError,
    recordHistory,
    removeHistory,
    clearInProgress,
    initialActiveInProgressTab,
  }
}
