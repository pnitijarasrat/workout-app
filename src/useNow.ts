import { useEffect, useState } from 'react'

/** The current time, kept fresh while the app is open and on return to it. */
export function useNow(refreshMs: number): Date {
  const [, setRefreshed] = useState(0)

  useEffect(() => {
    const refresh = () => setRefreshed((count) => count + 1)
    const timer = setInterval(refresh, refreshMs)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [refreshMs])

  // Read on every render, so a rest that has just started never shows more than its full length.
  return new Date()
}
