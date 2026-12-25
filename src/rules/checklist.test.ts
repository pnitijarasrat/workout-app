import { expect, test } from 'vitest'
import {
  addReminder,
  applyChange,
  checklistToShow,
  finishWorkout,
  logSet,
  noData,
  openingTab,
  type ReminderDraft,
  reminderProblem,
  type SavedData,
  toggleRow,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)
const friday = at('2026-01-02T18:00:00')

const everyDay: ReminderDraft['weekdays'] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

function add(saved: SavedData, draft: Partial<ReminderDraft>, now = friday) {
  const full = { name: 'Creatine', weekdays: everyDay, times: ['08:00'], ...draft }
  return applyChange(saved, addReminder(full, now, zone))
}

const show = (saved: SavedData, now = friday) => checklistToShow(saved, now, zone)

const groups = (saved: SavedData, now = friday) =>
  show(saved, now).groups.map(({ name, rows }) => [name, rows.map((row) => `${row.time} ${row.name}`)])

test('there is one row per time, in time order by part of the day, with times after midnight last', () => {
  let saved = add(noData, { name: 'Whey', times: ['19:00', '02:59', '12:00', '00:00'] })
  saved = add(saved, { name: 'Eggs', times: ['16:59', '17:00', '11:59', '03:00'] }, at('2026-01-02T18:00:01'))

  expect(groups(saved)).toEqual([
    ['Morning', ['03:00 Eggs', '11:59 Eggs']],
    ['Afternoon', ['12:00 Whey', '16:59 Eggs']],
    ['Evening', ['17:00 Eggs', '19:00 Whey', '00:00 Whey', '02:59 Whey']],
  ])
})

test('a part of the day with no rows is left out', () => {
  expect(groups(noData)).toEqual([])
  expect(groups(add(noData, {}))).toEqual([['Morning', ['08:00 Creatine']]])
})

test('a reminder shows only on its chosen days, and today includes the hours after midnight', () => {
  const saved = add(noData, { weekdays: ['Friday', 'Sunday'] })

  expect(groups(saved, at('2026-01-03T02:59:00'))).toHaveLength(1)
  expect(groups(saved, at('2026-01-03T03:00:00'))).toHaveLength(0)
  expect(groups(saved, at('2026-01-04T12:00:00'))).toHaveLength(1)
})

test('a reminder does not show before the day it was added', () => {
  expect(groups(add(noData, {}), at('2026-01-01T12:00:00'))).toEqual([])
})

const dueTimes = (saved: SavedData, now: Date) =>
  show(saved, now)
    .groups.flatMap(({ rows }) => rows)
    .filter(({ due }) => due)
    .map(({ time }) => time)

test('rows become due at their time, and a reminder added today is due for times already past', () => {
  const saved = add(noData, { times: ['08:00', '18:00', '18:01', '01:00'] })

  expect(dueTimes(saved, friday)).toEqual(['08:00', '18:00'])
  expect(dueTimes(saved, at('2026-01-02T23:59:00'))).toEqual(['08:00', '18:00', '18:01'])
  expect(dueTimes(saved, at('2026-01-03T01:00:00'))).toEqual(['08:00', '18:00', '18:01', '01:00'])
  expect(dueTimes(saved, at('2026-01-03T03:00:00'))).toEqual([])
})

/** Taps the row for a time, as shown at one moment and tapped at another. */
function tap(saved: SavedData, time: string, now = friday, shownAt = now) {
  const checklist = show(saved, shownAt)
  const row = checklist.groups.flatMap(({ rows }) => rows).find((candidate) => candidate.time === time)!
  return applyChange(saved, toggleRow(checklist, row, now, zone))
}

const ticks = (saved: SavedData, now = friday) =>
  show(saved, now)
    .groups.flatMap(({ rows }) => rows)
    .map(({ time, ticked }) => [time, ticked])

test('each row is ticked by itself, early or late, stays in place and can be unticked', () => {
  let saved = add(noData, { times: ['08:00', '19:00'] })
  expect(ticks(saved)).toEqual([['08:00', false], ['19:00', false]])

  saved = tap(saved, '19:00')
  expect(ticks(saved)).toEqual([['08:00', false], ['19:00', true]])
  saved = tap(saved, '08:00')
  expect(ticks(saved)).toEqual([['08:00', true], ['19:00', true]])
  saved = tap(saved, '19:00')
  expect(ticks(saved)).toEqual([['08:00', true], ['19:00', false]])
})

test('a tick after midnight counts for the evening before, and all rows start again at 3:00 am', () => {
  const saved = tap(add(noData, {}), '08:00', at('2026-01-03T02:59:00'))

  expect(ticks(saved)).toEqual([['08:00', true]])
  expect(ticks(saved, at('2026-01-03T03:00:00'))).toEqual([['08:00', false]])
})

test('a tap on a list whose day has just ended changes neither day', () => {
  const beforeReset = at('2026-01-03T02:59:59')
  const afterReset = at('2026-01-03T03:00:01')
  const saved = add(noData, {})
  const tapped = tap(saved, '08:00', afterReset, beforeReset)

  expect(ticks(tapped, beforeReset)).toEqual([['08:00', false]])
  expect(ticks(tapped, afterReset)).toEqual([['08:00', false]])
})

test('the checklist counts its rows, those ticked, and those due but not ticked', () => {
  const counts = (saved: SavedData, now = friday) => {
    const { total, done, due } = show(saved, now)
    return { total, done, due }
  }
  let saved = add(noData, { times: ['08:00', '12:00', '19:00', '20:00'] })
  expect(counts(noData)).toEqual({ total: 0, done: 0, due: 0 })
  expect(counts(saved)).toEqual({ total: 4, done: 0, due: 2 })

  saved = tap(tap(saved, '08:00'), '19:00')
  expect(counts(saved)).toEqual({ total: 4, done: 2, due: 1 })
  expect(counts(saved, at('2026-01-02T20:00:00'))).toEqual({ total: 4, done: 2, due: 2 })
})

test.each([
  [{ name: '  ' }, 'Enter a name.'],
  [{ weekdays: [] }, 'Choose at least one day.'],
  [{ times: [] }, 'Choose a time.'],
  [{ times: ['08:00', ''] }, 'Choose a time.'],
  [{ times: ['08:00', '19:00', '08:00'] }, 'Each time can be used only once.'],
])('a reminder with %o cannot be added', (draft, problem) => {
  const full = { name: 'Creatine', weekdays: everyDay, times: ['08:00'], ...draft }

  expect(reminderProblem(full)).toBe(problem)
  expect(() => addReminder(full, friday, zone)).toThrow(problem)
})

test('a complete reminder has no problem, and spaces around its name are dropped', () => {
  const draft: ReminderDraft = { name: ' Whey ', weekdays: ['Friday'], times: ['08:00', '19:00'] }

  expect(reminderProblem(draft)).toBeNull()
  expect(groups(add(noData, draft))).toEqual([['Morning', ['08:00 Whey']], ['Evening', ['19:00 Whey']]])
})

test('the app opens on Checklist only if it has rows today and no workout is in progress', () => {
  const withReminder = add(noData, { weekdays: ['Friday'] })
  const start = (saved: SavedData) =>
    applyChange(saved, logSet(saved, workoutToShow(saved, friday, zone), 'goblet-squat', 1, friday, zone))
  const started = start(withReminder)
  const finished = applyChange(started, finishWorkout(started, workoutToShow(started, friday, zone), friday))
  const opens = (saved: SavedData, now = friday) => openingTab(saved, now, zone)

  expect(opens(noData)).toBe('Workout')
  expect(opens(withReminder)).toBe('Checklist')
  expect(opens(tap(withReminder, '08:00'))).toBe('Checklist')
  expect(opens(started)).toBe('Workout')
  expect(opens(finished)).toBe('Checklist')
  expect(opens(withReminder, at('2026-01-03T12:00:00'))).toBe('Workout')
})
