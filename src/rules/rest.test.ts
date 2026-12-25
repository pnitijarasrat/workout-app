import { expect, test } from 'vitest'
import {
  addRest,
  applyChange,
  changeRestLength,
  endRest,
  type ExerciseId,
  finishWorkout,
  logSet,
  noData,
  restToShow,
  type SavedData,
  setBeep,
  unlogSet,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const at = (time: string, day = '2026-01-02') => new Date(`${day}T${time}+07:00`)
const start = at('18:00:00')

const workoutAt = (saved: SavedData, now: Date) => workoutToShow(saved, now, zone)
const restAt = (saved: SavedData, now: Date) => restToShow(saved, workoutAt(saved, now), now)

const tick = (saved: SavedData, id: ExerciseId, number: number, now = start) =>
  applyChange(saved, logSet(saved, workoutAt(saved, now), id, number, now, zone))

const untick = (saved: SavedData, id: ExerciseId, number: number, now = start) =>
  applyChange(saved, unlogSet(saved, workoutAt(saved, now), id, number))

function tickAll(saved: SavedData, now = start) {
  for (const { exercise, sets } of workoutAt(saved, now).supersets.flat()) {
    for (const { number } of sets) saved = tick(saved, exercise.id, number, now)
  }
  return saved
}

test('there is no rest before the first tick, which starts a full rest of 60 seconds', () => {
  expect(restAt(noData, start)).toBeNull()

  const saved = tick(noData, 'goblet-squat', 1)
  expect(restAt(saved, start)).toEqual({ status: 'resting', secondsLeft: 60 })
  expect(restAt(saved, at('18:00:14.500'))).toEqual({ status: 'resting', secondsLeft: 46 })
})

test('another tick restarts the full rest', () => {
  const saved = tick(tick(noData, 'goblet-squat', 1), 'lateral-raise', 1, at('18:00:40'))

  expect(restAt(saved, at('18:00:40'))).toEqual({ status: 'resting', secondsLeft: 60 })
})

test('unticking the set that started the rest cancels it; unticking another changes nothing', () => {
  const saved = tick(tick(noData, 'goblet-squat', 1), 'lateral-raise', 1)

  expect(restAt(untick(saved, 'goblet-squat', 1), start)).toEqual({ status: 'resting', secondsLeft: 60 })
  expect(restAt(untick(saved, 'lateral-raise', 1), start)).toBeNull()
})

test("the workout's last set starts no rest, even once it is reopened", () => {
  const done = tickAll(noData)

  expect(restAt(done, start)).toBeNull()
  expect(restAt(untick(done, 'goblet-squat', 1), start)).toBeNull()
})

test('a rest that has ended shows the next exercise and set', () => {
  const saved = tick(noData, 'goblet-squat', 1)
  expect(restAt(saved, at('18:00:59.999'))).toEqual({ status: 'resting', secondsLeft: 1 })

  const next = { status: 'done', next: { id: 'lateral-raise', name: 'Lateral raise', set: 1 } }
  expect(restAt(saved, at('18:01:00'))).toEqual(next)
  // Still there after a long time away.
  expect(restAt(saved, at('20:30:00'))).toEqual(next)

  const afterPartner = tick(saved, 'lateral-raise', 1, at('18:02:00'))
  expect(restAt(afterPartner, at('18:03:00'))).toEqual({
    status: 'done',
    next: { id: 'goblet-squat', name: 'Goblet squat', set: 2 },
  })
})

test('+30 s lengthens the current rest only', () => {
  let saved = tick(noData, 'goblet-squat', 1)
  saved = applyChange(saved, addRest(saved, at('18:00:20')))
  expect(restAt(saved, at('18:00:20'))).toEqual({ status: 'resting', secondsLeft: 70 })

  saved = tick(saved, 'lateral-raise', 1, at('18:00:30'))
  expect(restAt(saved, at('18:00:30'))).toEqual({ status: 'resting', secondsLeft: 60 })
})

test('+30 s tapped as the rest ends does not start it again', () => {
  const saved = tick(noData, 'goblet-squat', 1)

  expect(restAt(applyChange(saved, addRest(saved, at('18:01:00'))), at('18:01:00'))).toMatchObject({
    status: 'done',
  })
})

test('a rest can be skipped, and "Rest done" dismissed', () => {
  const saved = applyChange(tick(noData, 'goblet-squat', 1), endRest())

  expect(restAt(saved, at('18:00:10'))).toBeNull()
  expect(restAt(saved, at('18:01:00'))).toBeNull()
})

test('the rest ends with the workout: when finished early, and at 3:00 am', () => {
  const saved = tick(noData, 'goblet-squat', 1)
  const finished = applyChange(saved, finishWorkout(saved, workoutAt(saved, start), start))
  expect(restAt(finished, start)).toBeNull()

  const late = tick(noData, 'goblet-squat', 1, at('02:59:30', '2026-01-03'))
  expect(restAt(late, at('02:59:59', '2026-01-03'))).toMatchObject({ status: 'resting' })
  expect(restAt(late, at('03:00:00', '2026-01-03'))).toBeNull()
})

test('reopening a workout finished mid-rest brings back no rest', () => {
  let saved = tick(tick(noData, 'goblet-squat', 1), 'lateral-raise', 1)
  saved = applyChange(saved, finishWorkout(saved, workoutAt(saved, start), start))

  expect(restAt(untick(saved, 'goblet-squat', 1), start)).toBeNull()
})

test('the usual rest length moves in steps of 15 from 30 to 180 seconds', () => {
  const change = (step: 1 | -1, times: number) => {
    let saved = noData
    for (let i = 0; i < times; i++) saved = applyChange(saved, changeRestLength(saved, step))
    return saved.settings.restSeconds
  }

  expect(change(1, 0)).toBe(60)
  expect(change(1, 1)).toBe(75)
  expect(change(-1, 1)).toBe(45)
  expect(change(1, 20)).toBe(180)
  expect(change(-1, 20)).toBe(30)
})

test('a changed rest length applies from the next rest', () => {
  let saved = tick(noData, 'goblet-squat', 1)
  saved = applyChange(saved, changeRestLength(saved, 1))
  expect(restAt(saved, start)).toEqual({ status: 'resting', secondsLeft: 60 })

  saved = tick(saved, 'lateral-raise', 1)
  expect(restAt(saved, start)).toEqual({ status: 'resting', secondsLeft: 75 })
})

test('the beep is on until turned off, which keeps the rest length', () => {
  expect(noData.settings.beep).toBe(true)

  const longer = applyChange(noData, changeRestLength(noData, 1))
  const silent = applyChange(longer, setBeep(longer, false))
  expect(silent.settings).toMatchObject({ restSeconds: 75, beep: false })
  expect(applyChange(silent, setBeep(silent, true)).settings.beep).toBe(true)
})
