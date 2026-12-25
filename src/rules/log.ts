import type { SavedExports } from './backup'
import { sameReminderVersion, sameTick, type SavedReminder, type SavedTick } from './checklist'
import { type Day, dayOf } from './day'
import type { ExerciseId } from './exercises'
import type { RepRange, WorkoutKey } from './plan'
import { planFor, samePlace, type SavedPlanChange } from './planChanges'
import { sameAnswer, type SavedAnswer } from './prompts'
import { restAfter, type SavedRest } from './rest'
import { defaultSettings, type Settings } from './settings'
import type { SavedTimeZone } from './timeZones'
import type { SavedWeighIn } from './weighIns'
import type { WorkoutToShow } from './workout'

/** The weight and reps proposed for a set before it is performed. */
export type Target = {
  /** Null for a bodyweight exercise. */
  weightKg: number | null
  /** Null while only the rep range is aimed for. */
  reps: number | null
  repRange: RepRange
}

export type SavedWorkout = {
  id: string
  key: WorkoutKey
  day: Day
  /** Moments are milliseconds since 1970. */
  startedAt: number
  /** Null while in progress, and for good if the day ended first. */
  endedAt: number | null
}

export type SavedSet = {
  workoutId: string
  exerciseId: ExerciseId
  /** 1 for the exercise's first set. */
  number: number
  /** Null for a bodyweight exercise. */
  weightKg: number | null
  reps: number
  /** The target shown when the set was ticked. */
  target: Target
  /** How many sets the exercise had in that workout. */
  setCount: number
}

/** Everything the phone stores. */
export type SavedData = {
  workouts: SavedWorkout[]
  sets: SavedSet[]
  planChanges: SavedPlanChange[]
  answers: SavedAnswer[]
  reminders: SavedReminder[]
  ticks: SavedTick[]
  weighIns: SavedWeighIn[]
  /** Null when there is none. */
  rest: SavedRest | null
  settings: Settings
  /** Every stay in a time zone, in order. */
  timeZones: SavedTimeZone[]
  exports: SavedExports
  /** Whether the first run ended on this phone, by confirming its screen or by an import. */
  firstRunDone: boolean
}

export const noData: SavedData = {
  workouts: [],
  sets: [],
  planChanges: [],
  answers: [],
  reminders: [],
  ticks: [],
  weighIns: [],
  rest: null,
  settings: defaultSettings,
  timeZones: [],
  exports: { lastExportAt: null, nudgeHiddenAt: null },
  firstRunDone: false,
}

/** What one action saves. All of it is saved, or none. */
export type Change = {
  putWorkout?: SavedWorkout
  putSet?: SavedSet
  deleteWorkout?: SavedWorkout
  deleteSet?: SavedSet
  putPlanChange?: SavedPlanChange
  putAnswers?: SavedAnswer[]
  putReminder?: SavedReminder
  deleteReminders?: SavedReminder[]
  putTick?: SavedTick
  deleteTick?: SavedTick
  putWeighIn?: SavedWeighIn
  deleteWeighIn?: Day
  /** Null ends the rest. */
  rest?: SavedRest | null
  settings?: Settings
  timeZones?: SavedTimeZone[]
  exports?: SavedExports
  firstRunDone?: boolean
}

/** What identifies a set. */
export type SetKey = Pick<SavedSet, 'workoutId' | 'exerciseId' | 'number'>

export const sameSet = (a: SetKey, b: SetKey) =>
  a.workoutId === b.workoutId && a.exerciseId === b.exerciseId && a.number === b.number

/** An exercise's sets in one workout, in the order of their numbers. */
export const setsOf = ({ sets }: SavedData, workoutId: string, exerciseId: ExerciseId): SavedSet[] =>
  sets
    .filter((set) => set.workoutId === workoutId && set.exerciseId === exerciseId)
    .toSorted((a, b) => a.number - b.number)

export function applyChange(saved: SavedData, change: Change): SavedData {
  const { putWorkout, putSet, deleteWorkout, deleteSet, putPlanChange, putAnswers = [], putReminder } = change
  const { deleteReminders = [], putTick, deleteTick, putWeighIn } = change
  const { rest = saved.rest, settings = saved.settings, timeZones = saved.timeZones } = change
  const { exports = saved.exports, firstRunDone = saved.firstRunDone } = change
  const workouts = saved.workouts.filter(
    ({ id }) => id !== putWorkout?.id && id !== deleteWorkout?.id,
  )
  const sets = saved.sets.filter(
    (set) => !(putSet && sameSet(set, putSet)) && !(deleteSet && sameSet(set, deleteSet)),
  )
  const planChanges = saved.planChanges.filter(
    (other) =>
      !(putPlanChange && samePlace(other, putPlanChange) && other.changedAt === putPlanChange.changedAt),
  )
  const answers = saved.answers.filter((other) => !putAnswers.some((answer) => sameAnswer(answer, other)))
  const reminders = saved.reminders.filter(
    (other) =>
      !(putReminder && sameReminderVersion(other, putReminder)) &&
      !deleteReminders.some((version) => sameReminderVersion(other, version)),
  )
  const ticks = saved.ticks.filter(
    (tick) => !(putTick && sameTick(tick, putTick)) && !(deleteTick && sameTick(tick, deleteTick)),
  )
  const weighIns = saved.weighIns.filter(({ day }) => day !== putWeighIn?.day && day !== change.deleteWeighIn)
  if (putWorkout) workouts.push(putWorkout)
  if (putSet) sets.push(putSet)
  if (putPlanChange) planChanges.push(putPlanChange)
  if (putReminder) reminders.push(putReminder)
  if (putTick) ticks.push(putTick)
  if (putWeighIn) weighIns.push(putWeighIn)
  return {
    workouts,
    sets,
    planChanges,
    answers: [...answers, ...putAnswers],
    reminders,
    ticks,
    weighIns,
    rest,
    settings,
    timeZones,
    exports,
    firstRunDone,
  }
}

export function lastWorkout({ workouts }: Pick<SavedData, 'workouts'>): SavedWorkout | undefined {
  return workouts.reduce<SavedWorkout | undefined>(
    (last, workout) => (last && last.startedAt > workout.startedAt ? last : workout),
    undefined,
  )
}

/** The id of the last workout other than the given one. */
export function workoutBefore({ workouts }: SavedData, id: string | null): string | null {
  return lastWorkout({ workouts: workouts.filter((workout) => workout.id !== id) })?.id ?? null
}

/**
 * The saved workout a screen is showing, if it has started. A and B alternate, so
 * the screen's workout is the last one saved exactly when both are A or both are B.
 */
function startedWorkout(saved: SavedData, shown: WorkoutToShow): SavedWorkout | undefined {
  const last = lastWorkout(saved)
  return last?.key === shown.key ? last : undefined
}

/**
 * Ticks a set as shown, starting the workout if this is its first. A full rest
 * starts too, unless no sets are left.
 */
export function logSet(
  saved: SavedData,
  shown: WorkoutToShow,
  exerciseId: ExerciseId,
  number: number,
  now: Date,
  timeZone: string,
): Change {
  const item = shown.supersets.flat().find(({ exercise }) => exercise.id === exerciseId)
  const set = item?.sets.find((candidate) => candidate.number === number)
  if (!item || !set) throw new Error(`Workout ${shown.key} has no set ${number} of ${exerciseId}`)

  const workout = startedWorkout(saved, shown) ?? {
    id: now.toISOString(),
    key: shown.key,
    day: dayOf(now, timeZone),
    startedAt: now.getTime(),
    endedAt: null,
  }
  const { weightKg, reps, target } = set
  const putSet: SavedSet = {
    workoutId: workout.id,
    exerciseId,
    number,
    weightKg,
    reps,
    target,
    setCount: item.sets.length,
  }
  const complete = everySetLogged(applyChange(saved, { putSet }), workout)
  return {
    putWorkout: { ...workout, endedAt: complete ? now.getTime() : null },
    putSet,
    rest: complete ? null : restAfter(putSet, saved.settings, now),
  }
}

/**
 * Unticks a set, which reopens an ended workout and cancels the rest if this set
 * started it. With no sets left, the workout never started.
 */
export function unlogSet(
  saved: SavedData,
  shown: WorkoutToShow,
  exerciseId: ExerciseId,
  number: number,
): Change {
  const workout = startedWorkout(saved, shown)
  const sets = saved.sets.filter(({ workoutId }) => workoutId === workout?.id)
  const deleteSet = sets.find((set) => set.exerciseId === exerciseId && set.number === number)
  if (!workout || !deleteSet) return {}
  const rest = saved.rest && sameSet(saved.rest.after, deleteSet) ? null : saved.rest
  return sets.length === 1
    ? { deleteSet, deleteWorkout: workout, rest }
    : { deleteSet, putWorkout: { ...workout, endedAt: null }, rest }
}

export function finishWorkout(saved: SavedData, shown: WorkoutToShow, now: Date): Change {
  const workout = startedWorkout(saved, shown)
  return workout ? { putWorkout: { ...workout, endedAt: now.getTime() }, rest: null } : {}
}

function everySetLogged(saved: SavedData, workout: SavedWorkout): boolean {
  return planFor(saved, workout.key, workout.id).flat().every(({ exerciseId, setCount }) =>
    Array.from({ length: setCount }, (_, index) => index + 1).every((number) =>
      saved.sets.some(
        (set) =>
          set.workoutId === workout.id && set.exerciseId === exerciseId && set.number === number,
      ),
    ),
  )
}
