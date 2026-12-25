import { expect, test } from 'vitest'
import {
  addReminder,
  addWeighIn,
  applyChange,
  type Backup,
  backupNudge,
  type Change,
  checklistToShow,
  contentsOf,
  deleteReminder,
  editExercise,
  finishWorkout,
  hideNudge,
  logSet,
  makeBackup,
  noData,
  readBackup,
  recordExport,
  restoreBackup,
  type SavedData,
  seeTimeZone,
  setBeep,
  swapExercise,
  toggleRow,
  toggleTrainingDay,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)
const evening = (date: string) => at(`${date}T18:00:00`)

const apply = (saved: SavedData, ...actions: ((saved: SavedData) => Change)[]) =>
  actions.reduce((data, action) => applyChange(data, action(data)), saved)

const shownAt = (saved: SavedData, now: Date) => workoutToShow(saved, now, zone)

const startWorkout = (saved: SavedData, now: Date) =>
  apply(saved, (data) => {
    const shown = shownAt(data, now)
    return logSet(data, shown, shown.supersets[0]![0]!.exercise.id, 1, now, zone)
  })

const train = (saved: SavedData, now: Date) =>
  apply(startWorkout(saved, now), (data) => finishWorkout(data, shownAt(data, now), now))

/** Something of every kind, with a workout and a rest under way. */
function fullData(): SavedData {
  const now = evening('2026-01-05')
  const saved = apply(
    train(noData, evening('2026-01-02')),
    () => ({
      putAnswers: [
        { prompt: 'stall', exerciseId: 'curl', afterWorkoutId: evening('2026-01-02').toISOString(), answer: 'lighter' },
      ],
    }),
    (data) => swapExercise(data, shownAt(data, now).supersets[0]![1]!, 'seated-overhead-press', now),
    (data) =>
      editExercise(data, shownAt(data, now).supersets[1]![1]!, { setCount: 4, repRange: { min: 6, max: 12 } }, now),
    () =>
      addReminder({ name: 'Creatine 🥚', weekdays: ['Monday'], times: [{ id: null, time: '08:00' }] }, evening('2026-01-02'), zone),
    () =>
      addReminder({ name: 'Whey', weekdays: ['Monday'], times: [{ id: null, time: '09:30' }] }, evening('2026-01-03'), zone),
    (data) => {
      const checklist = checklistToShow(data, now, zone)
      return toggleRow(checklist, checklist.groups[0]!.rows[0]!, now, zone)
    },
    (data) => deleteReminder(data, data.reminders[1]!.id, now, zone),
    () => addWeighIn('60.5', now, zone),
    (data) => toggleTrainingDay(data, 'Sunday'),
    (data) => setBeep(data, false),
    (data) => seeTimeZone(data, now, zone),
  )
  return startWorkout(saved, now)
}

const exportedAt = evening('2026-01-06')
const exportText = (saved: SavedData) => makeBackup(saved, exportedAt, zone).text

function read(text: string): Backup {
  const result = readBackup(text)
  if ('problem' in result) throw new Error(result.problem)
  return result.backup
}

test('export then import returns the same data', () => {
  const saved = fullData()
  const { rest, timeZones, exports, firstRunDone, ...kept } = saved
  for (const [kind, value] of Object.entries(kept)) {
    if (Array.isArray(value)) expect(value, kind).not.toHaveLength(0)
  }
  expect(rest).not.toBeNull()

  const { rest: _, timeZones: __, exports: ___, firstRunDone: ____, ...restored } = restoreBackup(read(exportText(saved)), null)

  expect(restored).toEqual(kept)
})

test('an empty app can be exported and imported too', () => {
  expect(restoreBackup(read(exportText(noData)), null)).toEqual({
    ...noData,
    exports: { lastExportAt: exportedAt.getTime(), nudgeHiddenAt: null },
    // An import takes the place of the first run.
    firstRunDone: true,
  })
})

test('a backup is readable, dated and versioned, and leaves out the app state', () => {
  const { name, text } = makeBackup(fullData(), exportedAt, zone)
  expect(name).toBe('workout-backup-2026-01-06')
  expect(text).toContain('\n  "formatVersion": 1,\n')
  const file = JSON.parse(text)
  expect(file).toMatchObject({ app: 'workout-app', formatVersion: 1, exportedAt: '2026-01-06T11:00:00.000Z' })
  expect(Object.keys(file.data).sort()).toEqual([
    'answers',
    'planChanges',
    'reminders',
    'sets',
    'settings',
    'ticks',
    'weighIns',
    'workouts',
  ])
})

test('an import replaces everything, but keeps the time zones this phone has seen', () => {
  const now = evening('2026-02-02')
  const onPhone = apply(startWorkout(noData, now), (data) => seeTimeZone(data, now, 'Asia/Tokyo'), (data) => hideNudge(data, now))
  const restored = restoreBackup(read(exportText(fullData())), onPhone)

  expect(restored.workouts).toEqual(fullData().workouts)
  expect(restored.rest).toBeNull()
  expect(restored.timeZones).toEqual(onPhone.timeZones)
  expect(restored.exports).toEqual({ lastExportAt: exportedAt.getTime(), nudgeHiddenAt: null })
})

test('the contents of a backup can be shown beside those of the phone', () => {
  expect(contentsOf(read(exportText(fullData())).data)).toEqual({
    workouts: 2,
    lastWorkoutDay: '2026-01-05',
    sets: 2,
    planChanges: 2,
    // The deleted one is not counted.
    reminders: 1,
    ticks: 1,
    weighIns: 1,
    answers: 1,
    settings: { trainingDays: ['Monday', 'Wednesday', 'Friday', 'Sunday'], restSeconds: 60, beep: false },
  })
  expect(contentsOf(noData)).toMatchObject({ workouts: 0, lastWorkoutDay: null })
})

test.each(['', '{', '[]', 'null', '"text"', '{"name":"something else"}', exportText(fullData()).slice(0, -20)])(
  'a file that is no whole backup is refused: %j',
  (text) => {
    expect(readBackup(text)).toEqual({ problem: expect.stringMatching(/damaged/) })
  },
)

test('a backup from a newer version is refused, whatever is in it', () => {
  const text = JSON.stringify({ app: 'workout-app', formatVersion: 2, something: 'new' })
  expect(readBackup(text)).toEqual({ problem: expect.stringMatching(/newer version/) })
})

// Each breaks one thing in a file that is otherwise whole.
const damage: Record<string, (file: any) => void> = {
  'no version': (file) => delete file.formatVersion,
  'a version that was never used': (file) => (file.formatVersion = 0),
  'no date': (file) => delete file.exportedAt,
  'a date that is none': (file) => (file.exportedAt = 'yesterday'),
  'a kind of data missing': (file) => delete file.data.ticks,
  'a kind of data that is no list': (file) => (file.data.sets = {}),
  'an empty record': (file) => (file.data.workouts[0] = null),
  'an unknown workout': (file) => (file.data.workouts[0].key = 'C'),
  'an impossible day': (file) => (file.data.workouts[0].day = '2026-02-30'),
  'a day too far away to count to': (file) => (file.data.workouts[0].day = '9999-12-31'),
  'a moment too far away': (file) => (file.data.workouts[0].startedAt = 8e15),
  'a time that is text': (file) => (file.data.workouts[0].startedAt = '6 pm'),
  'an unknown exercise': (file) => (file.data.sets[0].exerciseId = 'bench-press'),
  'an exercise named after a built-in property': (file) => (file.data.sets[0].exerciseId = 'toString'),
  'a set of a missing workout': (file) => file.data.workouts.shift(),
  'the same set twice': (file) => file.data.sets.push(file.data.sets[0]),
  'no reps': (file) => (file.data.sets[0].reps = null),
  'a set without a target': (file) => delete file.data.sets[0].target,
  'a rep range upside down': (file) => (file.data.planChanges[0].repRange = { min: 12, max: 8 }),
  'too many sets': (file) => (file.data.planChanges[0].setCount = 1e9),
  'an unknown answer': (file) => (file.data.answers[0].answer = 'maybe'),
  'an unknown weekday': (file) => (file.data.reminders[0].weekdays = ['Someday']),
  'an impossible time': (file) => (file.data.reminders[0].times[0].time = '25:00'),
  'a tick without a reminder': (file) => delete file.data.ticks[0].reminderId,
  'a weigh-in without a weight': (file) => (file.data.weighIns[0].weightKg = null),
  'no training days': (file) => (file.data.settings.trainingDays = []),
  'no rest length': (file) => delete file.data.settings.restSeconds,
}

test.each(Object.keys(damage))('a damaged backup is refused: %s', (kind) => {
  const file = JSON.parse(exportText(fullData()))
  damage[kind]!(file)
  expect(readBackup(JSON.stringify(file))).toEqual({ problem: expect.stringMatching(/damaged/) })
})

const nudgeAt = (saved: SavedData, now: Date) => backupNudge(saved, shownAt(saved, now), now, zone)

test('without any export, the nudge comes from the third workout on, once it has ended', () => {
  let saved = train(noData, evening('2026-01-02'))
  saved = train(saved, evening('2026-01-05'))
  expect(nudgeAt(saved, evening('2026-01-05'))).toBeNull()

  const now = evening('2026-01-07')
  expect(nudgeAt(saved, now)).toBeNull()
  saved = startWorkout(saved, now)
  expect(nudgeAt(saved, now)).toBeNull()
  saved = apply(saved, (data) => finishWorkout(data, shownAt(data, now), now))
  expect(nudgeAt(saved, now)).toBe('never exported')
  // It waits for an answer, except during the next workout.
  expect(nudgeAt(saved, evening('2026-01-08'))).toBe('never exported')
  expect(nudgeAt(startWorkout(saved, evening('2026-01-09')), evening('2026-01-09'))).toBeNull()
})

test('a workout that the end of the day finished brings the nudge too', () => {
  let saved = noData
  for (const date of ['2026-01-02', '2026-01-05', '2026-01-07']) saved = startWorkout(saved, evening(date))
  expect(nudgeAt(saved, at('2026-01-08T02:59:00'))).toBeNull()
  expect(nudgeAt(saved, at('2026-01-08T03:00:00'))).toBe('never exported')
})

test('after an export, the nudge comes once that is over 30 days ago', () => {
  const saved = apply(train(noData, evening('2026-01-02')), () => recordExport(evening('2026-01-02')))

  expect(nudgeAt(train(saved, evening('2026-01-31')), evening('2026-01-31'))).toBeNull()
  // Exactly 30 days.
  expect(nudgeAt(train(saved, evening('2026-02-01')), evening('2026-02-01'))).toBeNull()
  const late = evening('2026-02-02')
  // Nothing was done since, so there is nothing new to export.
  expect(nudgeAt(saved, late)).toBeNull()
  const trained = train(saved, late)
  expect(nudgeAt(trained, late)).toBe('old export')
  expect(nudgeAt(apply(trained, () => recordExport(late)), late)).toBeNull()
})

test('"Not now" hides the nudge for a week', () => {
  let saved = noData
  for (const date of ['2026-01-02', '2026-01-05', '2026-01-07']) saved = train(saved, evening(date))
  saved = apply(saved, (data) => hideNudge(data, evening('2026-01-07')))
  expect(nudgeAt(saved, evening('2026-01-07'))).toBeNull()

  const before = evening('2026-01-13')
  expect(nudgeAt(train(saved, before), before)).toBeNull()
  // Even at an earlier hour.
  const weekLater = at('2026-01-14T17:00:00')
  expect(nudgeAt(train(saved, weekLater), weekLater)).toBe('never exported')
})
