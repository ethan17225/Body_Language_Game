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
  GameHistoryEntry,
  GameType,
  InProgressAlphabetDoc,
  InProgressCharadesDoc,
  InProgressGiftsDoc,
  TeamsDoc,
} from '../types/storage.ts'
import { db } from './firebase.ts'
import { parseHistoryEntry, parseTeamsDoc } from './gameStoreModel.ts'

const TEAMS_COLLECTION = 'teams'
const TEAMS_DOC_ID = 'default'
const IN_PROGRESS_COLLECTION = 'inProgressGames'
const HISTORY_COLLECTION = 'history'
const HISTORY_LIMIT = 50

export function subscribeTeamsDoc(
  onData: (docData: TeamsDoc | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, TEAMS_COLLECTION, TEAMS_DOC_ID)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseTeamsDoc(snapshot.data()))
    },
    (error) => onError(error),
  )
}

export async function writeTeamsDoc(data: TeamsDoc): Promise<void> {
  const ref = doc(db, TEAMS_COLLECTION, TEAMS_DOC_ID)
  await setDoc(ref, data)
}

export function subscribeInProgressDoc(
  gameType: GameType,
  onData: (raw: unknown | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, IN_PROGRESS_COLLECTION, gameType)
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
  gameType: GameType,
  data: InProgressCharadesDoc | InProgressAlphabetDoc | InProgressGiftsDoc,
): Promise<void> {
  const ref = doc(db, IN_PROGRESS_COLLECTION, gameType)
  await setDoc(ref, data)
}

export async function clearInProgressDoc(gameType: GameType): Promise<void> {
  const ref = doc(db, IN_PROGRESS_COLLECTION, gameType)
  await deleteDoc(ref)
}

export function subscribeHistory(
  onData: (entries: GameHistoryEntry[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, HISTORY_COLLECTION),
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

export async function saveHistoryEntry(entry: GameHistoryEntry): Promise<void> {
  const ref = doc(db, HISTORY_COLLECTION, entry.id)
  await setDoc(ref, entry)
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const ref = doc(db, HISTORY_COLLECTION, id)
  await deleteDoc(ref)
}
