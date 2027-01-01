import { useCallback, useEffect, useRef, useState } from 'react'
import type { Unsubscribe } from 'firebase/firestore'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import {
  KNOWN_TEAMS_KEY,
  getBrowserId,
  loadKnownTeams,
  mergeRemoteTeamIntoKnownTeams,
  resolveOrderedKnownTeams,
  toPartyTeams,
} from '../lib/browserStorage.ts'
import {
  clearInProgressDoc,
  deleteHistoryEntry,
  deleteTeamDoc,
  saveHistoryEntry,
  subscribeBrowserProfileDoc,
  subscribeHistory,
  subscribeInProgressDoc,
  subscribeTeamDoc,
  subscribeWordLibraryDoc,
  writeBrowserProfileDoc,
  writeInProgressDoc,
  writeTeamDoc,
  writeWordLibraryDoc,
} from '../lib/firestoreStore.ts'
import {
  browserProfileSignature,
  hydrateAlphabetInProgress,
  hydrateCharadesInProgress,
  hydrateGiftInProgress,
  inProgressAlphabetSignature,
  inProgressCharadesSignature,
  inProgressGiftSignature,
  loadLocalHistory,
  loadLocalInProgressAlphabet,
  loadLocalInProgressCharades,
  loadLocalInProgressGifts,
  saveLocalHistory,
  saveLocalInProgressAlphabet,
  saveLocalInProgressCharades,
  saveLocalInProgressGifts,
  serializeAlphabetInProgress,
  serializeBrowserProfileDoc,
  serializeCharadesInProgress,
  serializeGiftInProgress,
  serializeTeamDoc,
  serializeWordLibraryDoc,
  teamDocSignature,
  wordLibraryDocSignature,
} from '../lib/gameStoreModel.ts'
import { isWordLibraryEmpty, normalizeWordLibrary } from '../lib/wordLibrary.ts'
import type { AlphabetAction, AlphabetState } from '../types/alphabet.ts'
import type { Action, GameState, PartyTeam, WordLibraryData, WordPack } from '../types/game.ts'
import type { GiftAction, GiftGameState } from '../types/gifts.ts'
import type {
  BrowserProfileDoc,
  GameHistoryEntry,
  GameType,
  SyncStatus,
  TeamDoc,
  WordLibraryDoc,
} from '../types/storage.ts'

export interface PausedGames {
  charades: GameState | null
  alphabet: AlphabetState | null
  gifts: GiftGameState | null
}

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

function toPartyTeam(team: Pick<PartyTeam, 'id' | 'name' | 'color' | 'avatar'>): PartyTeam {
  return team.avatar
    ? { id: team.id, name: team.name, color: team.color, avatar: team.avatar }
    : { id: team.id, name: team.name, color: team.color }
}

export function useFirestoreSync({
  charades,
  charadesDispatch,
  alphabet,
  alphabetDispatch,
  gifts,
  giftsDispatch,
  packs,
  wordLibrary,
  onHydrateWordLibrary,
}: {
  charades: GameState
  charadesDispatch: (action: Action) => void
  alphabet: AlphabetState
  alphabetDispatch: (action: AlphabetAction) => void
  gifts: GiftGameState
  giftsDispatch: (action: GiftAction) => void
  packs: readonly WordPack[]
  wordLibrary: WordLibraryData
  onHydrateWordLibrary: (library: WordLibraryData) => void
}) {
  const [browserId] = useState<string>(() => getBrowserId())
  const [history, setHistory] = useState<GameHistoryEntry[]>(() => loadLocalHistory())
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [pausedGames, setPausedGames] = useState<PausedGames>(() => ({
    charades: loadLocalInProgressCharades(packs, charades.muted),
    alphabet: loadLocalInProgressAlphabet(ALPHABET_WORDS),
    gifts: loadLocalInProgressGifts(),
  }))

  const charadesRef = useRef(charades)
  const alphabetRef = useRef(alphabet)
  const giftsRef = useRef(gifts)
  const packsRef = useRef(packs)
  const wordLibraryRef = useRef(wordLibrary)
  const pausedGamesRef = useRef(pausedGames)
  const charadesDispatchRef = useRef(charadesDispatch)
  const alphabetDispatchRef = useRef(alphabetDispatch)
  const giftsDispatchRef = useRef(giftsDispatch)
  const onHydrateWordLibraryRef = useRef(onHydrateWordLibrary)
  useEffect(() => {
    charadesRef.current = charades
    alphabetRef.current = alphabet
    giftsRef.current = gifts
    packsRef.current = packs
    wordLibraryRef.current = wordLibrary
    pausedGamesRef.current = pausedGames
    charadesDispatchRef.current = charadesDispatch
    alphabetDispatchRef.current = alphabetDispatch
    giftsDispatchRef.current = giftsDispatch
    onHydrateWordLibraryRef.current = onHydrateWordLibrary
  }, [
    charades,
    alphabet,
    gifts,
    packs,
    wordLibrary,
    pausedGames,
    charadesDispatch,
    alphabetDispatch,
    giftsDispatch,
    onHydrateWordLibrary,
  ])

  useEffect(() => {
    if (charades.phase !== 'SETUP') {
      setPausedGames((prev) => (prev.charades ? { ...prev, charades: null } : prev))
    }
  }, [charades.phase])

  useEffect(() => {
    if (alphabet.phase !== 'SETUP') {
      setPausedGames((prev) => (prev.alphabet ? { ...prev, alphabet: null } : prev))
    }
  }, [alphabet.phase])

  useEffect(() => {
    if (gifts.phase !== 'SETUP' && gifts.phase !== 'FINALE') {
      setPausedGames((prev) => (prev.gifts ? { ...prev, gifts: null } : prev))
    }
  }, [gifts.phase])

  // Browser profile sync refs
  const profileHydratedRef = useRef(false)
  const initialLocalProfileSigRef = useRef<string | null>(null)
  if (initialLocalProfileSigRef.current === null) {
    initialLocalProfileSigRef.current = browserProfileSignature(
      serializeBrowserProfileDoc(charades, alphabet, 0),
    )
  }
  const profileEditAtRef = useRef(0)
  const inFlightProfileWritesRef = useRef(0)
  const lastProfileSigRef = useRef<string | null>(null)
  const lastRemoteProfileSigRef = useRef<string | null>(null)
  const profileTimerRef = useRef<number | null>(null)
  const pendingProfileDocRef = useRef<{ doc: BrowserProfileDoc; sig: string } | null>(null)

  // Shared word library sync refs
  const wordLibraryHydratedRef = useRef(false)
  const initialLocalWordLibrarySigRef = useRef<string | null>(null)
  if (initialLocalWordLibrarySigRef.current === null) {
    initialLocalWordLibrarySigRef.current = wordLibraryDocSignature(
      serializeWordLibraryDoc(wordLibrary, 0),
    )
  }
  const wordLibraryEditAtRef = useRef(0)
  const inFlightWordLibraryWritesRef = useRef(0)
  const lastWordLibrarySigRef = useRef<string | null>(null)
  const lastRemoteWordLibrarySigRef = useRef<string | null>(null)
  const wordLibraryTimerRef = useRef<number | null>(null)
  const pendingWordLibraryDocRef = useRef<{ doc: WordLibraryDoc; sig: string } | null>(null)

  // Per-team sync refs
  const teamSubsRef = useRef<Map<string, Unsubscribe>>(new Map())
  const teamHydratedSetRef = useRef<Set<string>>(new Set())
  const initialTeamSigsRef = useRef<Map<string, string> | null>(null)
  if (initialTeamSigsRef.current === null) {
    const map = new Map<string, string>()
    for (const team of charades.teams) {
      map.set(team.id, teamDocSignature(team))
    }
    initialTeamSigsRef.current = map
  }
  const teamEditAtRef = useRef<Map<string, number>>(new Map())
  const inFlightTeamWritesRef = useRef<Map<string, number>>(new Map())
  const lastTeamSigRef = useRef<Map<string, string>>(new Map())
  const lastRemoteTeamSigRef = useRef<Map<string, string>>(new Map())
  const teamTimersRef = useRef<Map<string, number>>(new Map())
  const pendingTeamDocsRef = useRef<Map<string, { doc: TeamDoc; sig: string }>>(new Map())
  const prevTeamIdsRef = useRef<string[]>(charades.teams.map((team) => team.id))
  const initialTeamIdsRef = useRef<string[]>(charades.teams.map((team) => team.id))
  const teamInitialResolvedRef = useRef<Set<string>>(new Set())

  // In-progress sync refs
  const inProgressHydratedRef = useRef<Record<GameType, boolean>>({
    charades: false,
    alphabet: false,
    gifts: false,
  })
  const lastInProgressSigRef = useRef<Record<GameType, string | null>>({
    charades: null,
    alphabet: null,
    gifts: null,
  })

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
    profile: false,
    teams: false,
    wordLibrary: false,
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
    if (
      !hasSubErrorRef.current &&
      r.profile &&
      r.teams &&
      r.wordLibrary &&
      r.charades &&
      r.alphabet &&
      r.gifts &&
      r.history
    ) {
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
      if (
        r.profile &&
        r.teams &&
        r.wordLibrary &&
        r.charades &&
        r.alphabet &&
        r.gifts &&
        r.history
      ) {
        setSyncStatus('synced')
        setSyncError(null)
      }
    }
  }, [])

  const flushProfile = useCallback(() => {
    if (profileTimerRef.current !== null) {
      window.clearTimeout(profileTimerRef.current)
      profileTimerRef.current = null
    }
    const pending = pendingProfileDocRef.current
    if (!pending) return
    pendingProfileDocRef.current = null
    lastProfileSigRef.current = pending.sig
    lastRemoteProfileSigRef.current = pending.sig
    inFlightProfileWritesRef.current += 1
    void writeBrowserProfileDoc(browserId, pending.doc)
      .then(markWriteOk)
      .catch(reportWriteError)
      .finally(() => {
        inFlightProfileWritesRef.current = Math.max(0, inFlightProfileWritesRef.current - 1)
      })
  }, [browserId, markWriteOk, reportWriteError])

  const flushWordLibrary = useCallback(() => {
    if (wordLibraryTimerRef.current !== null) {
      window.clearTimeout(wordLibraryTimerRef.current)
      wordLibraryTimerRef.current = null
    }
    const pending = pendingWordLibraryDocRef.current
    if (!pending) return
    pendingWordLibraryDocRef.current = null
    lastWordLibrarySigRef.current = pending.sig
    lastRemoteWordLibrarySigRef.current = pending.sig
    inFlightWordLibraryWritesRef.current += 1
    void writeWordLibraryDoc(pending.doc)
      .then(markWriteOk)
      .catch(reportWriteError)
      .finally(() => {
        inFlightWordLibraryWritesRef.current = Math.max(
          0,
          inFlightWordLibraryWritesRef.current - 1,
        )
      })
  }, [markWriteOk, reportWriteError])

  const flushTeam = useCallback(
    (teamId: string) => {
      const timer = teamTimersRef.current.get(teamId)
      if (timer !== undefined) {
        window.clearTimeout(timer)
        teamTimersRef.current.delete(teamId)
      }
      const pending = pendingTeamDocsRef.current.get(teamId)
      if (!pending) return
      pendingTeamDocsRef.current.delete(teamId)
      lastTeamSigRef.current.set(teamId, pending.sig)
      lastRemoteTeamSigRef.current.set(teamId, pending.sig)
      inFlightTeamWritesRef.current.set(
        teamId,
        (inFlightTeamWritesRef.current.get(teamId) ?? 0) + 1,
      )
      void writeTeamDoc(pending.doc)
        .then(markWriteOk)
        .catch(reportWriteError)
        .finally(() => {
          const nextCount = Math.max(0, (inFlightTeamWritesRef.current.get(teamId) ?? 1) - 1)
          if (nextCount === 0) inFlightTeamWritesRef.current.delete(teamId)
          else inFlightTeamWritesRef.current.set(teamId, nextCount)
        })
    },
    [markWriteOk, reportWriteError],
  )

  const flushAllTeams = useCallback(() => {
    for (const teamId of Array.from(pendingTeamDocsRef.current.keys())) {
      flushTeam(teamId)
    }
  }, [flushTeam])

  const flushCharades = useCallback(() => {
    if (charadesTimerRef.current !== null) {
      window.clearTimeout(charadesTimerRef.current)
      charadesTimerRef.current = null
    }
    const pending = pendingCharadesDocRef.current
    if (!pending) return
    pendingCharadesDocRef.current = null
    lastInProgressSigRef.current.charades = pending.sig
    void writeInProgressDoc(browserId, 'charades', pending.doc)
      .then(markWriteOk)
      .catch(reportWriteError)
  }, [browserId, markWriteOk, reportWriteError])

  const flushAlphabet = useCallback(() => {
    if (alphabetTimerRef.current !== null) {
      window.clearTimeout(alphabetTimerRef.current)
      alphabetTimerRef.current = null
    }
    const pending = pendingAlphabetDocRef.current
    if (!pending) return
    pendingAlphabetDocRef.current = null
    lastInProgressSigRef.current.alphabet = pending.sig
    void writeInProgressDoc(browserId, 'alphabet', pending.doc)
      .then(markWriteOk)
      .catch(reportWriteError)
  }, [browserId, markWriteOk, reportWriteError])

  const flushGifts = useCallback(() => {
    if (giftsTimerRef.current !== null) {
      window.clearTimeout(giftsTimerRef.current)
      giftsTimerRef.current = null
    }
    const pending = pendingGiftsDocRef.current
    if (!pending) return
    pendingGiftsDocRef.current = null
    lastInProgressSigRef.current.gifts = pending.sig
    void writeInProgressDoc(browserId, 'gifts', pending.doc)
      .then(markWriteOk)
      .catch(reportWriteError)
  }, [browserId, markWriteOk, reportWriteError])

  const flushAll = useCallback(() => {
    flushProfile()
    flushWordLibrary()
    flushAllTeams()
    flushCharades()
    flushAlphabet()
    flushGifts()
  }, [flushAllTeams, flushAlphabet, flushCharades, flushGifts, flushProfile, flushWordLibrary])

  useEffect(() => {
    const unsubProfile = subscribeBrowserProfileDoc(
      browserId,
      (remote) => {
        const isFirst = !profileHydratedRef.current
        profileHydratedRef.current = true
        const hasLocalPending =
          pendingProfileDocRef.current !== null || inFlightProfileWritesRef.current > 0
        if (remote) {
          const sig = browserProfileSignature(remote)
          if (hasLocalPending) {
            if (isFirst && pendingProfileDocRef.current !== null) {
              flushProfile()
            }
          } else if (remote.updatedAt < profileEditAtRef.current) {
            // Ignore stale remote snapshot older than the last local edit.
          } else if (
            sig !== lastProfileSigRef.current &&
            sig !== lastRemoteProfileSigRef.current
          ) {
            const knownEntries = loadKnownTeams()
            const ordered = resolveOrderedKnownTeams(remote.teamIds, knownEntries)
            const nextTeams =
              ordered ?? charadesRef.current.teams.map((team) => toPartyTeam(team))
            const charadesAction: Action = {
              type: 'HYDRATE_SETUP',
              saved: {
                teams: nextTeams,
                muted: remote.muted,
                selectedPackIds: remote.charadesSettings.selectedPackIds,
                timerSeconds: remote.charadesSettings.timerSeconds,
                strictMode: remote.charadesSettings.strictMode,
                seenIds: remote.charadesSettings.seenIds,
              },
            }
            const alphabetAction: AlphabetAction = {
              type: 'HYDRATE_SETUP',
              teams: nextTeams,
              saved: {
                ladderLength: remote.alphabetSettings.ladderLength,
                startMode: remote.alphabetSettings.startMode,
                timerSeconds: remote.alphabetSettings.timerSeconds,
                strictMode: remote.alphabetSettings.strictMode,
                seenIds: remote.alphabetSettings.seenIds,
              },
            }
            lastRemoteProfileSigRef.current = sig
            lastProfileSigRef.current = browserProfileSignature(
              serializeBrowserProfileDoc(
                {
                  ...charadesRef.current,
                  teams: nextTeams.map((t) => ({ ...t, score: 0 })),
                  muted: remote.muted,
                  selectedPackIds: remote.charadesSettings.selectedPackIds,
                  timerSeconds: remote.charadesSettings.timerSeconds,
                  strictMode: remote.charadesSettings.strictMode,
                  seenIds: remote.charadesSettings.seenIds,
                },
                {
                  ...alphabetRef.current,
                  ladderLength: remote.alphabetSettings.ladderLength,
                  startMode: remote.alphabetSettings.startMode,
                  timerSeconds: remote.alphabetSettings.timerSeconds,
                  strictMode: remote.alphabetSettings.strictMode,
                  seenIds: remote.alphabetSettings.seenIds,
                },
                remote.updatedAt,
              ),
            )
            profileEditAtRef.current = remote.updatedAt
            charadesDispatchRef.current(charadesAction)
            alphabetDispatchRef.current(alphabetAction)
          }
        } else if (isFirst) {
          if (pendingProfileDocRef.current !== null) {
            flushProfile()
          } else {
            const seed = serializeBrowserProfileDoc(
              charadesRef.current,
              alphabetRef.current,
              Date.now(),
            )
            const sig = browserProfileSignature(seed)
            lastProfileSigRef.current = sig
            lastRemoteProfileSigRef.current = sig
            inFlightProfileWritesRef.current += 1
            void writeBrowserProfileDoc(browserId, seed)
              .then(markWriteOk)
              .catch(reportWriteError)
              .finally(() => {
                inFlightProfileWritesRef.current = Math.max(0, inFlightProfileWritesRef.current - 1)
              })
          }
        }
        markResolved('profile')
      },
      (error) => {
        profileHydratedRef.current = true
        markResolved('profile', error)
      },
    )

    const unsubWordLibrary = subscribeWordLibraryDoc(
      (remote) => {
        const isFirst = !wordLibraryHydratedRef.current
        wordLibraryHydratedRef.current = true
        const hasLocalPending =
          pendingWordLibraryDocRef.current !== null || inFlightWordLibraryWritesRef.current > 0
        if (remote) {
          const sig = wordLibraryDocSignature(remote)
          if (hasLocalPending) {
            if (isFirst && pendingWordLibraryDocRef.current !== null) {
              flushWordLibrary()
            }
          } else if (remote.updatedAt < wordLibraryEditAtRef.current) {
            // Ignore stale remote word library snapshot.
          } else if (
            sig !== lastWordLibrarySigRef.current &&
            sig !== lastRemoteWordLibrarySigRef.current
          ) {
            const normalized = normalizeWordLibrary(remote.wordLibrary)
            const nextSig = wordLibraryDocSignature(serializeWordLibraryDoc(normalized, remote.updatedAt))
            lastRemoteWordLibrarySigRef.current = sig
            lastWordLibrarySigRef.current = nextSig
            wordLibraryEditAtRef.current = remote.updatedAt
            onHydrateWordLibraryRef.current(normalized)
          }
        } else if (isFirst) {
          if (pendingWordLibraryDocRef.current !== null) {
            flushWordLibrary()
          } else if (!isWordLibraryEmpty(wordLibraryRef.current)) {
            const seed = serializeWordLibraryDoc(wordLibraryRef.current, Date.now())
            const sig = wordLibraryDocSignature(seed)
            lastWordLibrarySigRef.current = sig
            lastRemoteWordLibrarySigRef.current = sig
            inFlightWordLibraryWritesRef.current += 1
            void writeWordLibraryDoc(seed)
              .then(markWriteOk)
              .catch(reportWriteError)
              .finally(() => {
                inFlightWordLibraryWritesRef.current = Math.max(
                  0,
                  inFlightWordLibraryWritesRef.current - 1,
                )
              })
          }
        }
        markResolved('wordLibrary')
      },
      (error) => {
        wordLibraryHydratedRef.current = true
        markResolved('wordLibrary', error)
      },
    )

    const unsubCharades = subscribeInProgressDoc(
      browserId,
      'charades',
      (raw) => {
        const isFirst = !inProgressHydratedRef.current.charades
        inProgressHydratedRef.current.charades = true
        if (raw !== null) {
          const hydrated = hydrateCharadesInProgress(
            raw,
            packsRef.current,
            charadesRef.current.muted,
          )
          if (hydrated) {
            const serialized = serializeCharadesInProgress(hydrated)
            if (serialized) {
              const sig = inProgressCharadesSignature(serialized)
              if (charadesRef.current.phase !== 'SETUP') {
                if (sig !== lastInProgressSigRef.current.charades) {
                  lastInProgressSigRef.current.charades = sig
                  charadesDispatchRef.current({ type: 'HYDRATE_IN_PROGRESS', state: hydrated })
                }
              } else if (sig !== lastInProgressSigRef.current.charades) {
                lastInProgressSigRef.current.charades = sig
                setPausedGames((prev) => ({ ...prev, charades: hydrated }))
                saveLocalInProgressCharades(hydrated)
              }
            }
          }
        } else if (isFirst) {
          const source =
            charadesRef.current.phase !== 'SETUP'
              ? charadesRef.current
              : pausedGamesRef.current.charades
          const localDoc = source ? serializeCharadesInProgress(source) : null
          if (localDoc) {
            const sig = inProgressCharadesSignature(localDoc)
            lastInProgressSigRef.current.charades = sig
            void writeInProgressDoc(browserId, 'charades', localDoc)
              .then(markWriteOk)
              .catch(reportWriteError)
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
          setPausedGames((prev) => (prev.charades ? { ...prev, charades: null } : prev))
          if (charadesRef.current.phase !== 'SETUP') {
            charadesDispatchRef.current({ type: 'END_GAME' })
          } else {
            saveLocalInProgressCharades(charadesRef.current)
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
      browserId,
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
              if (alphabetRef.current.phase !== 'SETUP') {
                if (sig !== lastInProgressSigRef.current.alphabet) {
                  lastInProgressSigRef.current.alphabet = sig
                  alphabetDispatchRef.current({ type: 'HYDRATE_IN_PROGRESS', state: hydrated })
                }
              } else if (sig !== lastInProgressSigRef.current.alphabet) {
                lastInProgressSigRef.current.alphabet = sig
                setPausedGames((prev) => ({ ...prev, alphabet: hydrated }))
                saveLocalInProgressAlphabet(hydrated)
              }
            }
          }
        } else if (isFirst) {
          const source =
            alphabetRef.current.phase !== 'SETUP'
              ? alphabetRef.current
              : pausedGamesRef.current.alphabet
          const localDoc = source ? serializeAlphabetInProgress(source) : null
          if (localDoc) {
            const sig = inProgressAlphabetSignature(localDoc)
            lastInProgressSigRef.current.alphabet = sig
            void writeInProgressDoc(browserId, 'alphabet', localDoc)
              .then(markWriteOk)
              .catch(reportWriteError)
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
          setPausedGames((prev) => (prev.alphabet ? { ...prev, alphabet: null } : prev))
          if (alphabetRef.current.phase !== 'SETUP') {
            alphabetDispatchRef.current({ type: 'END_GAME' })
          } else {
            saveLocalInProgressAlphabet(alphabetRef.current)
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
      browserId,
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
              const activeInMemory =
                giftsRef.current.phase !== 'SETUP' && giftsRef.current.phase !== 'FINALE'
              if (activeInMemory) {
                if (sig !== lastInProgressSigRef.current.gifts) {
                  lastInProgressSigRef.current.gifts = sig
                  giftsDispatchRef.current({ type: 'HYDRATE_IN_PROGRESS', state: hydrated })
                }
              } else if (sig !== lastInProgressSigRef.current.gifts) {
                lastInProgressSigRef.current.gifts = sig
                setPausedGames((prev) => ({
                  ...prev,
                  gifts: hydrated.phase !== 'FINALE' ? hydrated : null,
                }))
                saveLocalInProgressGifts(hydrated)
              }
            }
          }
        } else if (isFirst) {
          const activeInMemory =
            giftsRef.current.phase !== 'SETUP' && giftsRef.current.phase !== 'FINALE'
          const source = activeInMemory ? giftsRef.current : pausedGamesRef.current.gifts
          const localDoc = source ? serializeGiftInProgress(source) : null
          if (localDoc) {
            const sig = inProgressGiftSignature(localDoc)
            lastInProgressSigRef.current.gifts = sig
            void writeInProgressDoc(browserId, 'gifts', localDoc)
              .then(markWriteOk)
              .catch(reportWriteError)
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
          setPausedGames((prev) => (prev.gifts ? { ...prev, gifts: null } : prev))
          if (giftsRef.current.phase !== 'SETUP' && giftsRef.current.phase !== 'FINALE') {
            giftsDispatchRef.current({ type: 'END_GAME' })
          } else {
            saveLocalInProgressGifts(giftsRef.current)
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
      browserId,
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
    const onStorage = (event: StorageEvent) => {
      if (event.key !== KNOWN_TEAMS_KEY) return
      const teams = toPartyTeams(loadKnownTeams())
      charadesDispatchRef.current({ type: 'SYNC_TEAMS', teams })
      alphabetDispatchRef.current({ type: 'SYNC_TEAMS', teams })
    }
    window.addEventListener('pagehide', flushAll)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibility)

    const teamSubs = teamSubsRef.current
    const teamTimers = teamTimersRef.current

    return () => {
      window.removeEventListener('pagehide', flushAll)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibility)
      flushAll()
      unsubProfile()
      unsubWordLibrary()
      unsubCharades()
      unsubAlphabet()
      unsubGifts()
      unsubHistory()
      for (const unsub of teamSubs.values()) unsub()
      teamSubs.clear()
      for (const timer of teamTimers.values()) window.clearTimeout(timer)
      teamTimers.clear()
    }
  }, [browserId, flushAll, flushProfile, flushWordLibrary, markResolved, markWriteOk, reportWriteError])

  // Subscribe to known teams/{teamId}, delete removed teams, and debounce team writes
  useEffect(() => {
    const currentTeams = charades.teams
    const currentIds = currentTeams.map((team) => team.id)
    const currentIdSet = new Set(currentIds)

    // 1. Delete teams removed by this browser
    for (const oldId of prevTeamIdsRef.current) {
      if (currentIdSet.has(oldId)) continue
      const timer = teamTimersRef.current.get(oldId)
      if (timer !== undefined) {
        window.clearTimeout(timer)
        teamTimersRef.current.delete(oldId)
      }
      pendingTeamDocsRef.current.delete(oldId)
      lastTeamSigRef.current.delete(oldId)
      lastRemoteTeamSigRef.current.delete(oldId)
      teamEditAtRef.current.delete(oldId)
      teamHydratedSetRef.current.delete(oldId)
      teamInitialResolvedRef.current.add(oldId)
      teamSubsRef.current.get(oldId)?.()
      teamSubsRef.current.delete(oldId)
      void deleteTeamDoc(oldId).then(markWriteOk).catch(reportWriteError)
    }
    if (
      prevTeamIdsRef.current.length !== currentIds.length &&
      initialTeamIdsRef.current.every((id) => teamInitialResolvedRef.current.has(id))
    ) {
      markResolved('teams')
    }
    prevTeamIdsRef.current = currentIds

    const knownById = new Map(loadKnownTeams().map((entry) => [entry.id, entry]))

    // 2. Subscribe to any newly known teamId
    for (const team of currentTeams) {
      if (teamSubsRef.current.has(team.id)) continue
      const knownEntry = knownById.get(team.id)
      if (knownEntry && !teamEditAtRef.current.has(team.id)) {
        teamEditAtRef.current.set(team.id, knownEntry.updatedAt)
      }

      const unsub = subscribeTeamDoc(
        team.id,
        (remote) => {
          const isFirst = !teamHydratedSetRef.current.has(team.id)
          teamHydratedSetRef.current.add(team.id)

          const hasLocalPending =
            pendingTeamDocsRef.current.has(team.id) ||
            (inFlightTeamWritesRef.current.get(team.id) ?? 0) > 0
          const localTeam = charadesRef.current.teams.find((entry) => entry.id === team.id)
          const localUpdatedAt =
            teamEditAtRef.current.get(team.id) ??
            loadKnownTeams().find((entry) => entry.id === team.id)?.updatedAt ??
            0

          if (remote) {
            const sig = teamDocSignature(remote)
            if (hasLocalPending) {
              if (isFirst && pendingTeamDocsRef.current.has(team.id)) {
                flushTeam(team.id)
              }
            } else if (remote.updatedAt < localUpdatedAt && localTeam) {
              const localDoc = serializeTeamDoc(localTeam, browserId, localUpdatedAt)
              const localSig = teamDocSignature(localDoc)
              lastTeamSigRef.current.set(team.id, localSig)
              lastRemoteTeamSigRef.current.set(team.id, localSig)
              inFlightTeamWritesRef.current.set(
                team.id,
                (inFlightTeamWritesRef.current.get(team.id) ?? 0) + 1,
              )
              void writeTeamDoc(localDoc)
                .then(markWriteOk)
                .catch(reportWriteError)
                .finally(() => {
                  const nextCount = Math.max(
                    0,
                    (inFlightTeamWritesRef.current.get(team.id) ?? 1) - 1,
                  )
                  if (nextCount === 0) inFlightTeamWritesRef.current.delete(team.id)
                  else inFlightTeamWritesRef.current.set(team.id, nextCount)
                })
            } else if (
              remote.updatedAt > localUpdatedAt &&
              sig !== lastTeamSigRef.current.get(team.id) &&
              sig !== lastRemoteTeamSigRef.current.get(team.id)
            ) {
              lastRemoteTeamSigRef.current.set(team.id, sig)
              lastTeamSigRef.current.set(team.id, sig)
              teamEditAtRef.current.set(team.id, remote.updatedAt)
              const mergedKnown = mergeRemoteTeamIntoKnownTeams(remote)
              const nextPartyTeams = mergedKnown
                ? toPartyTeams(mergedKnown)
                : charadesRef.current.teams.map((entry) =>
                    entry.id === remote.id ? toPartyTeam(remote) : toPartyTeam(entry),
                  )
              charadesDispatchRef.current({ type: 'SYNC_TEAMS', teams: nextPartyTeams })
              alphabetDispatchRef.current({ type: 'SYNC_TEAMS', teams: nextPartyTeams })
            }
          } else if (isFirst) {
            if (pendingTeamDocsRef.current.has(team.id)) {
              flushTeam(team.id)
            } else if (localTeam) {
              const seedAt = localUpdatedAt || Date.now()
              const seed = serializeTeamDoc(localTeam, browserId, seedAt)
              const sig = teamDocSignature(seed)
              lastTeamSigRef.current.set(team.id, sig)
              lastRemoteTeamSigRef.current.set(team.id, sig)
              teamEditAtRef.current.set(team.id, seedAt)
              inFlightTeamWritesRef.current.set(
                team.id,
                (inFlightTeamWritesRef.current.get(team.id) ?? 0) + 1,
              )
              void writeTeamDoc(seed)
                .then(markWriteOk)
                .catch(reportWriteError)
                .finally(() => {
                  const nextCount = Math.max(
                    0,
                    (inFlightTeamWritesRef.current.get(team.id) ?? 1) - 1,
                  )
                  if (nextCount === 0) inFlightTeamWritesRef.current.delete(team.id)
                  else inFlightTeamWritesRef.current.set(team.id, nextCount)
                })
            }
          }

          teamInitialResolvedRef.current.add(team.id)
          if (initialTeamIdsRef.current.every((id) => teamInitialResolvedRef.current.has(id))) {
            markResolved('teams')
          }
        },
        (error) => {
          teamHydratedSetRef.current.add(team.id)
          teamInitialResolvedRef.current.add(team.id)
          markResolved('teams', error)
        },
      )
      teamSubsRef.current.set(team.id, unsub)
    }

    // 3. Queue debounced writes for locally created or edited teams
    for (const team of currentTeams) {
      const knownEntry = knownById.get(team.id)
      const updatedAt = knownEntry?.updatedAt ?? Date.now()
      const nextDoc = serializeTeamDoc(team, browserId, updatedAt)
      const sig = teamDocSignature(nextDoc)
      if (!teamHydratedSetRef.current.has(team.id)) {
        const initialSig = initialTeamSigsRef.current?.get(team.id)
        if (sig === initialSig) continue
        teamEditAtRef.current.set(team.id, updatedAt)
        pendingTeamDocsRef.current.set(team.id, { doc: nextDoc, sig })
        continue
      }
      if (sig === lastTeamSigRef.current.get(team.id)) continue
      teamEditAtRef.current.set(team.id, updatedAt)
      pendingTeamDocsRef.current.set(team.id, { doc: nextDoc, sig })
      const prevTimer = teamTimersRef.current.get(team.id)
      if (prevTimer !== undefined) window.clearTimeout(prevTimer)
      const timer = window.setTimeout(() => flushTeam(team.id), TEAMS_DEBOUNCE_MS)
      teamTimersRef.current.set(team.id, timer)
    }
  }, [browserId, charades.teams, flushTeam, markResolved, markWriteOk, reportWriteError])

  // Debounced browsers/{browserId} profile write
  useEffect(() => {
    const nextDoc = serializeBrowserProfileDoc(charades, alphabet, Date.now())
    const sig = browserProfileSignature(nextDoc)
    if (!profileHydratedRef.current) {
      if (sig === initialLocalProfileSigRef.current) return
      profileEditAtRef.current = nextDoc.updatedAt
      pendingProfileDocRef.current = { doc: nextDoc, sig }
      return
    }
    if (sig === lastProfileSigRef.current) return
    profileEditAtRef.current = nextDoc.updatedAt
    pendingProfileDocRef.current = { doc: nextDoc, sig }
    if (profileTimerRef.current !== null) window.clearTimeout(profileTimerRef.current)
    profileTimerRef.current = window.setTimeout(flushProfile, TEAMS_DEBOUNCE_MS)
  }, [charades, alphabet, flushProfile])

  // Debounced wordLibrary/default write
  useEffect(() => {
    const nextDoc = serializeWordLibraryDoc(wordLibrary, Date.now())
    const sig = wordLibraryDocSignature(nextDoc)
    if (!wordLibraryHydratedRef.current) {
      if (sig === initialLocalWordLibrarySigRef.current) return
      wordLibraryEditAtRef.current = nextDoc.updatedAt
      pendingWordLibraryDocRef.current = { doc: nextDoc, sig }
      return
    }
    if (sig === lastWordLibrarySigRef.current) return
    wordLibraryEditAtRef.current = nextDoc.updatedAt
    pendingWordLibraryDocRef.current = { doc: nextDoc, sig }
    if (wordLibraryTimerRef.current !== null) window.clearTimeout(wordLibraryTimerRef.current)
    wordLibraryTimerRef.current = window.setTimeout(flushWordLibrary, TEAMS_DEBOUNCE_MS)
  }, [wordLibrary, flushWordLibrary])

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
      void saveHistoryEntry(browserId, entry).then(markWriteOk).catch(reportWriteError)
    },
    [browserId, markWriteOk, reportWriteError],
  )

  const removeHistory = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id)
        saveLocalHistory(next)
        return next
      })
      void deleteHistoryEntry(browserId, id).then(markWriteOk).catch(reportWriteError)
    },
    [browserId, markWriteOk, reportWriteError],
  )

  const clearPausedGame = useCallback((gameType: GameType) => {
    setPausedGames((prev) => (prev[gameType] ? { ...prev, [gameType]: null } : prev))
  }, [])

  const clearInProgress = useCallback(
    (gameType: GameType) => {
      if (gameType === 'charades') {
        if (charadesTimerRef.current !== null) {
          window.clearTimeout(charadesTimerRef.current)
          charadesTimerRef.current = null
        }
        pendingCharadesDocRef.current = null
        if (charadesRef.current.phase === 'SETUP') {
          saveLocalInProgressCharades(charadesRef.current)
        }
      } else if (gameType === 'alphabet') {
        if (alphabetTimerRef.current !== null) {
          window.clearTimeout(alphabetTimerRef.current)
          alphabetTimerRef.current = null
        }
        pendingAlphabetDocRef.current = null
        if (alphabetRef.current.phase === 'SETUP') {
          saveLocalInProgressAlphabet(alphabetRef.current)
        }
      } else {
        if (giftsTimerRef.current !== null) {
          window.clearTimeout(giftsTimerRef.current)
          giftsTimerRef.current = null
        }
        pendingGiftsDocRef.current = null
        if (giftsRef.current.phase === 'SETUP' || giftsRef.current.phase === 'FINALE') {
          saveLocalInProgressGifts(giftsRef.current)
        }
      }
      lastInProgressSigRef.current[gameType] = null
      setPausedGames((prev) => (prev[gameType] ? { ...prev, [gameType]: null } : prev))
      void clearInProgressDoc(browserId, gameType).then(markWriteOk).catch(reportWriteError)
    },
    [browserId, markWriteOk, reportWriteError],
  )

  return {
    history,
    syncStatus,
    syncError,
    pausedGames,
    clearPausedGame,
    recordHistory,
    removeHistory,
    clearInProgress,
  }
}
