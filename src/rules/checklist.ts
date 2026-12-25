import { type ClockTime, clockTimeOf, type Day, dayOf, sinceDayStart, type Weekday, weekdayOf } from './day'
import type { Change, SavedData } from './log'

/** A reminder as it is from a day on. */
export type SavedReminder = {
  id: string
  fromDay: Day
  name: string
  weekdays: Weekday[]
  times: ReminderTime[]
}

/** The id stays when the time is moved, so that ticks stay too. It is unique within the reminder. */
type ReminderTime = { id: number; time: ClockTime }

export const sameReminderVersion = (a: SavedReminder, b: SavedReminder) => a.id === b.id && a.fromDay === b.fromDay

/** One row ticked on one day. Without it, the row is unticked. */
export type SavedTick = { day: Day; reminderId: string; timeId: number }

export const sameTick = (a: SavedTick, b: SavedTick) =>
  a.day === b.day && a.reminderId === b.reminderId && a.timeId === b.timeId

/** What the user fills in to add a reminder. A time not chosen yet is empty. */
export type ReminderDraft = { name: string; weekdays: Weekday[]; times: ClockTime[] }

export type ChecklistRow = {
  reminderId: string
  timeId: number
  name: string
  time: ClockTime
  /** Whether its time has come. */
  due: boolean
  ticked: boolean
}

export type ChecklistToShow = {
  day: Day
  /** How many rows there are, are ticked, and are due but not ticked. */
  rowCount: number
  tickedCount: number
  dueCount: number
  /** The parts of the day that have rows. */
  groups: { name: string; rows: ChecklistRow[] }[]
}

const partsOfDay: { name: string; from: ClockTime }[] = [
  { name: 'Morning', from: '03:00' },
  { name: 'Afternoon', from: '12:00' },
  { name: 'Evening', from: '17:00' },
]

const partOf = (time: ClockTime) =>
  partsOfDay.findLast(({ from }) => sinceDayStart(from) <= sinceDayStart(time))!.name

/** Today's checklist. */
export function checklistToShow(saved: SavedData, now: Date, timeZone: string): ChecklistToShow {
  const day = dayOf(now, timeZone)
  const minutesNow = sinceDayStart(clockTimeOf(now, timeZone))
  const rows = saved.reminders
    .filter(({ fromDay, weekdays }) => fromDay <= day && weekdays.includes(weekdayOf(day)))
    .flatMap(({ id: reminderId, name, times }) =>
      times.map(({ id: timeId, time }): ChecklistRow => {
        const ticked = saved.ticks.some((tick) => sameTick(tick, { day, reminderId, timeId }))
        return { reminderId, timeId, name, time, due: sinceDayStart(time) <= minutesNow, ticked }
      }),
    )
    .toSorted((a, b) => sinceDayStart(a.time) - sinceDayStart(b.time))

  return {
    day,
    rowCount: rows.length,
    tickedCount: rows.filter(({ ticked }) => ticked).length,
    dueCount: rows.filter(({ due, ticked }) => due && !ticked).length,
    groups: partsOfDay
      .map(({ name }) => ({ name, rows: rows.filter(({ time }) => partOf(time) === name) }))
      .filter((group) => group.rows.length > 0),
  }
}

/** Why a reminder can't be saved as filled in, or null if it can. */
export function reminderProblem({ name, weekdays, times }: ReminderDraft): string | null {
  if (!name.trim()) return 'Enter a name.'
  if (weekdays.length === 0) return 'Choose at least one day.'
  if (times.length === 0 || times.includes('')) return 'Choose a time.'
  if (new Set(times).size < times.length) return 'Each time can be used only once.'
  return null
}

/** Adds a reminder, from today on. */
export function addReminder(draft: ReminderDraft, now: Date, timeZone: string): Change {
  const problem = reminderProblem(draft)
  if (problem) throw new Error(problem)
  const { name, weekdays, times } = draft
  return {
    putReminder: {
      id: now.toISOString(),
      fromDay: dayOf(now, timeZone),
      name: name.trim(),
      weekdays,
      times: times.map((time, index) => ({ id: index + 1, time })),
    },
  }
}

/** Ticks or unticks a row as shown. A day that has ended can't be changed, even if it is still on screen. */
export function toggleRow(
  { day }: ChecklistToShow,
  { reminderId, timeId, ticked }: ChecklistRow,
  now: Date,
  timeZone: string,
): Change {
  if (dayOf(now, timeZone) !== day) return {}
  const tick = { day, reminderId, timeId }
  return ticked ? { deleteTick: tick } : { putTick: tick }
}
