import { useEffect, useReducer, useRef } from 'react'
import { WORD_PACKS } from '../data/packs.ts'
import { saveLocalInProgressCharades } from '../lib/gameStoreModel.ts'
import type { Action, GameState } from '../types/game.ts'
import { createGame, loadSaved, reduce, STORAGE_KEY, toSaved } from './gameEngine.ts'

export function useGameEngine() {
  const [state, dispatch] = useReducer(
    (current: GameState, action: Action) =>
      reduce(current, action, { packs: WORD_PACKS, rand: Math.random }),
    WORD_PACKS,
    (packs) => createGame(packs, loadSaved()),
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

  useEffect(() => {
    const prevPhase = prevPhaseRef.current
    prevPhaseRef.current = state.phase
    if (state.phase !== 'SETUP' || prevPhase !== 'SETUP') {
      saveLocalInProgressCharades(state)
    }
  }, [state])

  return { state, dispatch }
}
