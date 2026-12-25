import { isDeleted, lastVersions, rowsOn, sameTick, type SavedTick } from './checklist'
import { type Day, dayAfter, dayOf } from './day'
import type { SavedData } from './log'
import { skippedDays } from './timeZones'

/** How often a reminder was ticked, on the days that have ended. */
export type ReminderCount = {
  id: string
  /** The last name it had. */
  name: string
  /** The first day it was on. */
  since: Day
  deleted: boolean
  tickedCount: number
  /** None until its first chosen day has ended. */
  rowCount: number
}

/**
 * Every reminder in the order they were added, except those deleted before they
 * had a row to count. Each day counts the rows it had then, whether or not the app
 * was opened. Dates known to be skipped by travel are left out.
 */
export function reminderCounts(saved: SavedData, now: Date, timeZone: string): ReminderCount[] {
  const today = dayOf(now, timeZone)
  const counts = lastVersions(saved.reminders).map((last): ReminderCount => ({
    id: last.id,
    name: last.name,
    since: saved.reminders.filter(({ id }) => id === last.id).map(({ fromDay }) => fromDay).toSorted()[0]!,
    deleted: isDeleted(last),
    tickedCount: 0,
    rowCount: 0,
  }))
  const countOf = new Map(counts.map((count) => [count.id, count]))
  const ticksOn = Map.groupBy(saved.ticks, ({ day }: SavedTick) => day)

  const skipped = skippedDays(saved)
  const firstDay = counts.map(({ since }) => since).toSorted()[0] ?? today
  for (let day = firstDay; day < today; day = dayAfter(day)) {
    if (skipped.has(day)) continue
    for (const row of rowsOn(saved, day)) {
      const count = countOf.get(row.reminderId)!
      count.rowCount++
      if (ticksOn.get(day)?.some((tick) => sameTick(tick, { day, ...row }))) count.tickedCount++
    }
  }
  return counts.filter(({ deleted, rowCount }) => !deleted || rowCount > 0)
}
