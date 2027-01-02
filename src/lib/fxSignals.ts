/**
 * Lean zero-re-render signal bus for celebration particle FX.
 * Notifies CelebrationFxCanvas so it sleeps at 0% CPU when idle.
 */

export type RoundBurstKind =
  | 'CORRECT'
  | 'PASS'
  | 'FOUL'
  | 'SWEEP'
  | 'BET_ACCEPT'
  | 'BET_LOCKED'
  | 'BET_WIN'
  | 'BET_LOSE'

export interface RoundBurstSignal {
  kind: RoundBurstKind
  seq: number
  streak: number
  points: number
}

export interface ConfettiBurstSignal {
  triggerSeq: number
  colors: string[]
}

export const roundBurstRef: RoundBurstSignal = {
  kind: 'CORRECT',
  seq: 0,
  streak: 0,
  points: 1,
}

export const confettiBurstRef: ConfettiBurstSignal = {
  triggerSeq: 0,
  colors: [],
}

export const clearFxRef = {
  seq: 0,
}

const wakeListeners = new Set<() => void>()

export function subscribeFxWake(cb: () => void): () => void {
  wakeListeners.add(cb)
  return () => {
    wakeListeners.delete(cb)
  }
}

function notifyWake(): void {
  for (const listener of wakeListeners) {
    listener()
  }
}

export function triggerRoundBurst(
  kind: RoundBurstKind,
  streak = 0,
  points = 1,
): void {
  roundBurstRef.kind = kind
  roundBurstRef.streak = streak
  roundBurstRef.points = points
  roundBurstRef.seq += 1
  notifyWake()
}

export function triggerConfettiBurst(colors: string[] = []): void {
  confettiBurstRef.colors = colors
  confettiBurstRef.triggerSeq += 1
  notifyWake()
}

export function triggerClearFx(): void {
  clearFxRef.seq += 1
  notifyWake()
}
