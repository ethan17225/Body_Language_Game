import { useEffect, useReducer } from 'react'
import { ALPHABET_WORDS } from '../data/alphabetWords.ts'
import {
  loadLocalInProgressAlphabet,
  saveLocalInProgressAlphabet,
} from '../lib/gameStoreModel.ts'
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
      loadLocalInProgressAlphabet(ALPHABET_WORDS) ??
      createAlphabet(
        ALPHABET_WORDS,
        loadAlphabetSaved(new Set(ALPHABET_WORDS.map((word) => word.id))),
        loadPartyTeams(),
      ),
  )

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
        }),
      )
    } catch {
      // Private mode should not stop the round.
    }
  }, [saved])

  useEffect(() => {
    saveLocalInProgressAlphabet(state)
  }, [state])

  return { state, dispatch }
}
