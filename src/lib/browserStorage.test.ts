import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  BROWSER_ID_KEY,
  BROWSER_STORAGE_VERSION,
  BROWSER_STORAGE_VERSION_KEY,
  KNOWN_TEAMS_KEY,
  LEGACY_STORAGE_KEYS,
  ensureBrowserStorageInitialized,
  getBrowserId,
  loadKnownTeams,
  mergeRemoteTeamIntoKnownTeams,
  resolveOrderedKnownTeams,
  saveKnownTeams,
} from './browserStorage.ts'

class MemoryStorage implements Storage {
  private map = new Map<string, string>()

  get length(): number {
    return this.map.size
  }

  clear(): void {
    this.map.clear()
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value))
  }
}

describe('browserStorage', () => {
  it('cleans legacy v1 keys on upgrade and provisions unique browserId and starter teams', () => {
    const storage = new MemoryStorage()
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      storage.setItem(legacyKey, '{"stale":true}')
    }
    storage.setItem('gift-tree-setup-v1', '{"players":[]}')

    ensureBrowserStorageInitialized(storage, 1000)

    assert.equal(storage.getItem(BROWSER_STORAGE_VERSION_KEY), BROWSER_STORAGE_VERSION)
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      assert.equal(storage.getItem(legacyKey), null)
    }
    assert.equal(storage.getItem('gift-tree-setup-v1'), '{"players":[]}')

    const browserId = getBrowserId(storage)
    assert.ok(browserId.length > 0)

    const teams = loadKnownTeams(storage, 1000)
    assert.equal(teams.length, 2)
    assert.notEqual(teams[0]?.id, teams[1]?.id)
    assert.notEqual(teams[0]?.id, 'team-coral')
    assert.notEqual(teams[1]?.id, 'team-sky')
    assert.equal(teams[0]?.updatedAt, 1000)
    assert.equal(teams[1]?.updatedAt, 1000)
  })

  it('isolates two browsers with distinct browserIds and team IDs', () => {
    const browserA = new MemoryStorage()
    const browserB = new MemoryStorage()

    const idA = getBrowserId(browserA)
    const idB = getBrowserId(browserB)
    assert.notEqual(idA, idB)

    const teamsA = loadKnownTeams(browserA, 1000)
    const teamsB = loadKnownTeams(browserB, 1000)
    assert.notEqual(teamsA[0]?.id, teamsB[0]?.id)
    assert.notEqual(teamsA[1]?.id, teamsB[1]?.id)

    // Stranger B's team cannot merge into Browser A's known teams
    const mergedStranger = mergeRemoteTeamIntoKnownTeams(
      {
        id: teamsB[0]!.id,
        name: 'Stranger Team',
        color: '#FF0000',
        browserId: idB,
        updatedAt: 5000,
      },
      browserA,
    )
    assert.equal(mergedStranger, null)
    assert.equal(loadKnownTeams(browserA)[0]?.name, 'Crimson')
  })

  it('preserves updatedAt for unchanged teams and bumps only changed or added teams', () => {
    const storage = new MemoryStorage()
    const initial = loadKnownTeams(storage, 1000)
    const team0 = initial[0]!
    const team1 = initial[1]!

    const saved = saveKnownTeams(
      [
        { id: team0.id, name: 'Renamed', color: team0.color },
        { id: team1.id, name: team1.name, color: team1.color },
        { id: 'team-third', name: 'Gold', color: '#F5BD4B' },
      ],
      { now: 2500, storage },
    )

    assert.equal(saved.length, 3)
    assert.equal(saved[0]?.name, 'Renamed')
    assert.equal(saved[0]?.updatedAt, 2500)
    assert.equal(saved[1]?.updatedAt, 1000)
    assert.equal(saved[2]?.id, 'team-third')
    assert.equal(saved[2]?.updatedAt, 2500)
  })

  it('merges newer remote known teams and ignores stale remote updates', () => {
    const storage = new MemoryStorage()
    const initial = loadKnownTeams(storage, 2000)
    const target = initial[0]!
    const browserId = storage.getItem(BROWSER_ID_KEY)!

    const stale = mergeRemoteTeamIntoKnownTeams(
      {
        id: target.id,
        name: 'Stale Name',
        color: target.color,
        browserId,
        updatedAt: 2000,
      },
      storage,
    )
    assert.equal(stale, null)

    const fresh = mergeRemoteTeamIntoKnownTeams(
      {
        id: target.id,
        name: 'Fresh Name',
        color: '#312E81',
        avatar: 'preset:fox',
        browserId,
        updatedAt: 3000,
      },
      storage,
    )
    assert.ok(fresh)
    assert.equal(fresh[0]?.name, 'Fresh Name')
    assert.equal(fresh[0]?.color, '#312E81')
    assert.equal(fresh[0]?.avatar, 'preset:fox')
    assert.equal(fresh[0]?.updatedAt, 3000)
    assert.ok(storage.getItem(KNOWN_TEAMS_KEY))
  })

  it('resolves ordered known teams and rejects invalid subsets', () => {
    const storage = new MemoryStorage()
    const initial = loadKnownTeams(storage, 1000)
    const reversed = resolveOrderedKnownTeams([initial[1]!.id, initial[0]!.id], initial)
    assert.ok(reversed)
    assert.equal(reversed[0]?.id, initial[1]?.id)
    assert.equal(reversed[1]?.id, initial[0]?.id)

    const invalid = resolveOrderedKnownTeams([initial[0]!.id, 'unknown-id'], initial)
    assert.equal(invalid, null)
  })
})
