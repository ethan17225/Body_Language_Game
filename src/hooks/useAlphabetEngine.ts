import { useEffect, useReducer, useRef } from 'react'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import { saveLocalInProgressAlphabet } from '../lib/gameStoreModel.ts'
import type { AlphabetAction, AlphabetState } from '../types/alphabet.ts'
import {
  ALPHABET_SEEN_KEY,
  ALPHABET_SETTINGS_KEY,
  createAlphabet,
  loadAlphabetSaved,
  reduceAlphabet,
  toAlphabetSaved,
} from './alphabetEngine.ts'
import { loadPartyTeams } from './gameEngine.ts'

export function useAlphabetEngine() {
  const [state, dispatch] = useReducer(
    (current: AlphabetState, action: AlphabetAction) =>
      reduceAlphabet(current, action, { words: ALPHABET_WORDS, rand: Math.random }),
    undefined,
    () =>
      createAlphabet(
        ALPHABET_WORDS,
        loadAlphabetSaved(new Set(ALPHABET_WORDS.map((word) => word.id))),
        loadPartyTeams(),
      ),
  )
  const prevPhaseRef = useRef(state.phase)

  const saved = JSON.stringify(toAlphabetSaved(state))
  useEffect(() => {
    try {
      const parsed = JSON.parse(saved) as ReturnType<typeof toAlphabetSaved>
      localStorage.setItem(ALPHABET_SEEN_KEY, JSON.stringify(parsed.seenIds))
      localStorage.setItem(
        ALPHABET_SETTINGS_KEY,
        JSON.stringify({
          ladderLength: parsed.ladderLength,
          startMode: parsed.startMode,
          timerSeconds: parsed.timerSeconds,
          strictMode: parsed.strictMode,
          estimatedRounds: parsed.estimatedRounds,
          sideRequestsEnabled: parsed.sideRequestsEnabled,
        }),
      )
    } catch {
      // Private mode should not stop the round.
    }
  }, [saved])

  useEffect(() => {
    const prevPhase = prevPhaseRef.current
    prevPhaseRef.current = state.phase
    if (state.phase !== 'SETUP' || prevPhase !== 'SETUP') {
      saveLocalInProgressAlphabet(state)
    }
  }, [state])

  return { state, dispatch }
}
