import { type ClockTime, clockTimeOf, type Day, dayOf, sinceDayStart, type Weekday, weekdayOf } from './day'
import type { Change, SavedData } from './log'

/** A reminder as it is from a day on, until its next version. */
export type SavedReminder = {
  id: string
  fromDay: Day
  name: string
  weekdays: Weekday[]
  /** None once it is deleted. */
  times: ReminderTime[]
}

export const isDeleted = ({ times }: SavedReminder) => times.length === 0

/** The id stays when the time is moved, so that ticks stay too. It is unique within the reminder. */
type ReminderTime = { id: number; time: ClockTime }

export const sameReminderVersion = (a: SavedReminder, b: SavedReminder) => a.id === b.id && a.fromDay === b.fromDay

/** One row ticked on one day. Without it, the row is unticked. */
export type SavedTick = { day: Day; reminderId: string; timeId: number }

export const sameTick = (a: SavedTick, b: SavedTick) =>
  a.day === b.day && a.reminderId === b.reminderId && a.timeId === b.timeId

/** What the user fills in to add or edit a reminder. */
export type ReminderDraft = { name: string; weekdays: Weekday[]; times: DraftTime[] }

/** The id is null for a time not saved yet. A time not chosen yet is empty. */
type DraftTime = { id: number | null; time: ClockTime }

export type EditableReminder = { id: string; draft: ReminderDraft }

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

/** The last version of each reminder, in the order they were added. */
export function lastVersions(reminders: SavedReminder[]): SavedReminder[] {
  const last = new Map<string, SavedReminder>()
  for (const version of reminders.toSorted((a, b) => (a.fromDay < b.fromDay ? -1 : 1))) last.set(version.id, version)
  // An id is the moment the reminder was added.
  return [...last.values()].toSorted((a, b) => (a.id < b.id ? -1 : 1))
}

/** The reminders as they were on a day. */
const remindersOn = ({ reminders }: SavedData, day: Day) =>
  lastVersions(reminders.filter(({ fromDay }) => fromDay <= day))

/** The rows a day has, ticked or not. */
export const rowsOn = (saved: SavedData, day: Day): Pick<ChecklistRow, 'reminderId' | 'timeId' | 'name' | 'time'>[] =>
  remindersOn(saved, day)
    .filter(({ weekdays }) => weekdays.includes(weekdayOf(day)))
    .flatMap(({ id: reminderId, name, times }) =>
      times.map(({ id: timeId, time }) => ({ reminderId, timeId, name, time })),
    )

export const isTicked = (ticks: SavedTick[], day: Day, { reminderId, timeId }: Pick<ChecklistRow, 'reminderId' | 'timeId'>) =>
  ticks.some((tick) => sameTick(tick, { day, reminderId, timeId }))

/** Today's checklist. */
export function checklistToShow(saved: SavedData, now: Date, timeZone: string): ChecklistToShow {
  const day = dayOf(now, timeZone)
  const minutesNow = sinceDayStart(clockTimeOf(now, timeZone))
  const rows = rowsOn(saved, day)
    .map(
      (row): ChecklistRow => ({
        ...row,
        due: sinceDayStart(row.time) <= minutesNow,
        ticked: isTicked(saved.ticks, day, row),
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

/**
 * Every reminder not deleted, filled in as it is today, whichever days it is due.
 * After travel back to an earlier date, one added on a later date is there too.
 */
export function editableReminders(saved: SavedData, now: Date, timeZone: string): EditableReminder[] {
  const today = remindersOn(saved, dayOf(now, timeZone))
  return lastVersions(saved.reminders)
    .map((last) => today.find(({ id }) => id === last.id) ?? last)
    .filter((reminder) => !isDeleted(reminder))
    .map(({ id, name, weekdays, times }) => ({ id, draft: { name, weekdays, times } }))
}

/** Why a reminder can't be saved as filled in, or null if it can. */
export function reminderProblem({ name, weekdays, times }: ReminderDraft): string | null {
  if (!name.trim()) return 'Enter a name.'
  if (weekdays.length === 0) return 'Choose at least one day.'
  if (times.length === 0 || times.some(({ time }) => !time)) return 'Choose a time.'
  if (new Set(times.map(({ time }) => time)).size < times.length) return 'Each time can be used only once.'
  return null
}

/** A reminder's version from today on. New times get ids after the last one used. */
function versionFrom(id: string, draft: ReminderDraft, lastTimeId: number, now: Date, timeZone: string): SavedReminder {
  const problem = reminderProblem(draft)
  if (problem) throw new Error(problem)
  const { name, weekdays, times } = draft
  return {
    id,
    fromDay: dayOf(now, timeZone),
    name: name.trim(),
    weekdays,
    times: times.map(({ id: timeId, time }) => ({ id: timeId ?? ++lastTimeId, time })),
  }
}

/** Adds a reminder, from today on. */
export function addReminder(draft: ReminderDraft, now: Date, timeZone: string): Change {
  return { putReminder: versionFrom(now.toISOString(), draft, 0, now, timeZone) }
}

/** Changes a reminder from today on. Times that keep their id keep today's ticks. */
export function editReminder(
  saved: SavedData,
  id: string,
  draft: ReminderDraft,
  now: Date,
  timeZone: string,
): Change {
  // A removed time can have left a tick today, which a new time must not take over.
  const usedIds = [
    ...saved.reminders.filter((version) => version.id === id).flatMap((version) => version.times.map((time) => time.id)),
    ...saved.ticks.filter(({ reminderId }) => reminderId === id).map(({ timeId }) => timeId),
  ]
  return replaceFrom(saved, versionFrom(id, draft, Math.max(...usedIds), now, timeZone))
}

/** Deletes a reminder from today on. */
export function deleteReminder(saved: SavedData, id: string, now: Date, timeZone: string): Change {
  const { name, weekdays } = lastVersions(saved.reminders).find((reminder) => reminder.id === id)!
  return replaceFrom(saved, { id, fromDay: dayOf(now, timeZone), name, weekdays, times: [] })
}

/** Travel can return to an earlier date, so versions from later days can exist. They give way too. */
const replaceFrom = ({ reminders }: SavedData, version: SavedReminder): Change => ({
  putReminder: version,
  deleteReminders: reminders.filter(({ id, fromDay }) => id === version.id && fromDay > version.fromDay),
})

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
