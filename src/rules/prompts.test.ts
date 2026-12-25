import { expect, test } from 'vitest'
import {
  answerPrompt,
  applyChange,
  type Drafts,
  editExercise,
  type ExerciseId,
  keepAllGoing,
  logSet,
  noData,
  type SavedData,
  swapExercise,
  type WorkoutKey,
  workoutToShow,
} from './index'

const zone = 'Asia/Bangkok'
const firstDay = new Date('2026-01-02T18:00:00+07:00')
const day = 24 * 60 * 60 * 1000

/** That many days after the last workout. */
const daysOn = ({ workouts }: SavedData, days = 2) =>
  workouts.length ? new Date(Math.max(...workouts.map(({ startedAt }) => startedAt)) + days * day) : firstDay

const show = (saved: SavedData, now = daysOn(saved)) => workoutToShow(saved, now, zone)

const itemIn = (workout: ReturnType<typeof show>, id: ExerciseId) => {
  const item = workout.supersets.flat().find(({ exercise }) => exercise.id === id)
  if (!item) throw new Error(`${workout.name} has no ${id}`)
  return item
}

/** Reps for each set in order, with a weight if it isn't the one shown. Null skips the set. */
type Done = (number | [weightKg: number, reps: number] | null)[]

function log(saved: SavedData, id: ExerciseId, done: Done, now = daysOn(saved)) {
  done.forEach((set, index) => {
    if (set === null) return
    const draft = Array.isArray(set) ? { weightKg: set[0], reps: set[1] } : { reps: set }
    const drafts: Drafts = { [id]: { [index + 1]: draft } }
    saved = applyChange(saved, logSet(saved, workoutToShow(saved, now, zone, drafts), id, index + 1, now, zone))
  })
  return saved
}

const only: Record<WorkoutKey, ExerciseId> = { A: 'floor-press', B: 'two-arm-bent-over-row' }

/** Goes to the next workout of that kind, doing one unrelated set in the other if it comes first. */
const goTo = (saved: SavedData, key: WorkoutKey) => {
  const next = show(saved).key
  return next === key ? saved : log(saved, only[next], [8])
}

const train = (saved: SavedData, id: ExerciseId, times: Done[], key: WorkoutKey = 'A') =>
  times.reduce((all, done) => log(goTo(all, key), id, done), saved)

const promptFor = (saved: SavedData, id: ExerciseId, key: WorkoutKey = 'A') =>
  itemIn(show(goTo(saved, key)), id).prompt

const targets = (saved: SavedData, id: ExerciseId, key: WorkoutKey = 'A') => {
  const { sets, reason } = itemIn(show(goTo(saved, key)), id)
  return { weightKg: sets[0]!.target.weightKg, reps: sets.map(({ target }) => target.reps), reason }
}

const start: Done = [12, 12, 12]
/** A miss on every set: the targets are 13. */
const miss: Done = [11, 11, 11]
const stalled = goTo(train(noData, 'goblet-squat', [start, miss, miss, miss]), 'A')
const answer = (saved: SavedData, id: ExerciseId, choice: Parameters<typeof answerPrompt>[1]) =>
  applyChange(saved, answerPrompt(itemIn(show(saved), id), choice))

const swapTo = (saved: SavedData, from: ExerciseId, to: ExerciseId) =>
  applyChange(saved, swapExercise(saved, itemIn(show(saved), from), to, daysOn(saved)))

test('three times in a row with no rep target going up is a stall', () => {
  expect(promptFor(train(noData, 'goblet-squat', [start, miss, miss]), 'goblet-squat')).toBeNull()
  expect(promptFor(stalled, 'goblet-squat')).toMatchObject({ kind: 'stall', lighterKg: 8 })
})

test('one rep target going up starts the count again, even in a partly logged exercise', () => {
  const better: Done = [13, 11, 11]
  expect(promptFor(train(noData, 'goblet-squat', [start, miss, miss, better, miss, miss]), 'goblet-squat')).toBeNull()
  const partly: Done = [13, null, null]
  expect(promptFor(train(noData, 'goblet-squat', [start, miss, miss, partly, miss, miss]), 'goblet-squat')).toBeNull()
})

test('a skipped or partly logged exercise does not count, and does not start the count again', () => {
  const partly = train(noData, 'goblet-squat', [start, miss, miss, [11, 11, null]])
  expect(promptFor(partly, 'goblet-squat')).toBeNull()
  const skipped = train(partly, 'curl', [start])
  expect(promptFor(skipped, 'goblet-squat')).toBeNull()
  expect(promptFor(train(skipped, 'goblet-squat', [miss]), 'goblet-squat')).toMatchObject({ kind: 'stall' })
})

test('a weight change starts the count again', () => {
  const byHand: Done = [[8, 11], [8, 11], [8, 11]]
  const saved = train(noData, 'goblet-squat', [start, miss, miss, byHand])
  expect(promptFor(saved, 'goblet-squat')).toBeNull()
  expect(promptFor(train(saved, 'goblet-squat', [miss, miss]), 'goblet-squat')).toBeNull()
  expect(promptFor(train(saved, 'goblet-squat', [miss, miss, miss]), 'goblet-squat')).not.toBeNull()

  // Down to 8 kg by hand, where reaching the top leads straight back to 10 kg.
  const andBack: Done = [[8, 20], [8, 20], [8, 20]]
  expect(promptFor(train(noData, 'goblet-squat', [start, miss, miss, andBack]), 'goblet-squat')).toBeNull()
})

test('a break of over 2 weeks starts the count again', () => {
  const twice = goTo(train(noData, 'goblet-squat', [start, miss, miss]), 'A')
  const lastAt = Math.max(
    ...twice.sets
      .filter(({ exerciseId }) => exerciseId === 'goblet-squat')
      .map(({ workoutId }) => twice.workouts.find(({ id }) => id === workoutId)!.startedAt),
  )
  const after = (days: number, done: Done) => log(twice, 'goblet-squat', done, new Date(lastAt + days * day))
  expect(promptFor(after(14, miss), 'goblet-squat')).not.toBeNull()
  // Targets are eased to 10, so 9 is a miss.
  expect(promptFor(after(15, [9, 10, 9]), 'goblet-squat')).toBeNull()
  expect(promptFor(after(15, [9, 9, 9]), 'goblet-squat')).toBeNull()

  // A stall is not brought up on the return either.
  expect(itemIn(show(stalled, daysOn(stalled, 20)), 'goblet-squat').prompt).toBeNull()
})

test('nothing changes until the user answers, and the question waits', () => {
  expect(targets(stalled, 'goblet-squat')).toMatchObject({ weightKg: 10, reps: [13, 13, 13] })
  expect(promptFor(train(stalled, 'goblet-squat', [miss]), 'goblet-squat')).toMatchObject({ kind: 'stall' })
})

test('the question goes once a set of the exercise is logged, so targets stay fixed', () => {
  const now = daysOn(stalled)
  expect(itemIn(show(log(stalled, 'curl', [12], now), now), 'goblet-squat').prompt).not.toBeNull()
  expect(itemIn(show(log(stalled, 'goblet-squat', [11], now), now), 'goblet-squat').prompt).toBeNull()
})

test('"keep going" changes no target and asks again after three more', () => {
  const kept = answer(stalled, 'goblet-squat', 'keep going')

  expect(targets(kept, 'goblet-squat')).toEqual(targets(stalled, 'goblet-squat'))
  expect(promptFor(kept, 'goblet-squat')).toBeNull()
  expect(promptFor(train(kept, 'goblet-squat', [miss, miss]), 'goblet-squat')).toBeNull()
  expect(promptFor(train(kept, 'goblet-squat', [miss, miss, miss]), 'goblet-squat')).toMatchObject({ kind: 'stall' })
})

test('"one step lighter" takes off 2 kg, keeps the rep targets and starts the count again', () => {
  const lighter = answer(stalled, 'goblet-squat', 'lighter')

  expect(targets(lighter, 'goblet-squat')).toEqual({
    weightKg: 8,
    reps: [13, 13, 13],
    reason: 'You chose to go 2 kg lighter, with the same reps.',
  })
  expect(promptFor(lighter, 'goblet-squat')).toBeNull()
  expect(targets(train(lighter, 'goblet-squat', [[13, 13, 12]]), 'goblet-squat')).toMatchObject({
    weightKg: 8,
    reps: [14, 14, 13],
  })
  expect(promptFor(train(lighter, 'goblet-squat', [miss, miss]), 'goblet-squat')).toBeNull()
})

test('one step lighter is not offered at 2 kg or on bodyweight', () => {
  const low: Done = [12, 12, 12]
  const raise = train(noData, 'lateral-raise', [[14, 14, 14], low, low, low])
  expect(promptFor(raise, 'lateral-raise')).toMatchObject({ kind: 'stall', lighterKg: null })
  expect(targets(answer(goTo(raise, 'A'), 'lateral-raise', 'lighter'), 'lateral-raise').weightKg).toBe(2)

  const pushUps = train(noData, 'push-up', [start, miss, miss, miss], 'B')
  expect(promptFor(pushUps, 'push-up', 'B')).toMatchObject({ kind: 'stall', lighterKg: null })
})

test('swapping a stalled exercise answers the question, so coming back starts a new count', () => {
  const swapped = swapTo(stalled, 'goblet-squat', 'reverse-lunge')
  expect(swapped.answers).toMatchObject([{ prompt: 'stall', exerciseId: 'goblet-squat', answer: 'swap' }])

  const back = swapTo(swapped, 'reverse-lunge', 'goblet-squat')
  expect(promptFor(back, 'goblet-squat')).toBeNull()
  expect(targets(back, 'goblet-squat')).toMatchObject({ weightKg: 10, reps: [13, 13, 13] })
})

test('an answer is saved once, however often it is tapped', () => {
  const item = itemIn(show(stalled), 'goblet-squat')
  const twice = applyChange(applyChange(stalled, answerPrompt(item, 'lighter')), answerPrompt(item, 'lighter'))

  expect(twice.answers).toHaveLength(1)
  expect(targets(twice, 'goblet-squat').weightKg).toBe(8)
})

const all30: Done = [30, 30, 30]
const at24 = (reps: number): Done => [[24, reps], [24, reps], [24, reps]]

test('30 reps on every set with no heavier weight suggests a harder swap from the list', () => {
  expect(promptFor(train(noData, 'push-up', [[30, 30, 29]], 'B'), 'push-up', 'B')).toBeNull()
  expect(promptFor(train(noData, 'push-up', [all30], 'B'), 'push-up', 'B')).toMatchObject({
    kind: 'harder swap',
    swap: { id: 'feet-raised-push-up' },
  })
  expect(promptFor(train(noData, 'goblet-squat', [at24(30)]), 'goblet-squat')).toMatchObject({
    kind: 'harder swap',
    swap: { id: 'two-dumbbell-squat' },
  })
  // The question waits, even if the next time falls short.
  expect(promptFor(train(noData, 'push-up', [all30, [30, 28, 25]], 'B'), 'push-up', 'B')).toMatchObject({
    kind: 'harder swap',
  })
})

test('a declined harder swap is not suggested again, and is never a stall', () => {
  const asked = goTo(train(noData, 'push-up', [all30], 'B'), 'B')
  const declined = answer(asked, 'push-up', 'keep going')

  expect(promptFor(declined, 'push-up', 'B')).toBeNull()
  const later = train(declined, 'push-up', [all30, [30, 29, 28], all30, all30], 'B')
  expect(promptFor(later, 'push-up', 'B')).toBeNull()
  expect(targets(later, 'push-up', 'B').reps).toEqual([30, 30, 30])
})

test('taking the harder swap puts it in place, and is not suggested again on the way back', () => {
  const asked = goTo(train(noData, 'push-up', [all30], 'B'), 'B')
  const swapped = swapTo(asked, 'push-up', 'feet-raised-push-up')

  expect(targets(swapped, 'feet-raised-push-up', 'B').reps).toEqual([null, null, null])
  expect(promptFor(swapTo(swapped, 'feet-raised-push-up', 'push-up'), 'push-up', 'B')).toBeNull()
})

test('with no harder exercise on the list, the target stays at 30 without a question or a stall', () => {
  const saved = train(noData, 'curl', [at24(30), all30, all30, all30, all30])

  expect(promptFor(saved, 'curl')).toBeNull()
  expect(targets(saved, 'curl')).toMatchObject({ weightKg: 24, reps: [30, 30, 30] })
})

test('short of 30 reps, an exercise at maximum weight can still stall', () => {
  expect(promptFor(train(noData, 'curl', [at24(12), miss, miss, miss]), 'curl')).toMatchObject({
    kind: 'stall',
    lighterKg: 22,
  })
})

/** Stalls these exercises of workout A in the same workouts. */
const stallTogether = (ids: ExerciseId[]) => {
  let saved = noData
  for (const done of [[14, 14, 14], [13, 13, 13], [13, 13, 13], [13, 13, 13]] satisfies Done[]) {
    saved = goTo(saved, 'A')
    const now = daysOn(saved)
    for (const id of ids) saved = log(saved, id, done, now)
  }
  return saved
}

test('two stalls at once each have their own note', () => {
  const saved = goTo(stallTogether(['goblet-squat', 'curl']), 'A')

  expect(show(saved).stalledTogether).toEqual([])
  expect(itemIn(show(saved), 'goblet-squat').prompt).toMatchObject({ kind: 'stall' })
  expect(itemIn(show(saved), 'curl').prompt).toMatchObject({ kind: 'stall' })
})

test('three stalls at once have one combined note instead, in both workouts', () => {
  const inB = stallTogether(['goblet-squat', 'lateral-raise', 'curl'])
  const names = (saved: SavedData) => show(saved).stalledTogether.map(({ exercise }) => exercise.name)
  expect(show(inB).key).toBe('B')
  expect(names(inB)).toEqual(['Goblet squat', 'Lateral raise', 'Curl'])

  const inA = goTo(inB, 'A')
  expect(names(inA)).toEqual(['Goblet squat', 'Lateral raise', 'Curl'])
  expect(show(inA).supersets.flat().map(({ prompt }) => prompt)).toEqual([null, null, null, null, null, null])
  // It stays the same while the workout is logged.
  const now = daysOn(inA)
  expect(show(log(inA, 'curl', [12], now), now).stalledTogether).toHaveLength(3)
})

test('an exercise in both workouts counts as one stall', () => {
  const saved = goTo(stallTogether(['romanian-deadlift', 'curl']), 'A')

  expect(show(saved).stalledTogether).toEqual([])
  expect(itemIn(show(saved), 'romanian-deadlift').prompt).toMatchObject({ kind: 'stall' })
})

test('"keep going" on the combined note answers for every exercise in it', () => {
  const saved = goTo(stallTogether(['goblet-squat', 'lateral-raise', 'curl']), 'A')
  const kept = applyChange(saved, keepAllGoing(show(saved)))

  expect(kept.answers).toHaveLength(3)
  expect(show(kept).stalledTogether).toEqual([])
  expect(show(kept).supersets.flat().every(({ prompt }) => prompt === null)).toBe(true)
})

test('swapping an exercise in the combined note also answers for it', () => {
  const saved = goTo(stallTogether(['goblet-squat', 'lateral-raise', 'curl']), 'A')
  const swapped = swapTo(saved, 'goblet-squat', 'reverse-lunge')
  expect(swapped.answers).toMatchObject([{ prompt: 'stall', exerciseId: 'goblet-squat', answer: 'swap' }])

  const back = swapTo(swapped, 'reverse-lunge', 'goblet-squat')
  expect(show(back).stalledTogether).toEqual([])
  expect(itemIn(show(back), 'curl').prompt).toMatchObject({ kind: 'stall' })
})

test('one step lighter from 24 kg only goes back up once the same rep targets are met', () => {
  const short: Done = [16, 16, 16]
  const saved = goTo(train(noData, 'floor-press', [at24(20), short, short, short]), 'A')
  const lighter = answer(saved, 'floor-press', 'lighter')
  expect(targets(lighter, 'floor-press')).toMatchObject({ weightKg: 22, reps: [21, 21, 21] })

  expect(targets(log(lighter, 'floor-press', short), 'floor-press')).toEqual({
    weightKg: 22,
    reps: [21, 21, 21],
    reason: 'Reach 21 on every set to add 2 kg.',
  })
  expect(targets(log(lighter, 'floor-press', [21, 21, 21]), 'floor-press')).toMatchObject({
    weightKg: 24,
    reps: [8, 8, 8],
  })
})

test('targets of 30 that cannot rise are not a stall, unless a harder swap is still to come', () => {
  const almost: Done[] = [[30, 30, 29], [30, 29, 30], [30, 30, 29]]
  expect(promptFor(train(noData, 'curl', [at24(29), ...almost]), 'curl')).toBeNull()
  expect(promptFor(train(noData, 'push-up', [[29, 29, 29], ...almost], 'B'), 'push-up', 'B')).toMatchObject({
    kind: 'stall',
  })
})

test('fewer sets at 30 in one workout do not speak for the other sets in the other workout', () => {
  const id = 'romanian-deadlift'
  const inB = goTo(train(noData, id, [at24(20)]), 'B')
  const edit = { setCount: 2, repRange: { min: 8, max: 15 } }
  const edited = applyChange(inB, editExercise(inB, itemIn(show(inB), id), edit, daysOn(inB)))
  const done = log(edited, id, [30, 30])

  expect(targets(done, id).reps).toEqual([30, 30, 21])
  expect(promptFor(done, id)).toBeNull()
})
