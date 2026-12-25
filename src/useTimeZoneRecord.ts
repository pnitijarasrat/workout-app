import { useEffect, useRef } from 'react'

/** Asks to record the time zone on opening the app, on return to it, and when the day or zone changes. */
export function useTimeZoneRecord(day: string, timeZone: string, onRecord: () => void) {
  const latest = useRef(onRecord)
  useEffect(() => {
    latest.current = onRecord
  })

  useEffect(() => {
    // On return, the zone can differ from the one last shown, so it is left to the callback to read.
    const record = () => {
      if (document.visibilityState === 'visible') latest.current()
    }
    record()
    document.addEventListener('visibilitychange', record)
    return () => document.removeEventListener('visibilitychange', record)
  }, [day, timeZone])
}
