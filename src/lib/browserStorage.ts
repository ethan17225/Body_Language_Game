import type { PartyTeam } from '../types/game.ts'
import type { TeamDoc } from '../types/storage.ts'
import { normalizeTeamAvatar } from './teamAvatars.ts'
import { DEFAULT_TEAM_COLORS, normalizeHexColor } from './teamTheme.ts'

export const BROWSER_STORAGE_VERSION_KEY = 'party-game-storage-version'
export const BROWSER_STORAGE_VERSION = '2'
export const BROWSER_ID_KEY = 'party-game-browser-id-v1'
export const KNOWN_TEAMS_KEY = 'party-game-known-teams-v1'

export const LEGACY_STORAGE_KEYS = [
  'act-guess-v1',
  'alphabet_seen_ids',
  'alphabet-dash-v1',
  'act-guess-in-progress-v1',
  'alphabet-dash-in-progress-v1',
  'gift-tree-in-progress-v1',
  'party-game-history-v1',
  'act-guess-word-library-v1',
] as const

export interface StoredTeamEntry extends PartyTeam {
  updatedAt: number
}

function getDefaultStorage(): Storage | undefined {
  return typeof localStorage !== 'undefined' ? localStorage : undefined
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function withOptionalAvatar<T extends { id: string; name: string; color: string }>(
  team: T,
  avatar: string | undefined,
): T & { avatar?: string } {
  return avatar ? { ...team, avatar } : team
}

export function createStarterTeams(now: number = Date.now()): StoredTeamEntry[] {
  return [
    {
      id: `team-${makeUuid()}`,
      name: 'Crimson',
      color: DEFAULT_TEAM_COLORS[0],
      updatedAt: now,
    },
    {
      id: `team-${makeUuid()}`,
      name: 'Glacier',
      color: DEFAULT_TEAM_COLORS[1],
      updatedAt: now,
    },
  ]
}

function parseStoredTeamEntries(raw: string | null): StoredTeamEntry[] | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const out: StoredTeamEntry[] = []
    const seen = new Set<string>()
    for (const [index, item] of parsed.entries()) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const record = item as Record<string, unknown>
      if (typeof record.id !== 'string' || record.id.length === 0 || seen.has(record.id)) {
        return null
      }
      if (typeof record.name !== 'string') return null
      seen.add(record.id)
      const color =
        normalizeHexColor(record.color) ??
        DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
      const avatar = normalizeTeamAvatar(record.avatar)
      const updatedAt =
        typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
          ? record.updatedAt
          : 0
      out.push(
        withOptionalAvatar(
          {
            id: record.id,
            name: record.name.slice(0, 24),
            color,
            updatedAt,
          },
          avatar,
        ),
      )
    }
    if (out.length < 2 || out.length > 4) return null
    return out
  } catch {
    return null
  }
}

function writeKnownTeamsRaw(entries: readonly StoredTeamEntry[], storage: Storage): void {
  try {
    storage.setItem(KNOWN_TEAMS_KEY, JSON.stringify(entries))
  } catch {
    // Ignore private mode or quota errors.
  }
}

/**
 * Ensures the browser has a v2 storage layout, removes legacy v1 keys on upgrade,
 * and provisions a unique browserId and 2 starter teams with unique IDs.
 */
export function ensureBrowserStorageInitialized(
  storage: Storage | undefined = getDefaultStorage(),
  now: number = Date.now(),
): void {
  if (!storage) return
  try {
    if (storage.getItem(BROWSER_STORAGE_VERSION_KEY) !== BROWSER_STORAGE_VERSION) {
      for (const key of LEGACY_STORAGE_KEYS) {
        storage.removeItem(key)
      }
      storage.setItem(BROWSER_STORAGE_VERSION_KEY, BROWSER_STORAGE_VERSION)
    }

    const existingId = storage.getItem(BROWSER_ID_KEY)
    if (!existingId || existingId.trim().length === 0) {
      storage.setItem(BROWSER_ID_KEY, makeUuid())
    }

    const existingTeams = parseStoredTeamEntries(storage.getItem(KNOWN_TEAMS_KEY))
    if (!existingTeams) {
      writeKnownTeamsRaw(createStarterTeams(now), storage)
    }
  } catch {
    // Ignore private mode or quota errors.
  }
}

export function getBrowserId(storage: Storage | undefined = getDefaultStorage()): string {
  if (!storage) return makeUuid()
  ensureBrowserStorageInitialized(storage)
  try {
    const id = storage.getItem(BROWSER_ID_KEY)
    if (id && id.trim().length > 0) return id
    const created = makeUuid()
    storage.setItem(BROWSER_ID_KEY, created)
    return created
  } catch {
    return makeUuid()
  }
}

export function loadKnownTeams(
  storage: Storage | undefined = getDefaultStorage(),
  now: number = Date.now(),
): StoredTeamEntry[] {
  if (!storage) return createStarterTeams(now)
  ensureBrowserStorageInitialized(storage, now)
  try {
    const parsed = parseStoredTeamEntries(storage.getItem(KNOWN_TEAMS_KEY))
    if (parsed) return parsed
    const starter = createStarterTeams(now)
    writeKnownTeamsRaw(starter, storage)
    return starter
  } catch {
    return createStarterTeams(now)
  }
}

export function saveKnownTeams(
  teams: readonly PartyTeam[],
  options?: { now?: number; storage?: Storage },
): StoredTeamEntry[] {
  const storage = options?.storage ?? getDefaultStorage()
  const now = options?.now ?? Date.now()
  if (storage) ensureBrowserStorageInitialized(storage, now)

  const previous = storage
    ? (parseStoredTeamEntries(storage.getItem(KNOWN_TEAMS_KEY)) ?? [])
    : []
  const prevById = new Map(previous.map((entry) => [entry.id, entry]))

  const nextEntries: StoredTeamEntry[] = []
  const seen = new Set<string>()
  for (const [index, team] of teams.entries()) {
    if (!team.id || seen.has(team.id)) continue
    seen.add(team.id)
    const color =
      normalizeHexColor(team.color) ??
      DEFAULT_TEAM_COLORS[index % DEFAULT_TEAM_COLORS.length]
    const avatar = normalizeTeamAvatar(team.avatar)
    const name = team.name.slice(0, 24)
    const prev = prevById.get(team.id)
    const unchanged =
      prev !== undefined &&
      prev.name === name &&
      prev.color === color &&
      prev.avatar === avatar
    nextEntries.push(
      withOptionalAvatar(
        {
          id: team.id,
          name,
          color,
          updatedAt: unchanged ? prev.updatedAt : now,
        },
        avatar,
      ),
    )
    if (nextEntries.length >= 4) break
  }

  if (nextEntries.length < 2) return previous
  if (storage) writeKnownTeamsRaw(nextEntries, storage)
  return nextEntries
}

export function toPartyTeams(entries: readonly StoredTeamEntry[]): PartyTeam[] {
  return entries.map(({ id, name, color, avatar }) =>
    withOptionalAvatar({ id, name, color }, normalizeTeamAvatar(avatar)),
  )
}

export function mergeRemoteTeamIntoKnownTeams(
  remote: TeamDoc,
  storage: Storage | undefined = getDefaultStorage(),
): StoredTeamEntry[] | null {
  if (!storage) return null
  ensureBrowserStorageInitialized(storage)
  const current = parseStoredTeamEntries(storage.getItem(KNOWN_TEAMS_KEY))
  if (!current) return null
  const idx = current.findIndex((entry) => entry.id === remote.id)
  if (idx < 0) return null
  const existing = current[idx]
  if (!existing || remote.updatedAt <= existing.updatedAt) return null

  const updated = current.map((entry) =>
    entry.id === remote.id
      ? withOptionalAvatar(
          {
            id: remote.id,
            name: remote.name.slice(0, 24),
            color: normalizeHexColor(remote.color) ?? entry.color,
            updatedAt: remote.updatedAt,
          },
          normalizeTeamAvatar(remote.avatar),
        )
      : entry,
  )
  writeKnownTeamsRaw(updated, storage)
  return updated
}

export function resolveOrderedKnownTeams(
  teamIds: readonly string[],
  known: readonly StoredTeamEntry[],
): PartyTeam[] | null {
  const byId = new Map(known.map((entry) => [entry.id, entry]))
  const ordered: PartyTeam[] = []
  const seen = new Set<string>()
  for (const id of teamIds) {
    if (seen.has(id)) continue
    const match = byId.get(id)
    if (!match) continue
    seen.add(id)
    ordered.push(withOptionalAvatar({ id: match.id, name: match.name, color: match.color }, match.avatar))
  }
  if (ordered.length < 2 || ordered.length > 4) return null
  return ordered
}
