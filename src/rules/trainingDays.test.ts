import { expect, test } from 'vitest'
import {
  applyChange,
  finishWorkout,
  logSet,
  nextWorkoutToShow,
  noData,
  type SavedData,
  toggleTrainingDay,
  workoutToShow,
} from './index'

const zone = 'UTC'
/** An evening in January 2026. The 2nd is a Friday, and the 5th a Monday. */
const jan = (date: number, time = '18:00') => new Date(`2026-01-${String(date).padStart(2, '0')}T${time}:00Z`)

const start = (saved: SavedData, now: Date) =>
  applyChange(saved, logSet(saved, workoutToShow(saved, now, zone), firstExercise(saved, now), 1, now, zone))

const firstExercise = (saved: SavedData, now: Date) =>
  workoutToShow(saved, now, zone).supersets[0]![0]!.exercise.id

const train = (saved: SavedData, now: Date) => {
  const started = start(saved, now)
  return applyChange(started, finishWorkout(started, workoutToShow(started, now, zone), now))
}

const nextAt = (saved: SavedData, now: Date, leftId: string | null = null) =>
  nextWorkoutToShow(saved, workoutToShow(saved, now, zone, {}, leftId), now, zone)

test('the first workout is A, on the first Monday, Wednesday or Friday from today on', () => {
  expect(nextAt(noData, jan(2))).toMatchObject({ key: 'A', day: '2026-01-02', daysAway: 0 })
  expect(nextAt(noData, jan(3))).toMatchObject({ key: 'A', day: '2026-01-05', daysAway: 2 })
  expect(nextAt(noData, jan(4))).toMatchObject({ key: 'A', day: '2026-01-05', daysAway: 1 })
  expect(nextAt(noData, jan(6))).toMatchObject({ key: 'A', day: '2026-01-07', daysAway: 1 })
})

test('a missed workout moves to the next training day, still as the same workout', () => {
  const saved = train(noData, jan(2))

  expect(nextAt(saved, jan(5))).toMatchObject({ key: 'B', day: '2026-01-05' })
  // The day lasts until 3:00 am.
  expect(nextAt(saved, jan(6, '02:59'))).toMatchObject({ key: 'B', day: '2026-01-05' })
  expect(nextAt(saved, jan(6, '03:00'))).toMatchObject({ key: 'B', day: '2026-01-07' })
})

test('once a workout has ended, the next is the other one on a later training day', () => {
  const saved = train(noData, jan(2))
  const next = { key: 'B', day: '2026-01-05', daysAway: 3 }

  expect(nextAt(saved, jan(2, '19:00'))).toMatchObject(next)
  // The same after moving on to Workout B.
  expect(nextAt(saved, jan(2, '19:00'), saved.workouts[0]!.id)).toMatchObject(next)
})

test('nothing is next while a workout is in progress', () => {
  expect(nextAt(start(noData, jan(2)), jan(2, '18:10'))).toBeNull()
})

test('after flying west to the day before, the next workout still follows the last one', () => {
  const tokyo = 'Asia/Tokyo'
  const honolulu = 'Pacific/Honolulu'
  const now = new Date('2026-01-05T00:00:00Z') // Monday 9:00 am in Tokyo, Sunday 2:00 pm in Honolulu.
  let saved = applyChange(noData, logSet(noData, workoutToShow(noData, now, tokyo), 'goblet-squat', 1, now, tokyo))
  saved = applyChange(saved, finishWorkout(saved, workoutToShow(saved, now, tokyo), now))

  const shown = workoutToShow(saved, now, honolulu)
  expect(nextWorkoutToShow(saved, shown, now, honolulu)).toMatchObject({ key: 'B', day: '2026-01-07', daysAway: 3 })
})

test('a rest day is suggested the day after a workout and before a second one the same day, but no later', () => {
  const saved = train(noData, jan(3)) // A Saturday, which is no training day.

  expect(nextAt(noData, jan(3))).toMatchObject({ suggestRest: false })
  expect(nextAt(saved, jan(3, '19:00'))).toMatchObject({ suggestRest: false })
  expect(nextAt(saved, jan(3, '19:00'), saved.workouts[0]!.id)).toMatchObject({ suggestRest: true })
  expect(nextAt(saved, jan(4))).toMatchObject({ suggestRest: true })
  expect(nextAt(saved, jan(5))).toMatchObject({ day: '2026-01-05', suggestRest: false })
})

test('training the day before a training day keeps that day, and only suggests rest', () => {
  const saved = train(noData, jan(4))

  expect(nextAt(saved, jan(5))).toMatchObject({ key: 'B', day: '2026-01-05', suggestRest: true })
  expect(workoutToShow(start(saved, jan(5)), jan(5), zone)).toMatchObject({ key: 'B', status: 'in progress' })
})

test('changed training days move the next workout, and stay in the order of the week', () => {
  let saved = applyChange(noData, toggleTrainingDay(noData, 'Tuesday'))
  expect(saved.settings.trainingDays).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Friday'])
  expect(nextAt(saved, jan(6))).toMatchObject({ day: '2026-01-06' })

  saved = applyChange(saved, toggleTrainingDay(saved, 'Monday'))
  expect(nextAt(saved, jan(3))).toMatchObject({ day: '2026-01-06' })
})

test('the last training day cannot be removed, and comes round a week later', () => {
  let saved = noData
  for (const day of ['Monday', 'Wednesday', 'Friday'] as const) {
    saved = applyChange(saved, toggleTrainingDay(saved, day))
  }
  expect(saved.settings.trainingDays).toEqual(['Friday'])
  expect(nextAt(train(saved, jan(2)), jan(2, '19:00'))).toMatchObject({ day: '2026-01-09', daysAway: 7 })
})
