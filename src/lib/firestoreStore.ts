import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import type {
  BrowserProfileDoc,
  GameHistoryEntry,
  GameType,
  GlobalPackDoc,
  InProgressAlphabetDoc,
  InProgressCharadesDoc,
  InProgressGiftsDoc,
  TeamDoc,
  WordLibraryDoc,
} from '../types/storage.ts'
import { db } from './firebase.ts'
import {
  parseBrowserProfileDoc,
  parseGlobalPackDoc,
  parseHistoryEntry,
  parseTeamDoc,
  parseWordLibraryDoc,
} from './gameStoreModel.ts'

const TEAMS_COLLECTION = 'teams'
const BROWSERS_COLLECTION = 'browsers'
const WORD_LIBRARY_COLLECTION = 'wordLibrary'
const WORD_LIBRARY_DOC_ID = 'default'
const IN_PROGRESS_SUBCOLLECTION = 'inProgressGames'
const HISTORY_SUBCOLLECTION = 'history'
const HISTORY_LIMIT = 50

export function subscribeTeamDoc(
  teamId: string,
  onData: (docData: TeamDoc | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, TEAMS_COLLECTION, teamId)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseTeamDoc(snapshot.data()))
    },
    (error) => onError(error),
  )
}

export async function writeTeamDoc(data: TeamDoc): Promise<void> {
  const ref = doc(db, TEAMS_COLLECTION, data.id)
  await setDoc(ref, data)
}

export async function deleteTeamDoc(teamId: string): Promise<void> {
  const ref = doc(db, TEAMS_COLLECTION, teamId)
  await deleteDoc(ref)
}

export function subscribeBrowserProfileDoc(
  browserId: string,
  onData: (docData: BrowserProfileDoc | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, BROWSERS_COLLECTION, browserId)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseBrowserProfileDoc(snapshot.data()))
    },
    (error) => onError(error),
  )
}

export async function writeBrowserProfileDoc(
  browserId: string,
  data: BrowserProfileDoc,
): Promise<void> {
  const ref = doc(db, BROWSERS_COLLECTION, browserId)
  await setDoc(ref, data)
}

export interface WordLibrarySnapshot {
  packs: GlobalPackDoc[]
  legacyDoc: WordLibraryDoc | null
}

export function subscribeWordLibraryPacks(
  onData: (snapshot: WordLibrarySnapshot) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const ref = collection(db, WORD_LIBRARY_COLLECTION)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      const packs: GlobalPackDoc[] = []
      let legacyDoc: WordLibraryDoc | null = null
      for (const item of snapshot.docs) {
        if (item.id === WORD_LIBRARY_DOC_ID) {
          legacyDoc = parseWordLibraryDoc(item.data())
          continue
        }
        const parsed = parseGlobalPackDoc(item.data(), item.id)
        if (parsed) packs.push(parsed)
      }
      onData({ packs, legacyDoc })
    },
    (error) => onError(error),
  )
}

export async function writeGlobalPackDoc(data: GlobalPackDoc): Promise<void> {
  const ref = doc(db, WORD_LIBRARY_COLLECTION, data.id)
  await setDoc(ref, data)
}

export async function deleteGlobalPackDoc(packId: string): Promise<void> {
  const ref = doc(db, WORD_LIBRARY_COLLECTION, packId)
  await deleteDoc(ref)
}

export async function deleteLegacyWordLibraryDoc(): Promise<void> {
  const ref = doc(db, WORD_LIBRARY_COLLECTION, WORD_LIBRARY_DOC_ID)
  await deleteDoc(ref)
}

export function subscribeInProgressDoc(
  browserId: string,
  gameType: GameType,
  onData: (raw: unknown | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, BROWSERS_COLLECTION, browserId, IN_PROGRESS_SUBCOLLECTION, gameType)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(snapshot.data())
    },
    (error) => onError(error),
  )
}

export async function writeInProgressDoc(
  browserId: string,
  gameType: GameType,
  data: InProgressCharadesDoc | InProgressAlphabetDoc | InProgressGiftsDoc,
): Promise<void> {
  const ref = doc(db, BROWSERS_COLLECTION, browserId, IN_PROGRESS_SUBCOLLECTION, gameType)
  await setDoc(ref, data)
}

export async function clearInProgressDoc(browserId: string, gameType: GameType): Promise<void> {
  const ref = doc(db, BROWSERS_COLLECTION, browserId, IN_PROGRESS_SUBCOLLECTION, gameType)
  await deleteDoc(ref)
}

export function subscribeHistory(
  browserId: string,
  onData: (entries: GameHistoryEntry[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, BROWSERS_COLLECTION, browserId, HISTORY_SUBCOLLECTION),
    orderBy('endedAt', 'desc'),
    limit(HISTORY_LIMIT),
  )
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      const entries: GameHistoryEntry[] = []
      for (const item of snapshot.docs) {
        const parsed = parseHistoryEntry({ ...item.data(), id: item.id })
        if (parsed) entries.push(parsed)
      }
      onData(entries)
    },
    (error) => onError(error),
  )
}

export async function saveHistoryEntry(
  browserId: string,
  entry: GameHistoryEntry,
): Promise<void> {
  const ref = doc(db, BROWSERS_COLLECTION, browserId, HISTORY_SUBCOLLECTION, entry.id)
  await setDoc(ref, entry)
}

export async function deleteHistoryEntry(browserId: string, id: string): Promise<void> {
  const ref = doc(db, BROWSERS_COLLECTION, browserId, HISTORY_SUBCOLLECTION, id)
  await deleteDoc(ref)
}
