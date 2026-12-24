import { useEffect } from 'react'

type ScreenLock = { release: () => Promise<void> }

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<ScreenLock> }
    }
    if (!nav.wakeLock) return

    let lock: ScreenLock | null = null
    let cancelled = false

    const acquire = () => {
      void nav.wakeLock
        ?.request('screen')
        .then((sentinel) => {
          if (cancelled) {
            void sentinel.release()
            return
          }
          lock = sentinel
        })
        .catch(() => {
          // Older browsers and low-power mode reject the lock. The turn still runs.
        })
    }

    acquire()
    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [active])
}
