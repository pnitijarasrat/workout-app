import type { Change, SavedData } from './log'

/**
 * A stay in one time zone, as far as the app was open to see it. Between one
 * stay's last moment and the next one's first, travel may have skipped a date.
 * The app records on opening, on return and when the day changes, so the last
 * moment gives the right day but can be hours early.
 * Moments are milliseconds since 1970.
 */
export type SavedTimeZone = { timeZone: string; firstSeenAt: number; lastSeenAt: number }

/** Records the phone's time zone. Stays are kept in order, so a return to a zone is a new one. */
export function seeTimeZone({ timeZones }: SavedData, now: Date, timeZone: string): Change {
  const seenAt = now.getTime()
  const last = timeZones.at(-1)
  return {
    timeZones:
      last?.timeZone === timeZone
        ? timeZones.with(-1, { ...last, lastSeenAt: seenAt })
        : [...timeZones, { timeZone, firstSeenAt: seenAt, lastSeenAt: seenAt }],
  }
}
