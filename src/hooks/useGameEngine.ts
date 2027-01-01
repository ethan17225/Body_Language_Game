import { useEffect, useReducer, useRef } from 'react'
import { saveKnownTeams } from '../lib/browserStorage.ts'
import { saveLocalInProgressCharades } from '../lib/gameStoreModel.ts'
import type { Action, GameState, WordPack } from '../types/game.ts'
import { createGame, loadPartyTeams, loadSaved, reduce, STORAGE_KEY, toSaved } from './gameEngine.ts'

export function useGameEngine(
  initialPacks: readonly WordPack[],
  getPacks: () => readonly WordPack[],
) {
  const [state, dispatch] = useReducer(
    (current: GameState, action: Action) =>
      reduce(current, action, { packs: getPacks(), rand: Math.random }),
    initialPacks,
    (packs) => {
      const saved = loadSaved()
      return createGame(packs, {
        ...saved,
        teams: loadPartyTeams(),
      })
    },
  )
  const prevPhaseRef = useRef(state.phase)

  const snapshot = JSON.stringify(toSaved(state))
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, snapshot)
    } catch {
      // Private mode and a full disk should not stop the round.
    }
  }, [snapshot])

  const teamsSnapshot = JSON.stringify(
    state.teams.map(({ id, name, color, avatar }) =>
      avatar ? { id, name, color, avatar } : { id, name, color },
    ),
  )
  useEffect(() => {
    try {
      const parsed = JSON.parse(teamsSnapshot) as GameState['teams']
      saveKnownTeams(parsed)
    } catch {
      // Ignore storage quota or private mode failures.
    }
  }, [teamsSnapshot])

  useEffect(() => {
    const prevPhase = prevPhaseRef.current
    prevPhaseRef.current = state.phase
    if (state.phase !== 'SETUP' || prevPhase !== 'SETUP') {
      saveLocalInProgressCharades(state)
    }
  }, [state])

  return { state, dispatch }
}
