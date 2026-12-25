import { expect, test } from 'vitest'
import {
  addReminder,
  allWeekdays,
  applyChange,
  type Change,
  checklistToShow,
  deleteReminder,
  editableReminders,
  editReminder,
  historyToShow,
  noData,
  type ReminderDraft,
  type SavedData,
  seeTimeZone,
  toggleRow,
  type Weekday,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)
/** A moment on a day in January 2026. The 2nd is a Friday. */
const jan = (day: number, time = '18:00') => at(`2026-01-${String(day).padStart(2, '0')}T${time}:00`)

type Filled = { name?: string; weekdays?: Weekday[]; times?: string[] }

const add = (saved: SavedData, { name = 'Creatine', weekdays = [...allWeekdays], times = ['08:00'] }: Filled, now: Date) =>
  applyChange(saved, addReminder({ name, weekdays, times: times.map((time) => ({ id: null, time })) }, now, zone))

function edit(saved: SavedData, change: (draft: ReminderDraft) => Partial<ReminderDraft>, now: Date) {
  const { id, draft } = editableReminders(saved, now, zone)[0]!
  return applyChange(saved, editReminder(saved, id, { ...draft, ...change(draft) }, now, zone))
}

const remove = (saved: SavedData, now: Date) =>
  applyChange(saved, deleteReminder(saved, editableReminders(saved, now, zone)[0]!.id, now, zone))

/** Ticks the rows at some times, or all of them. */
function tick(saved: SavedData, now: Date, times?: string[], timeZone = zone) {
  const checklist = checklistToShow(saved, now, timeZone)
  return checklist.groups
    .flatMap(({ rows }) => rows)
    .filter(({ time }) => !times || times.includes(time))
    .map((row): Change => toggleRow(checklist, row, now, timeZone))
    .reduce(applyChange, saved)
}

const counts = (saved: SavedData, now: Date, timeZone = zone) =>
  historyToShow(saved, now, timeZone).reminders.map(({ name, tickedCount, rowCount }) => [name, tickedCount, rowCount])

test('a reminder counts its ticked rows of all its rows, and days the app was not opened as unticked', () => {
  let saved = add(noData, { times: ['08:00', '19:00'] }, jan(2))
  saved = tick(saved, jan(2))
  saved = tick(saved, jan(3), ['08:00'])
  // Not opened on the 4th, 5th and 6th.
  expect(counts(saved, jan(7))).toEqual([['Creatine', 3, 10]])
})

test('today counts only once it has ended, at 3:00 am', () => {
  const saved = tick(add(noData, {}, jan(2)), jan(2))
  expect(counts(saved, jan(3, '02:59'))).toEqual([['Creatine', 0, 0]])
  expect(counts(saved, jan(3, '03:00'))).toEqual([['Creatine', 1, 1]])
})

test('only the chosen days count', () => {
  const saved = tick(add(noData, { weekdays: ['Friday', 'Monday'] }, jan(2)), jan(2))
  expect(counts(saved, jan(12))).toEqual([['Creatine', 1, 3]])
  expect(counts(saved, jan(13))).toEqual([['Creatine', 1, 4]])
})

test('an edited reminder keeps one count, under its last name, of the rows each day had then', () => {
  let saved = add(noData, { times: ['08:00', '19:00'] }, jan(2))
  saved = tick(saved, jan(2))
  saved = tick(saved, jan(3))
  // The removed time leaves a tick on the 4th, which has no row any more.
  saved = tick(saved, jan(4))
  saved = edit(saved, ({ times }) => ({ name: 'Creatine 5 g', times: [times[0]!] }), jan(4))
  expect(counts(saved, jan(7))).toEqual([['Creatine 5 g', 5, 7]])

  // From the 7th, a Wednesday, only Fridays count.
  saved = edit(saved, () => ({ weekdays: ['Friday'] }), jan(7))
  expect(counts(saved, jan(12))).toEqual([['Creatine 5 g', 5, 8]])
})

test('a deleted reminder keeps the count it had, unless it never had one', () => {
  let saved = tick(add(noData, {}, jan(2)), jan(2))
  saved = remove(saved, jan(5))
  expect(counts(saved, jan(20))).toEqual([['Creatine', 1, 3]])
  expect(historyToShow(saved, jan(20), zone).reminders[0]).toMatchObject({ since: '2026-01-02', deleted: true })

  const deletedAtOnce = remove(add(noData, {}, jan(2)), jan(2))
  expect(counts(deletedAtOnce, jan(20))).toEqual([])
})

test('each reminder has its own count from the day it was added, in that order', () => {
  let saved = add(noData, { name: 'Whey' }, jan(2))
  saved = add(saved, { name: 'Eggs' }, jan(5))
  saved = tick(saved, jan(5))
  expect(counts(saved, jan(7))).toEqual([
    ['Whey', 1, 5],
    ['Eggs', 1, 2],
  ])
})

const losAngeles = 'America/Los_Angeles'
const auckland = 'Pacific/Auckland'

/** Opens the app at each moment and ticks everything on its checklist. */
function tickAt(saved: SavedData, openings: [moment: string, timeZone: string][]) {
  for (const [moment, timeZone] of openings) {
    saved = applyChange(saved, seeTimeZone(saved, new Date(moment), timeZone))
    saved = tick(saved, new Date(moment), undefined, timeZone)
  }
  return saved
}

const newYearsDay = new Date('2026-01-01T09:00:00-08:00')
const daily: ReminderDraft = { name: 'Creatine', weekdays: [...allWeekdays], times: [{ id: null, time: '08:00' }] }
const fromNewYear = applyChange(noData, addReminder(daily, newYearsDay, losAngeles))

test('a date skipped by flying west over the date line is left out', () => {
  const saved = tickAt(fromNewYear, [
    ['2026-01-01T09:00:00-08:00', losAngeles],
    ['2026-01-02T20:00:00-08:00', losAngeles],
    // 14 hours later, on the 4th.
    ['2026-01-04T07:00:00+13:00', auckland],
  ])
  expect(counts(saved, new Date('2026-01-05T09:00:00+13:00'), auckland)).toEqual([['Creatine', 3, 3]])
})

test('days not opened around a flight still count, as only some could have been skipped', () => {
  const saved = tickAt(fromNewYear, [
    ['2026-01-02T20:00:00-08:00', losAngeles],
    ['2026-01-08T07:00:00+13:00', auckland],
  ])
  // The 1st, and the 3rd to 7th, were not opened.
  expect(counts(saved, new Date('2026-01-09T09:00:00+13:00'), auckland)).toEqual([['Creatine', 2, 8]])
})

test('a date skipped on the way out but lived on the way back counts', () => {
  const saved = tickAt(fromNewYear, [
    ['2026-01-01T09:00:00-08:00', losAngeles],
    ['2026-01-02T20:00:00-08:00', losAngeles],
    ['2026-01-04T07:00:00+13:00', auckland],
    // Back on the 3rd, before it had ended there.
    ['2026-01-03T22:00:00-08:00', losAngeles],
  ])
  expect(counts(saved, new Date('2026-01-05T09:00:00-08:00'), losAngeles)).toEqual([['Creatine', 4, 4]])
})

test('a day not opened counts as unticked, even if the clock moved an hour ahead on it', () => {
  const saved = tickAt(fromNewYear, [
    ['2026-01-01T09:00:00-08:00', losAngeles],
    ['2026-01-03T09:00:00-08:00', losAngeles],
    // Not opened on the 4th, when the phone moved one hour ahead.
    ['2026-01-05T09:00:00-07:00', 'America/Denver'],
  ])
  expect(counts(saved, new Date('2026-01-06T09:00:00-07:00'), 'America/Denver')).toEqual([['Creatine', 3, 5]])
})

test('a date not opened before a shorter flight counts, as most of it was lived through', () => {
  const newYork = 'America/New_York'
  const saved = tickAt(applyChange(noData, addReminder(daily, new Date('2026-01-01T09:00:00-05:00'), newYork)), [
    ['2026-01-01T23:00:00-05:00', newYork],
    // After all of the 2nd in New York and a night flight.
    ['2026-01-03T07:00:00+00:00', 'Europe/London'],
  ])
  expect(counts(saved, new Date('2026-01-04T09:00:00+00:00'), 'Europe/London')).toEqual([['Creatine', 2, 3]])
})
