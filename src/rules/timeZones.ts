import { type Day, dayAfter, dayOf, hoursAhead } from './day'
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

/** A smaller jump ahead leaves most of a date to live through, in one zone or the other. */
const leastHoursToSkip = 12

/**
 * The dates known to be skipped by travel. Such a date lies between the days seen
 * before and after a change of time zone, and neither zone had all of it in
 * between: it had begun in the new zone before the change was possible, and had
 * not ended in the old one when the new one was seen. The clock must also have
 * jumped far enough ahead. Other dates between are only
 * days the app wasn't opened. A date returned to later was not skipped.
 */
export function skippedDays({ timeZones }: SavedData): Set<Day> {
  const stays = timeZones.map(({ timeZone, firstSeenAt, lastSeenAt }) => ({
    timeZone,
    lastSeenAt,
    firstSeenAt,
    firstDay: dayOf(new Date(firstSeenAt), timeZone),
    lastDay: dayOf(new Date(lastSeenAt), timeZone),
  }))
  const skipped = new Set<Day>()
  for (const [index, after] of stays.entries()) {
    const before = stays[index - 1]
    if (!before) continue
    if (hoursAhead(new Date(after.firstSeenAt), after.timeZone, before.timeZone) < leastHoursToSkip) continue
    const begunInNewZone = dayOf(new Date(before.lastSeenAt), after.timeZone)
    const notEndedInOldZone = dayOf(new Date(after.firstSeenAt), before.timeZone)
    for (let day = dayAfter(before.lastDay); day < after.firstDay; day = dayAfter(day)) {
      if (notEndedInOldZone <= day && day <= begunInNewZone) skipped.add(day)
    }
  }
  return new Set([...skipped].filter((day) => !stays.some(({ firstDay, lastDay }) => firstDay <= day && day <= lastDay)))
}
