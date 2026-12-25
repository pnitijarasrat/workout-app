import { expect, test } from 'vitest'
import {
  applyChange,
  changeReps,
  changeWeight,
  dayOf,
  type Drafts,
  type ExerciseId,
  finishWorkout,
  keepLogged,
  logSet,
  nextExercise,
  noData,
  type SavedData,
  unlogSet,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)
const friday = at('2026-01-02T18:00:00')

const show = (saved: SavedData, now = friday, drafts: Drafts = {}) =>
  workoutToShow(saved, now, zone, drafts)

const exerciseIn = (workout: ReturnType<typeof show>, id: ExerciseId) =>
  workout.supersets.flat().find(({ exercise }) => exercise.id === id)!

const rows = (saved: SavedData, id: ExerciseId, drafts: Drafts = {}) =>
  exerciseIn(show(saved, friday, drafts), id).sets.map(({ logged, weightKg, reps }) => [
    logged,
    weightKg,
    reps,
  ])

function log(saved: SavedData, id: ExerciseId, number: number, now = friday, drafts: Drafts = {}) {
  return applyChange(saved, logSet(saved, show(saved, now, drafts), id, number, now, zone))
}

function unlog(saved: SavedData, id: ExerciseId, number: number, now = friday) {
  return applyChange(saved, unlogSet(saved, show(saved, now), id, number))
}

const finish = (saved: SavedData, now = friday) =>
  applyChange(saved, finishWorkout(saved, show(saved, now), now))

function logAll(saved: SavedData, now = friday) {
  for (const { exercise, sets } of show(saved, now).supersets.flat()) {
    for (const { number } of sets) saved = log(saved, exercise.id, number, now)
  }
  return saved
}

test.each([
  ['2026-01-02T02:59:59+07:00', 'Asia/Bangkok', '2026-01-01'],
  ['2026-01-02T03:00:00+07:00', 'Asia/Bangkok', '2026-01-02'],
  ['2026-01-01T01:00:00+07:00', 'Asia/Bangkok', '2025-12-31'],
  // The same moment belongs to each place's own day.
  ['2026-01-02T03:00:00+07:00', 'America/New_York', '2026-01-01'],
  // Clocks jump from 2:00 to 3:00 am, then in autumn go back from 2:00 to 1:00 am.
  ['2026-03-08T01:59:59-05:00', 'America/New_York', '2026-03-07'],
  ['2026-03-08T03:00:00-04:00', 'America/New_York', '2026-03-08'],
  ['2026-11-01T01:30:00-05:00', 'America/New_York', '2026-10-31'],
])('%s in %s belongs to %s', (instant, timeZone, day) => {
  expect(dayOf(new Date(instant), timeZone)).toBe(day)
})

test('a set is prefilled with the starting weight and the bottom of the rep range', () => {
  expect(rows(noData, 'goblet-squat')).toEqual([
    [false, 10, 10],
    [false, 10, 10],
    [false, 10, 10],
  ])
})

test('the first tick starts the workout and saves the set with the target shown', () => {
  expect(show(noData).status).toBe('not started')

  const saved = log(noData, 'goblet-squat', 1)

  expect(saved.workouts).toEqual([
    { id: expect.any(String), key: 'A', day: '2026-01-02', startedAt: friday.getTime(), endedAt: null },
  ])
  expect(saved.sets).toEqual([
    {
      workoutId: saved.workouts[0]!.id,
      exerciseId: 'goblet-squat',
      number: 1,
      weightKg: 10,
      reps: 10,
      target: { weightKg: 10, reps: null, repRange: { min: 10, max: 20 } },
      setCount: 3,
    },
  ])
  expect(show(saved).status).toBe('in progress')
  expect(rows(saved, 'goblet-squat')[0]).toEqual([true, 10, 10])
})

test('a bodyweight set is logged with reps only', () => {
  const saved = log(logAll(noData), 'push-up', 1, at('2026-01-04T18:00:00'))

  expect(saved.sets.at(-1)).toMatchObject({ exerciseId: 'push-up', weightKg: null, reps: 8 })
})

test('sets can be logged in any order', () => {
  const saved = log(log(noData, 'curl', 3), 'goblet-squat', 2)

  expect(saved.workouts).toHaveLength(1)
  expect(rows(saved, 'curl').map(([logged]) => logged)).toEqual([false, false, true])
  expect(rows(saved, 'goblet-squat').map(([logged]) => logged)).toEqual([false, true, false])
})

test('two quick ticks from the same screen share one workout', () => {
  const screen = show(noData)
  let saved = applyChange(noData, logSet(noData, screen, 'curl', 1, friday, zone))
  saved = applyChange(saved, logSet(saved, screen, 'curl', 2, friday, zone))

  expect(saved.workouts).toHaveLength(1)
  expect(saved.sets).toHaveLength(2)
})

test('unticking removes the set, and unticking the only set means the workout never started', () => {
  const two = log(log(noData, 'curl', 1), 'curl', 2)
  const one = unlog(two, 'curl', 1)

  expect(rows(one, 'curl').map(([logged]) => logged)).toEqual([false, true, false])
  expect(unlog(one, 'curl', 2)).toEqual(noData)
})

test('an unticked set keeps what was logged, ready to correct', () => {
  const press = (saved: SavedData, drafts: Drafts) => exerciseIn(show(saved, friday, drafts), 'floor-press')
  const edited = changeReps(changeWeight({}, press(noData, {}), 1, 1), press(noData, {}), 1, 1)
  const saved = log(noData, 'floor-press', 1, friday, edited)
  const shown = press(saved, {})

  expect(rows(unlog(saved, 'floor-press', 1), 'floor-press', keepLogged({}, shown, shown.sets[0]!))).toEqual([
    [false, 10, 9],
    [false, 10, 8],
    [false, 10, 8],
  ])
})

test('ticking every set ends the workout, and unticking the final set reopens it', () => {
  const done = logAll(noData)
  expect(show(done)).toMatchObject({ name: 'Workout A', status: 'ended', next: 'B' })
  expect(done.workouts[0]!.endedAt).toBe(friday.getTime())

  const reopened = unlog(done, 'curl', 3)
  expect(show(reopened)).toMatchObject({ name: 'Workout A', status: 'in progress' })
  expect(reopened.workouts[0]!.endedAt).toBeNull()
})

test('"Finish workout" ends it early, and ticking another set reopens it', () => {
  const finished = finish(log(noData, 'curl', 1))
  expect(show(finished)).toMatchObject({ name: 'Workout A', status: 'ended' })
  expect(finished.workouts[0]!.endedAt).toBe(friday.getTime())

  expect(show(log(finished, 'curl', 2)).status).toBe('in progress')
})

test('a forgotten workout ends at 3:00 am and the other one is next', () => {
  const saved = log(noData, 'curl', 1)

  expect(show(saved, at('2026-01-03T02:59:59'))).toMatchObject({ name: 'Workout A', status: 'in progress' })
  expect(show(saved, at('2026-01-03T03:00:00'))).toMatchObject({ name: 'Workout B', status: 'not started' })
})

test('a set ticked at 3:00 am on a screen still showing the old workout counts for that workout', () => {
  const saved = log(noData, 'curl', 1)
  const screen = show(saved, at('2026-01-03T02:59:59'))
  const later = applyChange(saved, logSet(saved, screen, 'curl', 2, at('2026-01-03T03:00:01'), zone))

  expect(later.workouts).toHaveLength(1)
})

test('A and B alternate by what was last done, however many days are missed', () => {
  let saved = logAll(noData, at('2026-01-02T18:00:00'))
  expect(show(saved, at('2026-01-05T18:00:00')).name).toBe('Workout B')
  expect(show(saved, at('2026-02-20T18:00:00')).name).toBe('Workout B')

  saved = finish(log(saved, 'split-squat', 1, at('2026-02-20T18:00:00')), at('2026-02-20T18:10:00'))
  expect(show(saved, at('2026-02-21T18:00:00')).name).toBe('Workout A')
})

test('the next workout can be started on the same day', () => {
  const evening = at('2026-01-02T20:00:00')
  const saved = logAll(noData)
  const next = workoutToShow(saved, evening, zone, {}, saved.workouts[0]!.id)
  expect(next).toMatchObject({ name: 'Workout B', status: 'not started' })

  const both = applyChange(saved, logSet(saved, next, 'split-squat', 1, evening, zone))
  expect(both.workouts.map(({ key }) => key)).toEqual(['A', 'B'])
  expect(show(both, evening)).toMatchObject({ name: 'Workout B', status: 'in progress' })
})

test('Workout B has the supersets, sets and rep ranges of the plan', () => {
  const workout = show(logAll(noData), at('2026-01-05T18:00:00'))

  expect(
    workout.supersets.map((superset) =>
      superset.map(({ exercise, sets }) => [
        exercise.name,
        sets.length,
        sets[0]!.target.repRange.min,
        sets[0]!.target.repRange.max,
        sets[0]!.weightKg,
      ]),
    ),
  ).toEqual([
    [['Split squat', 3, 8, 15, 6], ['Overhead press', 3, 8, 16, 6]],
    [['Two-arm bent-over row', 3, 8, 15, 8], ['Push-up', 3, 8, 25, null]],
    [['Romanian deadlift', 3, 8, 15, 10], ['One-leg calf raise', 3, 12, 25, null]],
  ])
})

test('a changed weight carries to the remaining sets, before and after reopening the app', () => {
  const squat = (saved: SavedData, drafts: Drafts) => exerciseIn(show(saved, friday, drafts), 'goblet-squat')
  const heavier = changeWeight({}, squat(noData, {}), 1, 1)
  expect(rows(noData, 'goblet-squat', heavier).map(([, kg]) => kg)).toEqual([12, 12, 12])

  const saved = log(noData, 'goblet-squat', 1, friday, heavier)
  expect(saved.sets[0]).toMatchObject({ weightKg: 12, target: { weightKg: 10 } })
  // Without drafts, as after reopening.
  expect(rows(saved, 'goblet-squat')).toEqual([
    [true, 12, 10],
    [false, 12, 10],
    [false, 12, 10],
  ])

  const lighter = changeWeight({}, squat(saved, {}), 2, -1)
  expect(rows(saved, 'goblet-squat', lighter).map(([, kg]) => kg)).toEqual([12, 10, 10])
})

test('a changed weight replaces earlier changes to later sets but not logged sets', () => {
  const squat = (saved: SavedData, drafts: Drafts) => exerciseIn(show(saved, friday, drafts), 'goblet-squat')
  const saved = log(noData, 'goblet-squat', 2)
  let drafts = changeWeight({}, squat(saved, {}), 3, 1)
  drafts = changeWeight(drafts, squat(saved, drafts), 1, -1)

  expect(rows(saved, 'goblet-squat', drafts).map(([, kg]) => kg)).toEqual([8, 10, 8])
})

test('a carried weight outlives reopening when a later set is ticked first', () => {
  const drafts = changeWeight({}, exerciseIn(show(noData), 'goblet-squat'), 1, 1)
  const saved = log(noData, 'goblet-squat', 2, friday, drafts)

  expect(rows(saved, 'goblet-squat')[2]).toEqual([false, 12, 10])
})

test('a changed weight carries past a set already logged at another weight', () => {
  const squat = (saved: SavedData, drafts: Drafts) => exerciseIn(show(saved, friday, drafts), 'goblet-squat')
  const saved = log(noData, 'goblet-squat', 2, friday, changeWeight({}, squat(noData, {}), 2, 1))
  let drafts = changeWeight({}, squat(saved, {}), 1, 1)
  drafts = changeWeight(drafts, squat(saved, drafts), 1, 1)

  expect(rows(saved, 'goblet-squat', drafts).map(([, kg]) => kg)).toEqual([14, 12, 14])
})

test('weight stays between 2 and 24 kg in 2 kg steps', () => {
  const change = (id: ExerciseId, step: 1 | -1, times: number) => {
    let drafts: Drafts = {}
    for (let i = 0; i < times; i++) {
      drafts = changeWeight(drafts, exerciseIn(show(noData, friday, drafts), id), 1, step)
    }
    return rows(noData, id, drafts)[0]![1]
  }

  expect(change('goblet-squat', 1, 1)).toBe(12)
  expect(change('goblet-squat', 1, 20)).toBe(24)
  expect(change('goblet-squat', -1, 20)).toBe(2)
})

test('changed reps apply to that set only and never drop below 1', () => {
  const press = (drafts: Drafts) => exerciseIn(show(noData, friday, drafts), 'floor-press')
  let drafts = changeReps({}, press({}), 1, 1)
  expect(rows(noData, 'floor-press', drafts).map(([, , reps]) => reps)).toEqual([9, 8, 8])

  for (let i = 0; i < 20; i++) drafts = changeReps(drafts, press(drafts), 1, -1)
  expect(rows(noData, 'floor-press', drafts)[0]![2]).toBe(1)
})

test('after a tick the superset partner is next, then the next unfinished exercise', () => {
  let saved = log(noData, 'goblet-squat', 1)
  expect(nextExercise(show(saved), 'goblet-squat')).toBe('lateral-raise')

  for (const number of [1, 2, 3]) saved = log(saved, 'lateral-raise', number)
  expect(nextExercise(show(saved), 'goblet-squat')).toBe('goblet-squat')

  for (const number of [2, 3]) saved = log(saved, 'goblet-squat', number)
  expect(nextExercise(show(saved), 'goblet-squat')).toBe('floor-press')

  // An exercise passed over earlier comes round again.
  let last = noData
  for (const id of ['romanian-deadlift', 'curl'] as const) {
    for (const number of [1, 2, 3]) last = log(last, id, number)
  }
  expect(nextExercise(show(last), 'curl')).toBe('goblet-squat')

  expect(nextExercise(show(logAll(noData)), 'curl')).toBeNull()
})
