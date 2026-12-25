import { describe, expect, test } from 'vitest'
import {
  addReminder,
  allWeekdays,
  applyChange,
  checklistToShow,
  deleteReminder,
  editableReminders,
  editReminder,
  finishWorkout,
  logSet,
  noData,
  openingTab,
  type ReminderDraft,
  reminderProblem,
  type SavedData,
  toggleRow,
  type Weekday,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)
const friday = at('2026-01-02T18:00:00')

type Filled = { name: string; weekdays: Weekday[]; times: string[] }

function fill({ times = ['08:00'], ...rest }: Partial<Filled>): ReminderDraft {
  return {
    name: 'Creatine',
    weekdays: [...allWeekdays],
    ...rest,
    times: times.map((time) => ({ id: null, time })),
  }
}

const add = (saved: SavedData, draft: Partial<Filled>, now = friday) =>
  applyChange(saved, addReminder(fill(draft), now, zone))

const show = (saved: SavedData, now = friday) => checklistToShow(saved, now, zone)

const rowsOf = (saved: SavedData, now = friday) => show(saved, now).groups.flatMap(({ rows }) => rows)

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
  rowsOf(saved, now)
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
  const row = rowsOf(saved, shownAt).find((candidate) => candidate.time === time)!
  return applyChange(saved, toggleRow(show(saved, shownAt), row, now, zone))
}

const ticks = (saved: SavedData, now = friday) =>
  rowsOf(saved, now)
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
    const { rowCount, tickedCount, dueCount } = show(saved, now)
    return [rowCount, tickedCount, dueCount]
  }
  let saved = add(noData, { times: ['08:00', '12:00', '19:00', '20:00'] })
  expect(counts(noData)).toEqual([0, 0, 0])
  expect(counts(saved)).toEqual([4, 0, 2])

  saved = tap(tap(saved, '08:00'), '19:00')
  expect(counts(saved)).toEqual([4, 2, 1])
  expect(counts(saved, at('2026-01-02T20:00:00'))).toEqual([4, 2, 2])
})

test.each([
  [{ name: '  ' }, 'Enter a name.'],
  [{ weekdays: [] }, 'Choose at least one day.'],
  [{ times: [] }, 'Choose a time.'],
  [{ times: ['08:00', ''] }, 'Choose a time.'],
  [{ times: ['08:00', '19:00', '08:00'] }, 'Each time can be used only once.'],
])('a reminder with %o cannot be added', (draft, problem) => {
  const full = fill(draft)

  expect(reminderProblem(full)).toBe(problem)
  expect(() => addReminder(full, friday, zone)).toThrow(problem)
})

test('a complete reminder has no problem, and spaces around its name are dropped', () => {
  const draft: Partial<Filled> = { name: ' Whey ', weekdays: ['Friday'], times: ['08:00', '19:00'] }

  expect(reminderProblem(fill(draft))).toBeNull()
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

const saturday = at('2026-01-03T18:00:00')

/** Changes the only reminder, starting from how the form shows it. */
function edit(saved: SavedData, change: (draft: ReminderDraft) => Partial<ReminderDraft>, now = saturday) {
  const { id, draft } = editableReminders(saved, now, zone)[0]!
  return applyChange(saved, editReminder(saved, id, { ...draft, ...change(draft) }, now, zone))
}

const move = (from: string, to: string) => ({ times }: ReminderDraft) => ({
  times: times.map((item) => (item.time === from ? { ...item, time: to } : item)),
})
const without = (gone: string) => ({ times }: ReminderDraft) => ({ times: times.filter(({ time }) => time !== gone) })
const withNew = (time: string) => ({ times }: ReminderDraft) => ({ times: [...times, { id: null, time }] })

test('renaming a reminder or moving a time applies today, keeps the tick and leaves past days as they were', () => {
  let saved = add(noData, { times: ['08:00', '19:00'] })
  saved = tap(tap(saved, '08:00'), '08:00', saturday)
  saved = edit(saved, (draft) => ({ ...move('08:00', '10:00')(draft), name: ' Creatine powder ' }))

  expect(groups(saved, saturday)).toEqual([
    ['Morning', ['10:00 Creatine powder']],
    ['Evening', ['19:00 Creatine powder']],
  ])
  expect(ticks(saved, saturday)).toEqual([['10:00', true], ['19:00', false]])
  expect(groups(saved)).toEqual([['Morning', ['08:00 Creatine']], ['Evening', ['19:00 Creatine']]])
  expect(ticks(saved)).toEqual([['08:00', true], ['19:00', false]])
  expect(groups(saved, at('2026-01-04T18:00:00'))[0]).toEqual(['Morning', ['10:00 Creatine powder']])
})

test('an edit after midnight applies to the evening before', () => {
  const saved = edit(add(noData, {}), () => ({ name: 'Whey' }), at('2026-01-04T02:59:00'))

  expect(groups(saved, saturday)).toEqual([['Morning', ['08:00 Whey']]])
  expect(groups(saved)).toEqual([['Morning', ['08:00 Creatine']]])
})

test('removing a time removes only its row, from today on', () => {
  const saved = edit(add(noData, { times: ['08:00', '19:00'] }), without('19:00'))

  expect(groups(saved, saturday)).toEqual([['Morning', ['08:00 Creatine']]])
  expect(groups(saved)).toHaveLength(2)
})

test('a time added after a ticked one was removed starts unticked', () => {
  let saved = tap(add(noData, { times: ['08:00', '19:00'] }), '19:00', saturday)
  saved = edit(edit(saved, without('19:00')), withNew('20:00'))

  expect(ticks(saved, saturday)).toEqual([['08:00', false], ['20:00', false]])
})

test("removing today's weekday removes today's rows but not those of the same weekday before", () => {
  const saved = edit(add(noData, {}), ({ weekdays }) => ({ weekdays: weekdays.filter((day) => day !== 'Friday') }), at('2026-01-09T12:00:00'))

  expect(rowsOf(saved, at('2026-01-09T12:00:00'))).toEqual([])
  expect(rowsOf(saved, at('2026-01-10T12:00:00'))).toHaveLength(1)
  expect(rowsOf(saved)).toHaveLength(1)
})

test('an edit is checked like a new reminder', () => {
  const saved = add(noData, { times: ['08:00', '19:00'] })

  expect(() => edit(saved, move('19:00', '08:00'))).toThrow('Each time can be used only once.')
})

test('rows at the same time stay in the order they were added when one is edited', () => {
  let saved = add(noData, {})
  saved = add(saved, { name: 'Eggs' }, at('2026-01-02T18:00:01'))
  saved = edit(saved, () => ({ name: 'Whey' }))

  expect(rowsOf(saved, saturday).map(({ name }) => name)).toEqual(['Whey', 'Eggs'])
})

test('a deleted reminder is gone from today on, and past days keep it with its ticks', () => {
  let saved = tap(tap(add(noData, {}), '08:00'), '08:00', saturday)
  saved = applyChange(saved, deleteReminder(saved, editableReminders(saved, saturday, zone)[0]!.id, saturday, zone))

  expect(rowsOf(saved, saturday)).toEqual([])
  expect(rowsOf(saved, at('2026-01-05T12:00:00'))).toEqual([])
  expect(editableReminders(saved, saturday, zone)).toEqual([])
  expect(groups(saved)).toEqual([['Morning', ['08:00 Creatine']]])
  expect(ticks(saved)).toEqual([['08:00', true]])
})

test('every reminder can be edited, whether or not it is on today, in the order they were added', () => {
  let saved = add(noData, { name: 'Whey', weekdays: ['Monday'], times: ['19:00', '08:00'] })
  saved = add(saved, { name: 'Eggs' }, at('2026-01-02T18:00:01'))
  saved = edit(saved, () => ({ name: 'Whey shake' }))

  expect(editableReminders(saved, saturday, zone).map(({ draft }) => [draft.name, draft.weekdays.length, draft.times.map(({ time }) => time)]))
    .toEqual([['Whey shake', 1, ['19:00', '08:00']], ['Eggs', 7, ['08:00']]])
})

/** A checklist's day and ticks as shown in a place at a moment. */
const inPlace = (saved: SavedData, moment: string, timeZone: string) => {
  const { day, groups } = checklistToShow(saved, new Date(moment), timeZone)
  return [day, groups.flatMap(({ rows }) => rows.map(({ time, due, ticked }) => [time, due, ticked]))]
}

function tapInPlace(saved: SavedData, time: string, moment: string, timeZone: string) {
  const shown = checklistToShow(saved, new Date(moment), timeZone)
  const row = shown.groups.flatMap(({ rows }) => rows).find((candidate) => candidate.time === time)!
  return applyChange(saved, toggleRow(shown, row, new Date(moment), timeZone))
}

test('flying west returns to a date, with its ticks intact and times by the new clock', () => {
  let saved = add(noData, { times: ['08:00', '19:00'] }, at('2026-01-01T12:00:00'))
  saved = tapInPlace(saved, '08:00', '2026-01-02T12:00:00+13:00', 'Pacific/Auckland')
  saved = tapInPlace(saved, '19:00', '2026-01-02T20:00:00+13:00', 'Pacific/Auckland')
  expect(inPlace(saved, '2026-01-03T09:00:00+13:00', 'Pacific/Auckland')).toEqual([
    '2026-01-03',
    [['08:00', true, false], ['19:00', false, false]],
  ])
  saved = tapInPlace(saved, '08:00', '2026-01-03T09:00:00+13:00', 'Pacific/Auckland')

  // Landing in Los Angeles, it is 2 January again.
  expect(inPlace(saved, '2026-01-02T13:00:00-08:00', 'America/Los_Angeles')).toEqual([
    '2026-01-02',
    [['08:00', true, true], ['19:00', false, true]],
  ])
  // Then 3 January comes round again too.
  expect(inPlace(saved, '2026-01-03T07:00:00-08:00', 'America/Los_Angeles')).toEqual([
    '2026-01-03',
    [['08:00', false, true], ['19:00', false, false]],
  ])
})

test('flying east can skip a date, and the next one starts unticked', () => {
  let saved = add(noData, {}, at('2026-01-01T12:00:00'))
  saved = tapInPlace(saved, '08:00', '2026-01-02T22:00:00-08:00', 'America/Los_Angeles')

  expect(inPlace(saved, '2026-01-04T06:00:00+13:00', 'Pacific/Auckland')).toEqual([
    '2026-01-04',
    [['08:00', false, false]],
  ])
})

test('an edit or deletion made after returning to a date also replaces the version from the later date', () => {
  const auckland = new Date('2026-01-03T09:00:00+13:00')
  const losAngeles = new Date('2026-01-02T13:00:00-08:00')
  let saved = add(noData, {}, at('2026-01-01T12:00:00'))
  const { id, draft } = editableReminders(saved, saturday, zone)[0]!
  saved = applyChange(saved, editReminder(saved, id, { ...draft, name: 'Whey' }, auckland, 'Pacific/Auckland'))
  const names = (after: SavedData, moment: string) =>
    checklistToShow(after, new Date(moment), 'America/Los_Angeles').groups.flatMap(({ rows }) => rows.map(({ name }) => name))

  const edited = applyChange(saved, editReminder(saved, id, { ...draft, name: 'Eggs' }, losAngeles, 'America/Los_Angeles'))
  expect(names(edited, '2026-01-01T13:00:00-08:00')).toEqual(['Creatine'])
  expect(names(edited, '2026-01-02T13:00:00-08:00')).toEqual(['Eggs'])
  expect(names(edited, '2026-01-03T13:00:00-08:00')).toEqual(['Eggs'])

  const deleted = applyChange(saved, deleteReminder(saved, id, losAngeles, 'America/Los_Angeles'))
  expect(names(deleted, '2026-01-01T13:00:00-08:00')).toEqual(['Creatine'])
  expect(names(deleted, '2026-01-03T13:00:00-08:00')).toEqual([])
})

test('reminder times follow the clock through daylight-saving changes', () => {
  const newYork = 'America/New_York'
  const saved = add(noData, { times: ['01:30', '08:00'] }, at('2026-01-01T12:00:00'))
  const due = (moment: string) => {
    const [day, rows] = inPlace(saved, moment, newYork) as [string, [string, boolean, boolean][]]
    return [day, rows.filter(([, isDue]) => isDue).map(([time]) => time)]
  }

  // Clocks go forward: 1:59 am is followed by 3:00 am, which starts the next day.
  expect(due('2026-03-08T01:59:00-05:00')).toEqual(['2026-03-07', ['08:00', '01:30']])
  expect(due('2026-03-08T03:00:00-04:00')).toEqual(['2026-03-08', []])
  expect(due('2026-03-08T07:59:00-04:00')).toEqual(['2026-03-08', []])
  expect(due('2026-03-08T08:00:00-04:00')).toEqual(['2026-03-08', ['08:00']])

  // Clocks go back: the hour from 1:00 am comes twice, within one day.
  expect(due('2026-11-01T01:30:00-04:00')).toEqual(['2026-10-31', ['08:00', '01:30']])
  expect(due('2026-11-01T01:30:00-05:00')).toEqual(['2026-10-31', ['08:00', '01:30']])
  expect(due('2026-11-01T02:59:00-05:00')).toEqual(['2026-10-31', ['08:00', '01:30']])
  expect(due('2026-11-01T08:00:00-05:00')).toEqual(['2026-11-01', ['08:00']])
})

describe('after returning to a date, a reminder changed on the later date', () => {
  const auckland = 'Pacific/Auckland'
  const later = new Date('2026-01-03T09:00:00+13:00')
  const losAngeles = 'America/Los_Angeles'
  const returned = new Date('2026-01-02T13:00:00-08:00')
  const ticked = tapInPlace(
    add(noData, { times: ['08:00', '19:00'] }, at('2026-01-01T12:00:00')),
    '19:00',
    '2026-01-02T20:00:00+13:00',
    auckland,
  )
  const { id, draft } = editableReminders(ticked, later, auckland)[0]!

  test('is edited as it is on the returned date, so a rename keeps every row and tick', () => {
    let saved = applyChange(ticked, editReminder(ticked, id, { ...draft, ...without('19:00')(draft) }, later, auckland))
    const shown = editableReminders(saved, returned, losAngeles)[0]!
    saved = applyChange(saved, editReminder(saved, id, { ...shown.draft, name: 'Whey' }, returned, losAngeles))

    expect(inPlace(saved, '2026-01-02T13:00:00-08:00', losAngeles)).toEqual([
      '2026-01-02',
      [['08:00', true, false], ['19:00', false, true]],
    ])
  })

  test('can be deleted again if it was deleted there', () => {
    let saved = applyChange(ticked, deleteReminder(ticked, id, later, auckland))
    expect(editableReminders(saved, returned, losAngeles).map((reminder) => reminder.id)).toEqual([id])

    saved = applyChange(saved, deleteReminder(saved, id, returned, losAngeles))
    expect(editableReminders(saved, returned, losAngeles)).toEqual([])
    expect(inPlace(saved, '2026-01-02T13:00:00-08:00', losAngeles)).toEqual(['2026-01-02', []])
  })

  test('can be edited before the date it was added', () => {
    const saved = add(noData, {}, later)

    expect(editableReminders(saved, new Date('2026-01-01T13:00:00-08:00'), losAngeles)).toHaveLength(1)
  })
})
