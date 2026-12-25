import { expect, test } from 'vitest'
import { allExercises, noData, swapAlternatives, workoutToShow } from './index'

test('Workout A is shown as three supersets with sets, rep ranges and starting weights', () => {
  const workout = workoutToShow(noData, new Date('2026-01-02T18:00:00Z'), 'UTC')

  expect(workout.name).toBe('Workout A')
  expect(
    workout.supersets.map((superset) =>
      superset.map(({ exercise, sets }) => [
        exercise.name,
        sets.map(({ target: { weightKg, repRange } }) => [weightKg, repRange.min, repRange.max]),
      ]),
    ),
  ).toEqual([
    [
      ['Goblet squat', [[10, 10, 20], [10, 10, 20], [10, 10, 20]]],
      ['Lateral raise', [[2, 12, 25], [2, 12, 25], [2, 12, 25]]],
    ],
    [
      ['Floor press', [[8, 8, 15], [8, 8, 15], [8, 8, 15]]],
      ['One-arm row', [[8, 8, 15], [8, 8, 15], [8, 8, 15]]],
    ],
    [
      ['Romanian deadlift', [[10, 8, 15], [10, 8, 15], [10, 8, 15]]],
      ['Curl', [[4, 10, 20], [4, 10, 20], [4, 10, 20]]],
    ],
  ])
})

// These identifiers are saved on the phone and in backups. Adding one is fine; changing one loses history.
test('every plan exercise and swap alternative has a permanent identifier and starting weight', () => {
  expect(allExercises().map(({ id, name, startKg }) => [id, name, startKg])).toEqual([
    ['goblet-squat', 'Goblet squat', 10],
    ['lateral-raise', 'Lateral raise', 2],
    ['floor-press', 'Floor press', 8],
    ['one-arm-row', 'One-arm row', 8],
    ['romanian-deadlift', 'Romanian deadlift', 10],
    ['curl', 'Curl', 4],
    ['split-squat', 'Split squat', 6],
    ['overhead-press', 'Overhead press', 6],
    ['two-arm-bent-over-row', 'Two-arm bent-over row', 8],
    ['push-up', 'Push-up', null],
    ['one-leg-calf-raise', 'One-leg calf raise', null],
    ['two-dumbbell-squat', 'Two-dumbbell squat', 8],
    ['reverse-lunge', 'Reverse lunge', 6],
    ['rear-foot-raised-split-squat', 'Rear-foot-raised split squat', 4],
    ['step-up', 'Step-up', 6],
    ['feet-raised-push-up', 'Feet-raised push-up', null],
    ['hands-raised-push-up', 'Hands-raised push-up', null],
    ['one-arm-overhead-press', 'One-arm overhead press', 6],
    ['seated-overhead-press', 'Seated overhead press', 6],
    ['staggered-stance-row', 'Staggered-stance row', 8],
    ['staggered-stance-deadlift', 'Staggered-stance deadlift', 8],
    ['one-leg-deadlift', 'One-leg deadlift', 6],
    ['sliding-leg-curl', 'Sliding leg curl', null],
    ['one-arm-lateral-raise', 'One-arm lateral raise', 2],
    ['seated-lateral-raise', 'Seated lateral raise', 2],
    ['hammer-curl', 'Hammer curl', 4],
    ['alternating-curl', 'Alternating curl', 4],
    ['heel-off-step-calf-raise', 'One-leg raise with heel off a step', null],
    ['two-leg-calf-raise', 'Two-leg raise', null],
  ])
})

test.each(allExercises())('$name has a one-sentence cue', ({ cue }) => {
  expect(cue).toMatch(/^[A-Z][^.!?]+\.$/)
})

test.each([
  ['goblet-squat', ['two-dumbbell-squat', 'reverse-lunge']],
  ['split-squat', ['reverse-lunge', 'rear-foot-raised-split-squat', 'step-up']],
  ['floor-press', ['push-up', 'feet-raised-push-up']],
  ['overhead-press', ['one-arm-overhead-press', 'seated-overhead-press']],
  ['one-arm-row', ['two-arm-bent-over-row', 'staggered-stance-row']],
  ['two-arm-bent-over-row', ['one-arm-row', 'staggered-stance-row']],
  ['romanian-deadlift', ['staggered-stance-deadlift', 'one-leg-deadlift', 'sliding-leg-curl']],
  ['lateral-raise', ['one-arm-lateral-raise', 'seated-lateral-raise']],
  ['curl', ['hammer-curl', 'alternating-curl']],
  ['push-up', ['hands-raised-push-up', 'feet-raised-push-up', 'floor-press']],
  ['one-leg-calf-raise', ['heel-off-step-calf-raise', 'two-leg-calf-raise']],
] as const)('%s can be swapped for its fixed list', (id, alternatives) => {
  expect(swapAlternatives(id).map((exercise) => exercise.id)).toEqual(alternatives)
})
