import { expect, test } from 'vitest'
import {
  applyChange,
  type Drafts,
  type ExerciseId,
  logSet,
  noData,
  type SavedData,
  type WorkoutKey,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const firstDay = new Date('2026-01-02T18:00:00+07:00')
const later = (from: Date, days: number) => new Date(from.getTime() + days * 24 * 60 * 60 * 1000)

/** Reps for each set in order, with a weight if it isn't the one shown. Null skips the set. */
type Done = (number | [weightKg: number, reps: number] | null)[]

/** Two days after the last workout. */
const nextTime = ({ workouts }: SavedData) =>
  workouts.length ? later(new Date(Math.max(...workouts.map(({ startedAt }) => startedAt))), 2) : firstDay

const showNext = (saved: SavedData) => workoutToShow(saved, nextTime(saved), zone)

function logSets(saved: SavedData, now: Date, id: ExerciseId, done: Done) {
  done.forEach((set, index) => {
    if (set === null) return
    const number = index + 1
    const draft = Array.isArray(set) ? { weightKg: set[0], reps: set[1] } : { reps: set }
    const drafts: Drafts = { [id]: { [number]: draft } }
    const shown = workoutToShow(saved, now, zone, drafts)
    saved = applyChange(saved, logSet(saved, shown, id, number, now, zone))
  })
  return saved
}

const only: Record<WorkoutKey, ExerciseId> = { A: 'floor-press', B: 'two-arm-bent-over-row' }

/** Goes to the next workout of the given kind, doing one unrelated set in the other if it comes first. */
function goTo(saved: SavedData, key: WorkoutKey) {
  const next = showNext(saved).key
  return next === key ? saved : logSets(saved, nextTime(saved), only[next], [8])
}

/** Does the exercise once more, in the next workout of that kind. */
function train(saved: SavedData, id: ExerciseId, done: Done, key: WorkoutKey = 'A') {
  const ready = goTo(saved, key)
  return logSets(ready, nextTime(ready), id, done)
}

function exerciseIn(workout: ReturnType<typeof showNext>, id: ExerciseId) {
  const { sets, reason } = workout.supersets.flat().find(({ exercise }) => exercise.id === id)!
  return {
    weightKg: sets.map(({ target }) => target.weightKg),
    reps: sets.map(({ target }) => target.reps),
    prefilled: sets.map(({ weightKg, reps }) => [weightKg, reps]),
    reason,
  }
}

const next = (saved: SavedData, id: ExerciseId, key: WorkoutKey = 'A') =>
  exerciseIn(showNext(goTo(saved, key)), id)

test('the first time, an exercise shows its rep range and starting weight, not exact targets', () => {
  expect(next(noData, 'goblet-squat')).toEqual({
    weightKg: [10, 10, 10],
    reps: [null, null, null],
    prefilled: [[10, 10], [10, 10], [10, 10]],
    reason: 'First time: aim for 10-20 reps on every set.',
  })
})

test('after the first time, each set aims for one more rep than was logged', () => {
  expect(next(train(noData, 'goblet-squat', [14, 12, 9]), 'goblet-squat')).toEqual({
    weightKg: [10, 10, 10],
    reps: [15, 13, 10],
    prefilled: [[10, 15], [10, 13], [10, 10]],
    reason: 'One more rep than last time.',
  })
})

test('a set skipped the first time still shows the rep range', () => {
  const saved = train(noData, 'goblet-squat', [14, null, 12])
  expect(next(saved, 'goblet-squat').reps).toEqual([15, null, 13])

  expect(next(train(saved, 'goblet-squat', [15, 11, 13]), 'goblet-squat').reps).toEqual([16, 12, 14])
})

test('a met or beaten target adds a rep to what was logged; missed and skipped sets keep theirs', () => {
  const saved = train(noData, 'goblet-squat', [12, 12, 12])
  expect(next(saved, 'goblet-squat').reps).toEqual([13, 13, 13])

  expect(next(train(saved, 'goblet-squat', [13, 15, 11]), 'goblet-squat')).toMatchObject({
    reps: [14, 16, 13],
    reason: 'One more rep on some sets. The rest keep their target.',
  })
  expect(next(train(saved, 'goblet-squat', [null, 13, null]), 'goblet-squat').reps).toEqual([13, 14, 13])
  expect(next(train(saved, 'goblet-squat', [5, 5, 5]), 'goblet-squat')).toMatchObject({
    weightKg: [10, 10, 10],
    reps: [13, 13, 13],
    reason: 'Same targets as last time. Reach 20 on every set to add 2 kg.',
  })
})

test('a skipped exercise keeps its targets', () => {
  const saved = train(noData, 'goblet-squat', [12, 12, 12])
  const skipped = train(saved, 'curl', [12, 12, 12])

  expect(next(skipped, 'goblet-squat').reps).toEqual([13, 13, 13])
})

test('targets stop at the top until every set is there', () => {
  const saved = train(noData, 'goblet-squat', [20, 22, 18])

  expect(next(saved, 'goblet-squat')).toMatchObject({ weightKg: [10, 10, 10], reps: [20, 20, 19] })
})

const inWorkout: Partial<Record<ExerciseId, WorkoutKey>> = {
  'split-squat': 'B',
  'overhead-press': 'B',
  'push-up': 'B',
  'one-leg-calf-raise': 'B',
}
const nextAfter = (id: ExerciseId, ...times: Done[]) => {
  const key = inWorkout[id] ?? 'A'
  return next(times.reduce((saved, done) => train(saved, id, done, key), noData), id, key)
}

test('every set at the top adds 2 kg and returns reps to the bottom, from the first time on', () => {
  const heavier = {
    weightKg: [12, 12, 12],
    reps: [10, 10, 10],
    reason: 'Every set reached 20 last time, so 2 kg heavier.',
  }
  expect(nextAfter('goblet-squat', [20, 20, 23])).toMatchObject(heavier)
  expect(nextAfter('goblet-squat', [19, 19, 19], [20, 20, 20])).toMatchObject(heavier)
})

test('a skipped set keeps the weight from going up', () => {
  expect(nextAfter('goblet-squat', [19, 19, 19], [20, 20, null])).toMatchObject({
    weightKg: [10, 10, 10],
    reps: [20, 20, 20],
  })
})

test('most sets below the bottom the first time makes it 2 kg lighter, from the bottom', () => {
  expect(nextAfter('goblet-squat', [10, 9, 8])).toMatchObject({
    weightKg: [8, 8, 8],
    reps: [10, 10, 10],
    reason: 'Most sets were below 10 last time, so 2 kg lighter.',
  })
  // One set of three is not most.
  expect(nextAfter('goblet-squat', [11, 10, 8])).toMatchObject({ weightKg: [10, 10, 10], reps: [12, 11, 9] })
})

test('with no lighter weight, a very low first time only returns reps to the bottom', () => {
  const reason = 'Most sets were below 12 last time, so aim for 12.'
  expect(nextAfter('lateral-raise', [8, 7, 6])).toMatchObject({ weightKg: [2, 2, 2], reps: [12, 12, 12], reason })
  expect(nextAfter('one-leg-calf-raise', [8, 7, 6])).toMatchObject({
    weightKg: [null, null, null],
    reps: [12, 12, 12],
    reason,
  })
})

test.each([
  ['lateral-raise', 2, 30, 12],
  ['curl', 4, 25, 10],
  ['overhead-press', 6, 21, 8],
] as const)('%s at %i kg needs %i reps on every set to go up', (id, startKg, needed, bottom) => {
  const short = needed - 1
  expect(nextAfter(id, [short, needed, needed])).toMatchObject({
    weightKg: [startKg, startKg, startKg],
    reps: [needed, needed, needed],
    reason: `Light weights need extra reps: reach ${needed} on every set to add 2 kg.`,
  })
  expect(nextAfter(id, [needed, needed, needed])).toMatchObject({
    weightKg: [startKg + 2, startKg + 2, startKg + 2],
    reps: [bottom, bottom, bottom],
  })
})

test('leg exercises at 6 kg and upper-body lifts above 6 kg need only the normal top', () => {
  expect(nextAfter('split-squat', [15, 15, 15]).weightKg).toEqual([8, 8, 8])
  expect(nextAfter('floor-press', [15, 15, 15]).weightKg).toEqual([10, 10, 10])
})

test('on bodyweight or at 24 kg, reps build past the range to 30', () => {
  const reason = 'With no heavier weight, reps build to 30.'
  expect(nextAfter('push-up', [25, 25, 25])).toMatchObject({
    weightKg: [null, null, null],
    reps: [26, 26, 26],
    reason,
  })
  expect(nextAfter('goblet-squat', [[24, 20], [24, 20], [24, 20]], [21, 21, 21])).toMatchObject({
    weightKg: [24, 24, 24],
    reps: [22, 22, 22],
    reason,
  })
  // Within the range there is nothing to explain.
  expect(nextAfter('push-up', [12, 12, 12]).reason).toBe('One more rep than last time.')
})

test('at 30 reps on every set with no heavier weight, the target stays at 30', () => {
  const stays = { reps: [30, 30, 30], reason: 'Every set reached 30, so the target stays there.' }
  expect(nextAfter('push-up', [30, 31, 30])).toMatchObject({ weightKg: [null, null, null], ...stays })
  expect(nextAfter('goblet-squat', [[24, 30], [24, 30], [24, 30]])).toMatchObject({ weightKg: [24, 24, 24], ...stays })
})

test('one very low result after the first time changes nothing', () => {
  expect(nextAfter('goblet-squat', [12, 12, 12], [5, 5, 5])).toMatchObject({
    weightKg: [10, 10, 10],
    reps: [13, 13, 13],
  })
})

test('a weight changed for the whole exercise becomes its weight, and reps build from what was logged', () => {
  const saved = train(noData, 'goblet-squat', [17, 17, 17])

  expect(next(train(saved, 'goblet-squat', [[12, 13], [12, 12], [12, 11]]), 'goblet-squat')).toMatchObject({
    weightKg: [12, 12, 12],
    reps: [14, 13, 12],
    reason: 'You changed to 12 kg last time, so targets build from there.',
  })
})

test('a weight changed mid-exercise: the weight of most sets wins, and other sets take its lowest reps', () => {
  const saved = train(noData, 'goblet-squat', [13, 13, 13])

  expect(next(train(saved, 'goblet-squat', [14, [12, 12], [12, 10]]), 'goblet-squat')).toMatchObject({
    weightKg: [12, 12, 12],
    reps: [10, 13, 11],
  })
  // Most sets stayed at the usual weight, so met and missed targets count as usual.
  expect(next(train(saved, 'goblet-squat', [14, 12, [8, 20]]), 'goblet-squat')).toMatchObject({
    weightKg: [10, 10, 10],
    reps: [15, 14, 12],
    reason: 'Targets build from your 10 kg sets last time.',
  })
})

test("when every set's weight differs, the last set's weight wins", () => {
  const saved = train(noData, 'goblet-squat', [[14, 10], [12, 11], [10, 15]])

  expect(next(saved, 'goblet-squat')).toMatchObject({ weightKg: [10, 10, 10], reps: [15, 15, 16] })
})

test('a set at another weight does not help the weight go up', () => {
  const saved = train(noData, 'goblet-squat', [[8, 20], [10, 20], [10, 20]])

  expect(next(saved, 'goblet-squat')).toMatchObject({ weightKg: [10, 10, 10], reps: [20, 20, 20] })
})

test('leaving a light weight brings unfinished targets back within the normal range', () => {
  const saved = train(train(noData, 'overhead-press', [20, 20, 20], 'B'), 'overhead-press', [[8, 16], [8, 9], null], 'B')

  expect(next(saved, 'overhead-press', 'B')).toMatchObject({ weightKg: [8, 8, 8], reps: [16, 10, 16] })
})

test('history is shared between workouts A and B', () => {
  const inA = train(noData, 'romanian-deadlift', [10, 10, 10], 'A')
  expect(next(inA, 'romanian-deadlift', 'B').reps).toEqual([11, 11, 11])

  const inB = train(inA, 'romanian-deadlift', [11, 11, 11], 'B')
  expect(next(inB, 'romanian-deadlift', 'A').reps).toEqual([12, 12, 12])
})

test('targets stay fixed during a workout, and only a changed weight carries forward', () => {
  const before = goTo(train(noData, 'goblet-squat', [12, 13, 14]), 'A')
  const now = nextTime(before)
  const during = logSets(before, now, 'goblet-squat', [[12, 20]])
  const shown = exerciseIn(workoutToShow(during, now, zone), 'goblet-squat')

  expect(shown.reps).toEqual([13, 14, 15])
  expect(shown.weightKg).toEqual([10, 12, 12])
  expect(shown.prefilled).toEqual([[12, 20], [12, 14], [12, 15]])
  expect(shown.reason).toBe('One more rep than last time.')
})

test('each set is saved with the exact target shown', () => {
  const saved = train(train(noData, 'goblet-squat', [12, 13, 14]), 'goblet-squat', [10])

  expect(saved.sets.at(-1)).toMatchObject({
    reps: 10,
    target: { weightKg: 10, reps: 13, repRange: { min: 10, max: 20 } },
  })
})

test('targets come from what was logged, not the targets saved with it, so correcting a set corrects them', () => {
  const saved = train(train(noData, 'goblet-squat', [18, 12, 12]), 'goblet-squat', [13, 13, 13])
  expect(next(saved, 'goblet-squat').reps).toEqual([19, 14, 14])

  const corrected = applyChange(saved, { putSet: { ...saved.sets[0]!, reps: 12 } })
  expect(next(corrected, 'goblet-squat').reps).toEqual([14, 14, 14])
})

test('most sets below the bottom twice in a row makes it 2 kg lighter, at the top of the range', () => {
  const low: Done = [9, 8, 12]
  expect(nextAfter('goblet-squat', [12, 12, 12], low, low)).toEqual({
    weightKg: [8, 8, 8],
    reps: [20, 20, 20],
    prefilled: [[8, 20], [8, 20], [8, 20]],
    reason:
      'Most sets were below 10 two times in a row, so 2 kg lighter. Reach 25 on every set to go heavier again.',
  })
  // A better result in between starts the count again.
  expect(nextAfter('goblet-squat', [12, 12, 12], low, [9, 10, 10], low).weightKg).toEqual([10, 10, 10])
})

const veryLow: Done = [5, 5, 5]

test('after stepping back, every set needs 5 more reps than before to go heavier again', () => {
  const steppedBack: Done[] = [[12, 12, 12], veryLow, veryLow]
  expect(nextAfter('goblet-squat', ...steppedBack, [20, 20, 20])).toMatchObject({
    weightKg: [8, 8, 8],
    reps: [21, 21, 21],
    reason: 'You stepped back to 8 kg, so reach 25 on every set to add 2 kg.',
  })
  const heavierAgain: Done[] = [...steppedBack, [25, 25, 25]]
  expect(nextAfter('goblet-squat', ...heavierAgain)).toMatchObject({ weightKg: [10, 10, 10], reps: [10, 10, 10] })

  // Stepping back a second time adds 5 more.
  const again: Done[] = [...heavierAgain, veryLow, veryLow]
  expect(nextAfter('goblet-squat', ...again, [25, 25, 25]).weightKg).toEqual([8, 8, 8])
  expect(nextAfter('goblet-squat', ...again, [30, 30, 30]).weightKg).toEqual([10, 10, 10])
  // Never more than 30.
  const third: Done[] = [...again, [30, 30, 30], veryLow, veryLow]
  expect(nextAfter('goblet-squat', ...third, [30, 30, 30]).weightKg).toEqual([10, 10, 10])
})

test('the 5 more reps come on top of those a light upper-body lift already needs', () => {
  const heavy: Done = [[8, 10], [8, 10], [8, 10]]
  const steppedBack: Done[] = [heavy, veryLow, veryLow]
  expect(nextAfter('overhead-press', ...steppedBack)).toMatchObject({ weightKg: [6, 6, 6], reps: [16, 16, 16] })
  expect(nextAfter('overhead-press', ...steppedBack, [25, 25, 25]).weightKg).toEqual([6, 6, 6])
  expect(nextAfter('overhead-press', ...steppedBack, [26, 26, 26]).weightKg).toEqual([8, 8, 8])
})

test('a very low result counts towards only one step lighter', () => {
  expect(nextAfter('goblet-squat', [12, 12, 12], veryLow, veryLow, veryLow).weightKg).toEqual([8, 8, 8])
  expect(nextAfter('goblet-squat', veryLow, veryLow).weightKg).toEqual([8, 8, 8])
  expect(nextAfter('goblet-squat', veryLow, veryLow, veryLow).weightKg).toEqual([6, 6, 6])
})

test('skipping an exercise does not break up two very low results; one low set of three is not one', () => {
  const once = train(train(noData, 'goblet-squat', [12, 12, 12]), 'goblet-squat', veryLow)
  const skipped = train(once, 'curl', [12, 12, 12])
  expect(next(train(skipped, 'goblet-squat', veryLow), 'goblet-squat').weightKg).toEqual([8, 8, 8])
  expect(next(train(once, 'goblet-squat', [5, null, null]), 'goblet-squat').weightKg).toEqual([10, 10, 10])
})

test('with no lighter weight, two very low results suggest an easier swap if the list has one', () => {
  expect(nextAfter('push-up', [12, 12, 12], [7, 7, 14], veryLow)).toMatchObject({
    weightKg: [null, null, null],
    reps: [13, 13, 15],
    reason: 'Most sets were below 8 two times in a row. An easier swap: Hands-raised push-up.',
  })
  expect(nextAfter('one-leg-calf-raise', veryLow, veryLow)).toMatchObject({
    reps: [12, 12, 12],
    reason: 'Most sets were below 12 two times in a row. An easier swap: Two-leg raise.',
  })
})

test('with no lighter weight and no easier swap, two very low results keep the target', () => {
  expect(nextAfter('lateral-raise', [14, 14, 14], veryLow, [5, 5, 20])).toMatchObject({
    weightKg: [2, 2, 2],
    reps: [15, 15, 15],
    reason: 'Most sets were below 12 two times in a row. There is no lighter weight, so the targets stay.',
  })
})

/** The exercise's next workout, that many days after the last one saved, which must have included it. */
const afterDays = (saved: SavedData, days: number, id: ExerciseId) => {
  const lastAt = Math.max(...saved.workouts.map(({ startedAt }) => startedAt))
  return { ready: goTo(saved, inWorkout[id] ?? 'A'), now: later(new Date(lastAt), days) }
}
const nextAfterDays = (saved: SavedData, days: number, id: ExerciseId) => {
  const { ready, now } = afterDays(saved, days, id)
  return exerciseIn(workoutToShow(ready, now, zone), id)
}
const trainAfterDays = (saved: SavedData, days: number, id: ExerciseId, done: Done) => {
  const { ready, now } = afterDays(saved, days, id)
  return logSets(ready, now, id, done)
}

test('a gap of up to 2 weeks changes nothing', () => {
  const saved = train(noData, 'goblet-squat', [12, 13, 14])

  // Later in the evening than last time is still 2 weeks.
  expect(nextAfterDays(saved, 14.1, 'goblet-squat')).toMatchObject({
    weightKg: [10, 10, 10],
    reps: [13, 14, 15],
    reason: 'One more rep than last time.',
  })
})

test('a gap of over 2 and up to 6 weeks keeps the weight, with reps from the bottom', () => {
  const saved = train(noData, 'goblet-squat', [12, 13, 14])
  const eased = {
    weightKg: [10, 10, 10],
    reps: [10, 10, 10],
    reason: 'After a break of over 2 weeks, reps start from 10 again.',
  }
  expect(nextAfterDays(saved, 15, 'goblet-squat')).toMatchObject(eased)
  expect(nextAfterDays(saved, 42.1, 'goblet-squat')).toMatchObject(eased)
})

test('a gap of over 6 weeks takes off 2 kg, with reps from the bottom', () => {
  const reason = 'After a break of over 6 weeks, 2 kg comes off and reps start from 10 again.'
  const saved = train(noData, 'goblet-squat', [12, 13, 14])
  expect(nextAfterDays(saved, 43, 'goblet-squat')).toMatchObject({ weightKg: [8, 8, 8], reps: [10, 10, 10], reason })

  const heaviest = train(noData, 'goblet-squat', [[24, 12], [24, 12], [24, 12]])
  expect(nextAfterDays(heaviest, 43, 'goblet-squat')).toMatchObject({ weightKg: [22, 22, 22], reason })
})

test('at 2 kg or bodyweight, only reps ease off after over 6 weeks', () => {
  const reason = 'After a break of over 6 weeks, reps start from 12 again.'
  const raise = train(noData, 'lateral-raise', [15, 15, 15])
  expect(nextAfterDays(raise, 43, 'lateral-raise')).toMatchObject({ weightKg: [2, 2, 2], reps: [12, 12, 12], reason })

  const calves = train(noData, 'one-leg-calf-raise', [15, 15, 15], 'B')
  expect(nextAfterDays(calves, 43, 'one-leg-calf-raise')).toMatchObject({
    weightKg: [null, null, null],
    reps: [12, 12, 12],
    reason,
  })
})

test('a break comes on top of a weight change, and the reason gives both', () => {
  const top = train(noData, 'goblet-squat', [20, 20, 20])
  expect(nextAfterDays(top, 15, 'goblet-squat')).toMatchObject({
    weightKg: [12, 12, 12],
    reps: [10, 10, 10],
    reason:
      'Every set reached 20 last time, so 2 kg heavier. After a break of over 2 weeks, reps start from 10 again.',
  })
  expect(nextAfterDays(top, 43, 'goblet-squat').weightKg).toEqual([10, 10, 10])

  const steppedBack = train(train(train(noData, 'goblet-squat', [12, 12, 12]), 'goblet-squat', veryLow), 'goblet-squat', veryLow)
  expect(nextAfterDays(steppedBack, 15, 'goblet-squat')).toMatchObject({ weightKg: [8, 8, 8], reps: [10, 10, 10] })
})

test('a break is counted for each exercise, whatever else was done meanwhile', () => {
  let saved = train(noData, 'goblet-squat', [12, 12, 12])
  for (let count = 0; count < 5; count++) saved = train(saved, 'curl', [12, 12, 12])

  expect(next(saved, 'goblet-squat').reps).toEqual([10, 10, 10])
  expect(next(saved, 'curl').reps).toEqual([13, 13, 13])
})

test('after a break, targets build from the eased ones', () => {
  const saved = train(noData, 'goblet-squat', [15, 15, 15])
  const back = trainAfterDays(saved, 43, 'goblet-squat', [10, 11, 9])

  expect(next(back, 'goblet-squat')).toMatchObject({ weightKg: [8, 8, 8], reps: [11, 12, 10] })
})

test('eased targets stay fixed during the workout', () => {
  const now = later(firstDay, 20)
  const before = goTo(train(noData, 'goblet-squat', [15, 15, 15]), 'A')
  const during = logSets(before, now, 'goblet-squat', [10])

  expect(exerciseIn(workoutToShow(during, now, zone), 'goblet-squat')).toMatchObject({
    reps: [10, 10, 10],
    reason: 'After a break of over 2 weeks, reps start from 10 again.',
  })
})

test('a break of over 2 weeks restarts the count of very low results', () => {
  const once = train(train(noData, 'goblet-squat', [12, 12, 12]), 'goblet-squat', veryLow)

  expect(next(trainAfterDays(once, 14, 'goblet-squat', veryLow), 'goblet-squat').weightKg).toEqual([8, 8, 8])
  const afterBreak = trainAfterDays(once, 15, 'goblet-squat', veryLow)
  expect(next(afterBreak, 'goblet-squat').weightKg).toEqual([10, 10, 10])
  expect(next(train(afterBreak, 'goblet-squat', veryLow), 'goblet-squat').weightKg).toEqual([8, 8, 8])
})

test('very low sets count at any weight, so lowering it mid-exercise does not hide them', () => {
  const lowering: Done = [5, [8, 5], [6, 5]]
  expect(nextAfter('goblet-squat', [12, 12, 12], veryLow, lowering)).toMatchObject({
    weightKg: [4, 4, 4],
    reps: [20, 20, 20],
  })
})

test('a partly logged exercise neither adds to nor clears the count of very low results', () => {
  expect(nextAfter('goblet-squat', [12, 12, 12], veryLow, [5, null, null]).weightKg).toEqual([10, 10, 10])
  expect(nextAfter('goblet-squat', [12, 12, 12], veryLow, [5, null, null], veryLow).weightKg).toEqual([8, 8, 8])
  // Two good sets of three are enough to clear it.
  expect(nextAfter('goblet-squat', [12, 12, 12], veryLow, [13, 13, null], veryLow).weightKg).toEqual([10, 10, 10])
})

test('going down to the lightest weight by hand builds targets from there before saying there is none lighter', () => {
  const start: Done = [[4, 15], [4, 15], [4, 15]]
  const byHand: Done = [[2, 5], [2, 5], [2, 5]]
  expect(nextAfter('lateral-raise', start, veryLow, byHand)).toMatchObject({
    weightKg: [2, 2, 2],
    reps: [6, 6, 6],
    reason: 'You changed to 2 kg last time, so targets build from there.',
  })
  expect(nextAfter('lateral-raise', start, veryLow, byHand, veryLow).reason).toBe(
    'Most sets were below 12 two times in a row. There is no lighter weight, so the targets stay.',
  )
})
