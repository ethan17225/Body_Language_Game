function vibrate(pattern: number | number[], reduced: boolean): void {
  if (reduced) return
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    navigator.vibrate(pattern)
  } catch {
    // Ignore blocked or unsupported vibration calls.
  }
}

export const haptics = {
  tap: (reduced = false): void => vibrate(10, reduced),
  streakHit: (streak: number, reduced = false): void =>
    vibrate(
      streak >= 5
        ? [18, 22, 26, 22, 34]
        : streak >= 3
          ? [18, 26, 32]
          : [18, 30, 28],
      reduced,
    ),
  pass: (reduced = false): void => vibrate(24, reduced),
  foul: (reduced = false): void => vibrate([45, 30, 60], reduced),
  undo: (reduced = false): void => vibrate([12, 20, 12], reduced),
  countdownTick: (reduced = false): void => vibrate(18, reduced),
  countdownGo: (reduced = false): void => vibrate([22, 24, 38], reduced),
  urgentTick: (reduced = false): void => vibrate(14, reduced),
  buzzer: (reduced = false): void => vibrate([120, 40, 180], reduced),
  victory: (reduced = false): void => vibrate([35, 40, 35, 40, 90], reduced),
  betAccept: (reduced = false): void => vibrate([30, 25, 65], reduced),
  betLocked: (reduced = false): void => vibrate([20, 20, 20, 20, 50], reduced),
  betLose: (reduced = false): void => vibrate([70, 35, 90], reduced),
}
