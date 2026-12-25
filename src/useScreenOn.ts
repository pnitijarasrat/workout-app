import { useEffect } from 'react'

const idleMs = 10 * 60_000

/** Keeps the screen on while active, until 10 minutes pass without a tap or a return to the app. */
export function useScreenOn(active: boolean) {
  useEffect(() => {
    if (!active) return
    let wanted = false
    let requesting = false
    let lock: WakeLockSentinel | null = null
    let idle: ReturnType<typeof setTimeout> | undefined

    const letGo = () => {
      wanted = false
      clearTimeout(idle)
      lock?.release().catch(() => {})
      lock = null
    }

    const hold = async () => {
      wanted = true
      clearTimeout(idle)
      idle = setTimeout(letGo, idleMs)
      if (requesting || (lock && !lock.released)) return
      requesting = true
      try {
        lock = await navigator.wakeLock.request('screen')
        if (!wanted) letGo()
      } catch {
        // Not supported, or refused, as on low battery. The next tap tries again.
      } finally {
        requesting = false
      }
    }

    // The phone drops the lock whenever the app is hidden.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void hold()
    }

    void hold()
    // Not pointerdown: after a restart, iOS refuses the lock until a tap is complete.
    document.addEventListener('click', hold)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('click', hold)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      letGo()
    }
  }, [active])
}
