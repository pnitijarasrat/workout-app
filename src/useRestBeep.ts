import { useEffect } from 'react'
import type { SavedRest } from './rules'
import { beepFor, prepareSound } from './sound'

/** Beeps when the rest ends, if it does so while the app is running. */
export function useRestBeep(rest: SavedRest | null, on: boolean) {
  const endsAt = on ? rest?.endsAt : undefined

  useEffect(() => {
    if (endsAt === undefined) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      clearTimeout(timer)
      const left = endsAt - Date.now()
      if (left > 0) timer = setTimeout(() => void beepFor(endsAt), left)
    }

    schedule()
    // Timers can stand still while the phone is locked.
    document.addEventListener('visibilitychange', schedule)
    // iOS stops sound when the app is left or restarted, and only a tap brings it back.
    document.addEventListener('click', prepareSound)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
      document.removeEventListener('click', prepareSound)
    }
  }, [endsAt])
}
