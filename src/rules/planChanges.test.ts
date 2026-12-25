import { expect, test } from 'vitest'
import {
  applyChange,
  changeEdit,
  type Drafts,
  editExercise,
  type ExerciseId,
  finishWorkout,
  logSet,
  noData,
  type SavedData,
  swapExercise,
  unlogSet,
  type WorkoutKey,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const firstDay = new Date('2026-01-02T18:00:00+07:00')
const day = 24 * 60 * 60 * 1000

/** Two days after the last workout. */
const nextTime = ({ workouts }: SavedData) =>
  workouts.length ? new Date(Math.max(...workouts.map(({ startedAt }) => startedAt)) + 2 * day) : firstDay

const show = (saved: SavedData, now = nextTime(saved)) => workoutToShow(saved, now, zone)

const itemIn = (workout: ReturnType<typeof show>, id: ExerciseId) => {
  const item = workout.supersets.flat().find(({ exercise }) => exercise.id === id)
  if (!item) throw new Error(`${workout.name} has no ${id}`)
  return item
}

const idsIn = (saved: SavedData, now = nextTime(saved)) =>
  show(saved, now).supersets.map((superset) => superset.map(({ exercise }) => exercise.id))

/** Sets are reps, or weight and reps. */
type Done = (number | [weightKg: number, reps: number])[]

function log(saved: SavedData, id: ExerciseId, done: Done, now = nextTime(saved)) {
  done.forEach((set, index) => {
    const draft = Array.isArray(set) ? { weightKg: set[0], reps: set[1] } : { reps: set }
    const drafts: Drafts = { [id]: { [index + 1]: draft } }
    saved = applyChange(saved, logSet(saved, workoutToShow(saved, now, zone, drafts), id, index + 1, now, zone))
  })
  return saved
}

const only: Record<WorkoutKey, ExerciseId> = { A: 'curl', B: 'overhead-press' }

/** Goes to the next workout of that kind, doing one unrelated set in the other if it comes first. */
const goTo = (saved: SavedData, key: WorkoutKey) => {
  const next = show(saved).key
  return next === key ? saved : log(saved, only[next], [10])
}

const train = (saved: SavedData, id: ExerciseId, done: Done, key: WorkoutKey = 'A') => log(goTo(saved, key), id, done)

const swap = (saved: SavedData, from: ExerciseId, to: ExerciseId, now = nextTime(saved)) =>
  applyChange(saved, swapExercise(saved, itemIn(show(saved, now), from), to, now))

const edit = (
  saved: SavedData,
  id: ExerciseId,
  setCount: number,
  [min, max]: [number, number],
  now = nextTime(saved),
) => {
  const item = itemIn(show(saved, now), id)
  return applyChange(saved, editExercise(saved, item, { setCount, repRange: { min, max } }, now))
}

const targets = (saved: SavedData, id: ExerciseId, now = nextTime(saved)) => {
  const { sets, reason } = itemIn(show(saved, now), id)
  return {
    weightKg: sets[0]!.target.weightKg,
    reps: sets.map(({ target }) => target.reps),
    range: [sets[0]!.target.repRange.min, sets[0]!.target.repRange.max],
    reason,
  }
}

const swapsOf = (saved: SavedData, id: ExerciseId) =>
  itemIn(show(saved), id).swaps.map((exercise) => exercise.id)

test('swap offers the fixed list, and once swapped also the way back to the original', () => {
  expect(swapsOf(noData, 'goblet-squat')).toEqual(['two-dumbbell-squat', 'reverse-lunge'])

  const swapped = swap(noData, 'goblet-squat', 'reverse-lunge')
  expect(swapsOf(swapped, 'reverse-lunge')).toEqual(['goblet-squat', 'two-dumbbell-squat'])
  expect(idsIn(swap(swapped, 'reverse-lunge', 'goblet-squat'))).toEqual(idsIn(noData))
})

test('a swapped-in exercise takes the place, sets and rep range, in that workout only', () => {
  const saved = swap(noData, 'romanian-deadlift', 'one-leg-deadlift')

  expect(idsIn(saved)).toEqual([
    ['goblet-squat', 'lateral-raise'],
    ['floor-press', 'one-arm-row'],
    ['one-leg-deadlift', 'curl'],
  ])
  expect(targets(saved, 'one-leg-deadlift')).toEqual({
    weightKg: 6,
    reps: [null, null, null],
    range: [8, 15],
    reason: 'First time: aim for 8-15 reps on every set.',
  })
  expect(idsIn(goTo(saved, 'B')).flat()).toContain('romanian-deadlift')
  // It stays until changed again.
  expect(idsIn(goTo(goTo(saved, 'B'), 'A')).flat()).toContain('one-leg-deadlift')
})

test('push-ups, floor press and sliding leg curls bring their own rep range, which does not stay behind', () => {
  const pushUps = swap(noData, 'floor-press', 'feet-raised-push-up')
  expect(targets(pushUps, 'feet-raised-push-up').range).toEqual([8, 25])
  expect(targets(swap(pushUps, 'feet-raised-push-up', 'floor-press'), 'floor-press').range).toEqual([8, 15])

  const inB = goTo(noData, 'B')
  expect(targets(swap(inB, 'push-up', 'floor-press'), 'floor-press').range).toEqual([8, 15])

  const sliding = swap(noData, 'romanian-deadlift', 'sliding-leg-curl')
  expect(targets(sliding, 'sliding-leg-curl').range).toEqual([6, 15])
  const after = swap(sliding, 'sliding-leg-curl', 'staggered-stance-deadlift')
  expect(targets(after, 'staggered-stance-deadlift').range).toEqual([8, 15])
})

test('a never-done alternative starts at half the replaced weight, rounded down, if that is heavier', () => {
  const at = (weightKg: number) => train(noData, 'goblet-squat', [[weightKg, 12], [weightKg, 12], [weightKg, 12]])
  const start = (saved: SavedData) => {
    const inA = goTo(saved, 'A')
    return targets(swap(inA, 'goblet-squat', 'two-dumbbell-squat'), 'two-dumbbell-squat').weightKg
  }
  expect(start(at(14))).toBe(8)
  expect(start(at(22))).toBe(10)
  expect(start(at(24))).toBe(12)
})

test('trying out alternatives on the way still starts from the exercise last done there', () => {
  const heavy = goTo(train(noData, 'goblet-squat', [[24, 12], [24, 12], [24, 12]]), 'A')
  const saved = swap(swap(heavy, 'goblet-squat', 'two-dumbbell-squat'), 'two-dumbbell-squat', 'reverse-lunge')

  expect(targets(saved, 'reverse-lunge').weightKg).toBe(12)
})

test('the first result at a raised starting weight is not taken for a weight the user changed', () => {
  const heavy = goTo(train(noData, 'goblet-squat', [[24, 12], [24, 12], [24, 12]]), 'A')
  const done = log(swap(heavy, 'goblet-squat', 'two-dumbbell-squat'), 'two-dumbbell-squat', [12, 12, 12])

  expect(targets(goTo(done, 'A'), 'two-dumbbell-squat')).toMatchObject({
    weightKg: 12,
    reps: [13, 13, 13],
    reason: 'One more rep than last time.',
  })
})

test('an exercise done before resumes its own history, wherever it was done', () => {
  const squat = goTo(train(noData, 'goblet-squat', [15, 14, 13]), 'A')
  const lunge = goTo(log(swap(squat, 'goblet-squat', 'reverse-lunge'), 'reverse-lunge', [11, 11, 11]), 'A')
  expect(targets(swap(lunge, 'reverse-lunge', 'goblet-squat'), 'goblet-squat')).toMatchObject({
    weightKg: 10,
    reps: [16, 15, 14],
  })

  const inB = goTo(lunge, 'B')
  expect(targets(swap(inB, 'split-squat', 'reverse-lunge'), 'reverse-lunge')).toMatchObject({
    weightKg: 6,
    reps: [12, 12, 12],
  })
})

test('a swap starts next time if a set is already logged, and now if only other exercises are', () => {
  const during = log(noData, 'goblet-squat', [12])
  const saved = swap(swap(during, 'goblet-squat', 'reverse-lunge', firstDay), 'curl', 'hammer-curl', firstDay)

  const now = show(saved, firstDay)
  expect(itemIn(now, 'goblet-squat')).toMatchObject({
    sets: [{ logged: true }, { logged: false }, { logged: false }],
    nextTime: { exercise: { id: 'reverse-lunge' }, setCount: 3, repRange: { min: 10, max: 20 } },
  })
  expect(itemIn(now, 'hammer-curl').nextTime).toBeNull()

  const nextA = goTo(applyChange(saved, finishWorkout(saved, now, firstDay)), 'A')
  expect(itemIn(show(nextA), 'reverse-lunge').nextTime).toBeNull()
})

test('a swap that starts next time can be taken back, and starts now if the set is unticked', () => {
  const during = log(log(noData, 'curl', [12]), 'goblet-squat', [12], firstDay)
  const pending = swap(during, 'goblet-squat', 'reverse-lunge', firstDay)

  const item = itemIn(show(pending, firstDay), 'goblet-squat')
  expect(item.swaps.map(({ id }) => id)).toEqual(['goblet-squat', 'two-dumbbell-squat'])
  expect(itemIn(show(swap(pending, 'goblet-squat', 'goblet-squat', firstDay), firstDay), 'goblet-squat').nextTime).toBeNull()

  const unticked = applyChange(pending, unlogSet(pending, show(pending, firstDay), 'goblet-squat', 1))
  expect(idsIn(unticked, firstDay).flat()).toContain('reverse-lunge')
})

test('a workout with a swapped-in exercise ends once every set is logged', () => {
  let saved = swap(noData, 'goblet-squat', 'reverse-lunge')
  for (const id of idsIn(saved).flat()) saved = log(saved, id, [10, 10, 10], firstDay)

  expect(show(saved, firstDay).status).toBe('ended')
})

test('each change is saved with its date', () => {
  const change = swapExercise(noData, itemIn(show(noData), 'goblet-squat'), 'reverse-lunge', firstDay)

  expect(change).toEqual({
    putPlanChange: {
      workoutKey: 'A',
      originalId: 'goblet-squat',
      changedAt: firstDay.getTime(),
      exerciseId: 'reverse-lunge',
      setCount: 3,
      repRange: { min: 10, max: 20 },
    },
  })
})

test('editing allows 1-5 sets and a rep range with a top of 30 at most', () => {
  const step = (setCount: number, min: number, max: number, ...change: ['sets' | 'min' | 'max', 1 | -1]) => {
    const { setCount: sets, repRange } = changeEdit({ setCount, repRange: { min, max } }, ...change)
    return [sets, repRange.min, repRange.max]
  }
  expect(step(3, 8, 15, 'sets', 1)).toEqual([4, 8, 15])
  expect(step(5, 8, 15, 'sets', 1)).toEqual([5, 8, 15])
  expect(step(1, 8, 15, 'sets', -1)).toEqual([1, 8, 15])
  expect(step(3, 8, 29, 'max', 1)).toEqual([3, 8, 30])
  expect(step(3, 8, 30, 'max', 1)).toEqual([3, 8, 30])
  expect(step(3, 1, 15, 'min', -1)).toEqual([3, 1, 15])
  // The bottom and top never cross.
  expect(step(3, 8, 8, 'max', -1)).toEqual([3, 8, 8])
  expect(step(3, 8, 8, 'min', 1)).toEqual([3, 8, 8])
})

test('an edited exercise shows its new sets and rep range, in that workout only', () => {
  const saved = edit(noData, 'romanian-deadlift', 4, [6, 12])

  expect(targets(saved, 'romanian-deadlift')).toMatchObject({ reps: [null, null, null, null], range: [6, 12] })
  expect(targets(goTo(saved, 'B'), 'romanian-deadlift')).toMatchObject({ reps: [null, null, null], range: [8, 15] })
})

test('the weight stays, and reps move only as far as needed to fit a new range', () => {
  const saved = goTo(train(noData, 'goblet-squat', [18, 14, 11]), 'A')

  expect(targets(edit(saved, 'goblet-squat', 3, [13, 16]), 'goblet-squat')).toMatchObject({
    weightKg: 10,
    reps: [16, 15, 13],
    reason: 'Targets now fit 13-16 reps. Reach 16 on every set to add 2 kg.',
  })
  expect(targets(edit(saved, 'goblet-squat', 3, [5, 25]), 'goblet-squat')).toMatchObject({ reps: [19, 15, 12] })
})

test('a light upper-body lift keeps its extra reps above a new range', () => {
  const saved = goTo(train(noData, 'curl', [22, 16, 11]), 'A')

  expect(targets(edit(saved, 'curl', 3, [8, 12]), 'curl')).toMatchObject({ weightKg: 4, reps: [17, 17, 12] })
})

test("an added set copies the last set's target, and a removed set is gone", () => {
  const saved = goTo(train(noData, 'goblet-squat', [14, 13, 12]), 'A')

  expect(targets(edit(saved, 'goblet-squat', 5, [10, 20]), 'goblet-squat')).toMatchObject({
    reps: [15, 14, 13, 13, 13],
    reason: 'One more rep than last time.',
  })
  expect(targets(edit(saved, 'goblet-squat', 2, [10, 20]), 'goblet-squat').reps).toEqual([15, 14])
})

test('targets then build from the edited sets and range', () => {
  const saved = edit(goTo(train(noData, 'goblet-squat', [14, 13, 12]), 'A'), 'goblet-squat', 2, [8, 12])

  expect(targets(goTo(log(saved, 'goblet-squat', [12, 11]), 'A'), 'goblet-squat').reps).toEqual([12, 12])
  expect(targets(goTo(log(saved, 'goblet-squat', [12, 12]), 'A'), 'goblet-squat')).toMatchObject({
    weightKg: 12,
    reps: [8, 8],
    reason: 'Every set reached 12 last time, so 2 kg heavier.',
  })
})

test('an edit does not change what earlier workouts led to', () => {
  // Three sets at 20 earned 12 kg, whatever the plan asks for now.
  const saved = goTo(train(noData, 'goblet-squat', [20, 20, 20]), 'A')

  expect(targets(edit(saved, 'goblet-squat', 4, [12, 30]), 'goblet-squat')).toMatchObject({
    weightKg: 12,
    reps: [12, 12, 12, 12],
    reason: 'Every set reached 20 last time, so 2 kg heavier. Targets now fit 12-30 reps.',
  })
})

test('an edit starts next time if a set is already logged, and the workout ends on its old sets', () => {
  let saved = edit(log(noData, 'goblet-squat', [12]), 'goblet-squat', 4, [8, 12], firstDay)
  expect(itemIn(show(saved, firstDay), 'goblet-squat')).toMatchObject({
    sets: { length: 3 },
    nextTime: { exercise: { id: 'goblet-squat' }, setCount: 4, repRange: { min: 8, max: 12 } },
  })

  for (const id of idsIn(saved, firstDay).flat()) saved = log(saved, id, [12, 12, 12], firstDay)
  expect(show(saved, firstDay).status).toBe('ended')
  expect(targets(goTo(saved, 'A'), 'goblet-squat')).toMatchObject({ reps: [12, 12, 12, 12], range: [8, 12] })
})

test('edited sets and rep range pass to a swapped-in exercise and back', () => {
  const edited = edit(noData, 'romanian-deadlift', 4, [6, 12])
  const sliding = swap(edited, 'romanian-deadlift', 'sliding-leg-curl')
  expect(targets(sliding, 'sliding-leg-curl')).toMatchObject({ reps: { length: 4 }, range: [6, 15] })

  const back = swap(sliding, 'sliding-leg-curl', 'one-leg-deadlift')
  expect(targets(back, 'one-leg-deadlift')).toMatchObject({ reps: { length: 4 }, range: [6, 12] })
})

test('saving an edit without changes saves nothing', () => {
  const item = itemIn(show(noData), 'goblet-squat')

  expect(editExercise(noData, item, { setCount: 3, repRange: { min: 10, max: 20 } }, firstDay)).toEqual({})
})

test("an easier swap is only suggested if the exercise's place offers it", () => {
  const veryLow: Done = [5, 5, 5]
  const saved = swap(noData, 'floor-press', 'push-up')
  const twice = goTo(train(log(saved, 'push-up', veryLow), 'push-up', veryLow), 'A')

  expect(targets(twice, 'push-up').reason).toBe(
    'Most sets were below 8 two times in a row. There is no lighter weight, so the targets stay.',
  )
})

test('a pending swap does not move the targets of the exercise being done', () => {
  const lunges = train(noData, 'split-squat', [[24, 9], [24, 9], [24, 9]], 'B')
  const heavyLunge = log(
    swap(goTo(lunges, 'B'), 'split-squat', 'reverse-lunge'),
    'reverse-lunge',
    [[24, 9], [24, 9], [24, 9]],
  )
  const inA = goTo(heavyLunge, 'A')
  const now = nextTime(inA)
  const during = log(inA, 'goblet-squat', [12], now)

  expect(targets(swap(during, 'goblet-squat', 'reverse-lunge', now), 'goblet-squat', now)).toEqual(
    targets(during, 'goblet-squat', now),
  )
})

test("a change counts as the latest even if the phone's clock was set back", () => {
  const swapped = swap(noData, 'goblet-squat', 'reverse-lunge')
  const saved = swap(swapped, 'reverse-lunge', 'two-dumbbell-squat', new Date(firstDay.getTime() - day))

  expect(idsIn(saved, firstDay).flat()).toContain('two-dumbbell-squat')
})

test('fewer sets in one workout leave the targets of the other sets alone in the other workout', () => {
  const id = 'romanian-deadlift'
  const inB = goTo(train(noData, id, [14, 11, 8]), 'B')
  const done = log(edit(inB, id, 1, [8, 15]), id, [14])

  expect(targets(goTo(done, 'A'), id)).toMatchObject({ weightKg: 10, reps: [15, 12, 9] })
  // Within one workout, a set added again copies the last one.
  const back = edit(goTo(done, 'B'), id, 3, [8, 15])
  expect(targets(back, id).reps).toEqual([15, 15, 15])
})

test('a swapped-in exercise also gets an easier swap suggested', () => {
  const veryLow: Done = [4, 4, 4]
  const twice = (from: ExerciseId, to: ExerciseId) =>
    goTo(train(log(swap(goTo(noData, 'B'), from, to), to, veryLow), to, veryLow, 'B'), 'B')

  expect(targets(twice('push-up', 'feet-raised-push-up'), 'feet-raised-push-up').reason).toBe(
    'Most sets were below 8 two times in a row. An easier swap: Push-up.',
  )
  expect(targets(twice('one-leg-calf-raise', 'heel-off-step-calf-raise'), 'heel-off-step-calf-raise').reason).toBe(
    'Most sets were below 12 two times in a row. An easier swap: Two-leg raise.',
  )
})

test('skipping the first set at a raised starting weight is not taken for a changed weight either', () => {
  const heavy = goTo(train(noData, 'goblet-squat', [[24, 12], [24, 12], [24, 12]]), 'A')
  const id = 'two-dumbbell-squat'
  let saved = swap(heavy, 'goblet-squat', id)
  const now = nextTime(saved)
  for (const number of [2, 3]) saved = applyChange(saved, logSet(saved, show(saved, now), id, number, now, zone))

  expect(targets(goTo(saved, 'A'), id)).toMatchObject({ weightKg: 12, reason: expect.stringMatching(/^One more rep/) })
})
