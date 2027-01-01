import { useEffect, useReducer, useRef } from 'react'
import { saveLocalInProgressGifts } from '../lib/gameStoreModel.ts'
import type { GiftAction, GiftGameState } from '../types/gifts.ts'
import {
  GIFT_SETUP_KEY,
  createGiftGame,
  loadGiftSaved,
  reduceGiftGame,
  toGiftSaved,
} from './giftEngine.ts'

function isGiftActive(phase: GiftGameState['phase']): boolean {
  return phase !== 'SETUP' && phase !== 'FINALE'
}

export function useGiftEngine() {
  const [state, dispatch] = useReducer(
    (current: GiftGameState, action: GiftAction) =>
      reduceGiftGame(current, action, { rand: Math.random, now: () => Date.now() }),
    undefined,
    () => createGiftGame(loadGiftSaved()),
  )
  const prevPhaseRef = useRef(state.phase)

  const saved = JSON.stringify(toGiftSaved(state))
  useEffect(() => {
    try {
      localStorage.setItem(GIFT_SETUP_KEY, saved)
    } catch {
      // Private mode should not stop the gift draw.
    }
  }, [saved])

  useEffect(() => {
    const prevPhase = prevPhaseRef.current
    prevPhaseRef.current = state.phase
    if (isGiftActive(state.phase) || isGiftActive(prevPhase)) {
      saveLocalInProgressGifts(state)
    }
  }, [state])

  return { state, dispatch }
}
