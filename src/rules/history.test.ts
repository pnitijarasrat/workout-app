import { expect, test } from 'vitest'
import {
  applyChange,
  changeCorrection,
  correctSet,
  type Drafts,
  type ExerciseId,
  finishWorkout,
  historyToShow,
  logSet,
  noData,
  type SavedData,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)
const friday = at('2026-01-02T18:00:00')
const sunday = at('2026-01-04T18:00:00')
const tuesday = at('2026-01-06T18:00:00')
const thursday = at('2026-01-08T18:00:00')

type Logged = Partial<Record<ExerciseId, [weightKg: number | null, reps: number][]>>

/** Logs sets in the workout that is next at that moment, and leaves it in progress. */
function start(saved: SavedData, now: Date, logged: Logged) {
  for (const [id, sets] of Object.entries(logged) as [ExerciseId, [number | null, number][]][]) {
    sets.forEach(([weightKg, reps], index) => {
      const drafts: Drafts = { [id]: { [index + 1]: { weightKg, reps } } }
      saved = applyChange(saved, logSet(saved, workoutToShow(saved, now, zone, drafts), id, index + 1, now, zone))
    })
  }
  return saved
}

function train(saved: SavedData, now: Date, logged: Logged) {
  const started = start(saved, now, logged)
  return applyChange(started, finishWorkout(started, workoutToShow(started, now, zone), now))
}

const pastWorkouts = (saved: SavedData, now: Date) =>
  historyToShow(saved, now, zone).workouts.map(({ name, day, exercises }) => [
    name,
    day,
    exercises.map(({ exercise, sets }) => [exercise.name, sets.map(({ weightKg, reps }) => [weightKg, reps])]),
  ])

test('past workouts are listed newest first, with their sets in the order of the plan', () => {
  let saved = train(noData, friday, { curl: [[4, 12]], 'goblet-squat': [[10, 12], [12, 10]] })
  saved = train(saved, sunday, { 'push-up': [[null, 9]] })

  expect(pastWorkouts(saved, sunday)).toEqual([
    ['Workout B', '2026-01-04', [['Push-up', [[null, 9]]]]],
    ['Workout A', '2026-01-02', [['Goblet squat', [[10, 12], [12, 10]]], ['Curl', [[4, 12]]]]],
  ])
})

test('there is no history before the first workout', () => {
  expect(historyToShow(noData, friday, zone)).toEqual({
    workouts: [],
    exercises: [],
    bodyWeight: { weighIns: [], canAdd: true },
    reminders: [],
  })
})

test('a workout in progress is not past until it is finished or its day ends', () => {
  const saved = start(noData, friday, { curl: [[4, 12]] })

  expect(historyToShow(saved, friday, zone)).toMatchObject({ workouts: [], exercises: [] })
  expect(pastWorkouts(saved, at('2026-01-03T03:00:00'))).toEqual([
    ['Workout A', '2026-01-02', [['Curl', [[4, 12]]]]],
  ])
})

const targetsOf = (saved: SavedData, id: ExerciseId, now: Date) =>
  workoutToShow(saved, now, zone)
    .supersets.flat()
    .find(({ exercise }) => exercise.id === id)!
    .sets.map(({ target }) => [target.weightKg, target.reps])

test('correcting a set in an earlier workout recalculates later targets', () => {
  let saved = train(noData, friday, { 'floor-press': [[8, 15], [8, 15], [8, 5]] })
  saved = train(saved, sunday, { 'push-up': [[null, 9]] })
  expect(targetsOf(saved, 'floor-press', tuesday)).toEqual([[8, 15], [8, 15], [8, 6]])

  const mistyped = historyToShow(saved, tuesday, zone).workouts[1]!.exercises[0]!.sets[2]!
  const corrected = applyChange(saved, correctSet(saved, mistyped, { weightKg: 8, reps: 15 }))

  expect(pastWorkouts(corrected, tuesday)[1]).toEqual([
    'Workout A',
    '2026-01-02',
    [['Floor press', [[8, 15], [8, 15], [8, 15]]]],
  ])
  expect(targetsOf(corrected, 'floor-press', tuesday)).toEqual([[10, 8], [10, 8], [10, 8]])
})

test('correcting a set keeps the target it was shown with, and changes nothing else', () => {
  const saved = train(noData, friday, { 'goblet-squat': [[10, 12], [10, 11]] })
  const [first, second] = saved.sets

  const corrected = applyChange(saved, correctSet(saved, first!, { weightKg: 12, reps: 13 }))

  expect(corrected.sets).toHaveLength(2)
  expect(corrected.sets).toContainEqual({ ...first!, weightKg: 12, reps: 13 })
  expect(corrected.sets).toContainEqual(second)
  expect({ ...corrected, sets: [] }).toEqual({ ...saved, sets: [] })
})

test('a set that has since been unticked is not brought back by a correction', () => {
  const saved = train(noData, friday, { curl: [[4, 12], [4, 12]] })
  const without = applyChange(saved, { deleteSet: saved.sets[0]! })

  expect(correctSet(without, saved.sets[0]!, { weightKg: 6, reps: 12 })).toEqual({})
})

test('a correction moves in the same steps and limits as logging', () => {
  expect(changeCorrection({ weightKg: 10, reps: 12 }, 'weight', 1)).toEqual({ weightKg: 12, reps: 12 })
  expect(changeCorrection({ weightKg: 24, reps: 12 }, 'weight', 1)).toEqual({ weightKg: 24, reps: 12 })
  expect(changeCorrection({ weightKg: 10, reps: 12 }, 'reps', -1)).toEqual({ weightKg: 10, reps: 11 })
  expect(changeCorrection({ weightKg: 10, reps: 1 }, 'reps', -1)).toEqual({ weightKg: 10, reps: 1 })
  expect(changeCorrection({ weightKg: null, reps: 9 }, 'weight', 1)).toEqual({ weightKg: null, reps: 9 })
})

const progressOf = (saved: SavedData, id: ExerciseId, now: Date) =>
  historyToShow(saved, now, zone).exercises.find(({ exercise }) => exercise.id === id)!

test("an exercise's progress has one point per workout, oldest first, whether done in A or B", () => {
  let saved = train(noData, friday, { 'romanian-deadlift': [[10, 8], [10, 9]] })
  saved = train(saved, sunday, { 'romanian-deadlift': [[10, 10]], 'push-up': [[null, 9]] })
  saved = train(saved, tuesday, { curl: [[4, 12]] })

  const points = progressOf(saved, 'romanian-deadlift', tuesday).points
  expect(points.map(({ day, sets }) => [day, sets.map(({ weightKg, reps }) => [weightKg, reps])])).toEqual([
    ['2026-01-02', [[10, 8], [10, 9]]],
    ['2026-01-04', [[10, 10]]],
  ])
  expect(historyToShow(saved, tuesday, zone).exercises.map(({ exercise }) => exercise.name)).toEqual([
    'Romanian deadlift',
    'Curl',
    'Push-up',
  ])
})

test('the line goes up with more reps, and with more weight even though reps start again', () => {
  let saved = train(noData, friday, { 'floor-press': [[8, 12], [8, 12]] })
  saved = train(saved, sunday, { 'push-up': [[null, 9]] })
  saved = train(saved, tuesday, { 'floor-press': [[8, 20], [8, 20]] })
  saved = train(saved, thursday, { 'push-up': [[null, 40]] })
  saved = train(saved, at('2026-01-10T18:00:00'), { 'floor-press': [[10, 8], [10, 8]] })

  const levels = progressOf(saved, 'floor-press', thursday).points.map(({ level }) => level)
  expect(levels).toHaveLength(3)
  expect(levels[1]).toBeGreaterThan(levels[0]!)
  expect(levels[2]).toBeGreaterThan(levels[1]!)
})

test("a bodyweight exercise's line is its reps", () => {
  let saved = train(noData, friday, { curl: [[4, 12]] })
  saved = train(saved, sunday, { 'push-up': [[null, 9], [null, 11]] })
  saved = train(saved, tuesday, { curl: [[4, 12]] })
  saved = train(saved, thursday, { 'push-up': [[null, 40]] })

  expect(progressOf(saved, 'push-up', thursday).points.map(({ level }) => level)).toEqual([10, 40])
})

test('sets of an exercise under way wait to be corrected, so that its targets stay fixed during the workout', () => {
  const past = train(noData, friday, { 'romanian-deadlift': [[10, 15], [10, 15], [10, 5]], curl: [[4, 12]] })
  const canCorrect = (saved: SavedData) =>
    historyToShow(saved, sunday, zone).workouts.at(-1)!.exercises.map((item) => [item.exercise.name, item.canCorrect])
  expect(canCorrect(past)).toEqual([['Romanian deadlift', true], ['Curl', true]])

  const underWay = start(past, sunday, { 'romanian-deadlift': [[10, 15]] })
  expect(canCorrect(underWay)).toEqual([['Romanian deadlift', false], ['Curl', true]])

  const ended = applyChange(underWay, finishWorkout(underWay, workoutToShow(underWay, sunday, zone), sunday))
  expect(canCorrect(ended)).toEqual([['Romanian deadlift', true], ['Curl', true]])
})
