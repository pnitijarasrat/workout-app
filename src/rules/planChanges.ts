import { type Exercise, type ExerciseId, getExercise, swapAlternatives } from './exercises'
import type { Change, SavedData } from './log'
import { type Place, type PlannedExercise, plan, type RepRange, type WorkoutKey } from './plan'
import { answerPrompt } from './prompts'
import type { ExerciseToShow } from './workout'

/** What a place in the plan holds from a moment on, until the place is changed again. */
export type SavedPlanChange = Place &
  Omit<PlannedExercise, 'place'> & {
    /** Milliseconds since 1970. */
    changedAt: number
  }

/** The part of a plan change the user edits. */
export type Edit = Pick<PlannedExercise, 'setCount' | 'repRange'>
export type EditPart = 'sets' | 'min' | 'max'

export const samePlace = (a: Place, b: Place) =>
  a.workoutKey === b.workoutKey && a.originalId === b.originalId

export const sameRange = (a: RepRange, b: RepRange) => a.min === b.min && a.max === b.max

export const sameEdit = (a: Edit, b: Edit) => a.setCount === b.setCount && sameRange(a.repRange, b.repRange)

/** These bring their own rep range when swapped in. The others take the place's. */
const ownRepRange: Partial<Record<ExerciseId, RepRange>> = {
  'push-up': { min: 8, max: 25 },
  'hands-raised-push-up': { min: 8, max: 25 },
  'feet-raised-push-up': { min: 8, max: 25 },
  'floor-press': { min: 8, max: 15 },
  'sliding-leg-curl': { min: 6, max: 15 },
}

/** Everything a place can hold: its original exercise, then that one's fixed swap list. */
export const exercisesFor = ({ originalId }: Place): Exercise[] => [
  getExercise(originalId),
  ...swapAlternatives(originalId),
]

/** A place's changes, oldest first. */
const changesTo = ({ planChanges }: SavedData, place: Place) =>
  planChanges.filter((change) => samePlace(change, place)).toSorted((a, b) => a.changedAt - b.changedAt)

/** The plan for a workout as last changed, whatever is already logged. */
export function latestPlan(saved: SavedData, key: WorkoutKey): PlannedExercise[][] {
  return plan[key].map((superset) =>
    superset.map((original) => {
      const change = changesTo(saved, original.place).at(-1)
      if (!change) return original
      const { exerciseId, setCount, repRange } = change
      return { place: original.place, exerciseId, setCount, repRange }
    }),
  )
}

/** The plan a workout follows. A place with a set logged stays as it was then, so changes to it start next time. */
export function planFor(saved: SavedData, key: WorkoutKey, workoutId: string | null): PlannedExercise[][] {
  const logged = saved.sets.filter((set) => set.workoutId === workoutId)
  return latestPlan(saved, key).map((superset) =>
    superset.map((planned) => {
      // No exercise is on the swap lists of two places in the same workout.
      const options = exercisesFor(planned.place).map(({ id }) => id)
      const set = logged.find(({ exerciseId }) => options.includes(exerciseId))
      if (!set) return planned
      const { exerciseId, setCount, target } = set
      return { place: planned.place, exerciseId, setCount, repRange: target.repRange }
    }),
  )
}

/** Every exercise a place held before the given one was put there, the latest first. */
export function heldBefore(saved: SavedData, { place, exerciseId }: PlannedExercise): ExerciseId[] {
  const held = [place.originalId, ...changesTo(saved, place).map((change) => change.exerciseId)]
  return held.slice(0, held.lastIndexOf(exerciseId)).reverse()
}

/**
 * Puts another of the place's exercises there. It takes over the sets, and the rep
 * range unless it has its own. This also answers a question the exercise shows.
 */
export function swapExercise(
  saved: SavedData,
  item: ExerciseToShow,
  exerciseId: ExerciseId,
  now: Date,
): Change {
  const { place } = item
  const planned = latestIn(saved, place)
  if (planned.exerciseId === exerciseId) return {}

  const usesPlaceRange = (id: ExerciseId) => id === place.originalId || !ownRepRange[id]
  const placeRange =
    changesTo(saved, place).findLast((change) => usesPlaceRange(change.exerciseId))?.repRange ??
    originalIn(place).repRange
  const repRange = usesPlaceRange(exerciseId) ? placeRange : ownRepRange[exerciseId]!
  const change = changePlace(saved, place, { exerciseId, setCount: planned.setCount, repRange }, now)
  return { ...change, ...answerPrompt({ exercise: item.exercise, prompt: item.swapAnswers }, 'swap') }
}

const mostSets = 5
const highestTop = 30

/** Moves one number of an edit a step, or not at all if that would leave what the plan allows. */
export function changeEdit(edit: Edit, part: EditPart, step: 1 | -1): Edit {
  const { setCount, repRange } = edit
  const changed =
    part === 'sets'
      ? { setCount: setCount + step, repRange }
      : { setCount, repRange: { ...repRange, [part]: repRange[part] + step } }
  return isAllowed(changed) ? changed : edit
}

/** Whether the plan allows this many sets and these reps. */
export const isAllowed = ({ setCount, repRange: { min, max } }: Edit) =>
  setCount >= 1 && setCount <= mostSets && min >= 1 && min <= max && max <= highestTop

/** Changes the sets and rep range of a place, keeping its exercise. */
export function editExercise(
  saved: SavedData,
  { place }: ExerciseToShow,
  { setCount, repRange }: Edit,
  now: Date,
): Change {
  const planned = latestIn(saved, place)
  if (sameEdit(planned, { setCount, repRange })) return {}
  return changePlace(saved, place, { exerciseId: planned.exerciseId, setCount, repRange }, now)
}

const inPlace = (supersets: PlannedExercise[][], place: Place) =>
  supersets.flat().find((planned) => samePlace(planned.place, place))!

const originalIn = (place: Place) => inPlace(plan[place.workoutKey], place)

export const latestIn = (saved: SavedData, place: Place) => inPlace(latestPlan(saved, place.workoutKey), place)

function changePlace(saved: SavedData, place: Place, held: Omit<PlannedExercise, 'place'>, now: Date): Change {
  const { workoutKey, originalId } = place
  // Always after the change before, even if the phone's clock was set back.
  const lastAt = changesTo(saved, place).at(-1)?.changedAt ?? 0
  const changedAt = Math.max(now.getTime(), lastAt + 1)
  return { putPlanChange: { workoutKey, originalId, changedAt, ...held } }
}
