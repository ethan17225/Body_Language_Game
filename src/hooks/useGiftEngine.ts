import { useEffect, useReducer } from 'react'
import {
  loadLocalInProgressGifts,
  saveLocalInProgressGifts,
} from '../lib/gameStoreModel.ts'
import type { GiftAction, GiftGameState } from '../types/gifts.ts'
import {
  GIFT_SETUP_KEY,
  createGiftGame,
  loadGiftSaved,
  reduceGiftGame,
  toGiftSaved,
} from './giftEngine.ts'

export function useGiftEngine() {
  const [state, dispatch] = useReducer(
    (current: GiftGameState, action: GiftAction) =>
      reduceGiftGame(current, action, { rand: Math.random, now: () => Date.now() }),
    undefined,
    () => loadLocalInProgressGifts() ?? createGiftGame(loadGiftSaved()),
  )

  const saved = JSON.stringify(toGiftSaved(state))
  useEffect(() => {
    try {
      localStorage.setItem(GIFT_SETUP_KEY, saved)
    } catch {
      // Private mode should not stop the gift draw.
    }
  }, [saved])

  useEffect(() => {
    saveLocalInProgressGifts(state)
  }, [state])

  return { state, dispatch }
}
