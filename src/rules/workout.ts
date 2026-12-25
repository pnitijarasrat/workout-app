import { dayOf } from './day'
import { type Exercise, type ExerciseId, getExercise } from './exercises'
import { lastWorkout, type SavedData, type SavedSet, type Target } from './log'
import {
  description,
  effortCue,
  type PlannedExercise,
  plan,
  type WorkoutKey,
  warmUp,
} from './plan'

export type SetToShow = {
  /** 1 for the exercise's first set. */
  number: number
  logged: boolean
  /** What was logged, or what a tick would log. Null for a bodyweight exercise. */
  weightKg: number | null
  reps: number
  target: Target
}

export type ExerciseToShow = { exercise: Exercise; sets: SetToShow[] }

export type WorkoutToShow = {
  /** Null until the first tick. */
  id: string | null
  key: WorkoutKey
  name: string
  description: string
  warmUp: string
  effortCue: string
  status: 'not started' | 'in progress' | 'ended'
  /** The workout after this one. */
  next: WorkoutKey
  supersets: ExerciseToShow[][]
}

/** The user's changes to sets not yet ticked, by exercise and set number. */
export type Drafts = Partial<Record<ExerciseId, Record<number, Draft>>>
type Draft = { weightKg?: number | null; reps?: number }

const weightStepKg = 2
const lightestKg = 2
const heaviestKg = 24

const other = (key: WorkoutKey): WorkoutKey => (key === 'A' ? 'B' : 'A')

/**
 * The workout for now. An ended workout stays until its day is over, so it can be
 * corrected, unless the user has moved on from it, given as `leftId`.
 */
export function workoutToShow(
  saved: SavedData,
  now: Date,
  timeZone: string,
  drafts: Drafts = {},
  leftId: string | null = null,
): WorkoutToShow {
  const last = lastWorkout(saved)
  // Flying west can put the clock before the workout's day, which hasn't ended then.
  const isToday = last !== undefined && dayOf(now, timeZone) <= last.day
  const current = isToday && last.id !== leftId ? last : undefined
  const key = current?.key ?? (last ? other(last.key) : 'A')
  const logged = saved.sets.filter(({ workoutId }) => workoutId === current?.id)

  return {
    id: current?.id ?? null,
    key,
    name: `Workout ${key}`,
    description,
    warmUp,
    effortCue,
    status: !current ? 'not started' : current.endedAt === null ? 'in progress' : 'ended',
    next: other(key),
    supersets: plan[key].map((superset) =>
      superset.map((planned) => showExercise(planned, logged, drafts[planned.exerciseId] ?? {})),
    ),
  }
}

function showExercise(
  { exerciseId, setCount, repRange }: PlannedExercise,
  logged: SavedSet[],
  drafts: Record<number, Draft>,
): ExerciseToShow {
  const exercise = getExercise(exerciseId)
  const sets: SetToShow[] = []
  let carriedKg = exercise.startKg
  for (let number = 1; number <= setCount; number++) {
    const done = logged.find((set) => set.exerciseId === exerciseId && set.number === number)
    const target = done?.target ?? { weightKg: carriedKg, repRange }
    const { weightKg = target.weightKg, reps = repRange.min } = done ?? drafts[number] ?? {}
    sets.push({ number, logged: done !== undefined, weightKg, reps, target })
    // A changed weight carries to the sets after it, whether changed here or carried here before.
    if (weightKg !== target.weightKg || weightKg !== exercise.startKg) carriedKg = weightKg
  }
  return { exercise, sets }
}

/** Moves a set's weight one step, and takes the later sets to the same weight. */
export function changeWeight(
  drafts: Drafts,
  { exercise, sets }: ExerciseToShow,
  number: number,
  step: 1 | -1,
): Drafts {
  const set = sets.find((candidate) => candidate.number === number)
  if (!set || set.weightKg === null) return drafts

  const weightKg = Math.min(heaviestKg, Math.max(lightestKg, set.weightKg + step * weightStepKg))
  return sets
    .filter((candidate) => candidate.number >= number && !candidate.logged)
    .reduce((all, candidate) => editDraft(all, exercise.id, candidate.number, { weightKg }), drafts)
}

/** Moves a set's reps by one. Other sets keep theirs. */
export function changeReps(
  drafts: Drafts,
  { exercise, sets }: ExerciseToShow,
  number: number,
  step: 1 | -1,
): Drafts {
  const set = sets.find((candidate) => candidate.number === number)
  if (!set) return drafts
  return editDraft(drafts, exercise.id, number, { reps: Math.max(1, set.reps + step) })
}

/** Keeps an unticked set's logged weight and reps on screen, ready to correct. */
export function keepLogged(
  drafts: Drafts,
  { exercise }: ExerciseToShow,
  { number, weightKg, reps }: SetToShow,
): Drafts {
  return editDraft(drafts, exercise.id, number, { weightKg, reps })
}

function editDraft(drafts: Drafts, id: ExerciseId, number: number, edit: Draft): Drafts {
  const own = drafts[id]
  return { ...drafts, [id]: { ...own, [number]: { ...own?.[number], ...edit } } }
}

/**
 * Where to go after ticking a set: the superset partner, else the same exercise,
 * else the next unfinished one, coming round to the start. Null when all are done.
 */
export function nextExercise({ supersets }: WorkoutToShow, ticked: ExerciseId): ExerciseId | null {
  const at = supersets.findIndex((superset) => superset.some(({ exercise }) => exercise.id === ticked))
  const partnerFirst = supersets[at]?.toSorted(
    (a, b) => Number(a.exercise.id === ticked) - Number(b.exercise.id === ticked),
  )
  const order = [...(partnerFirst ?? []), ...supersets.slice(at + 1).flat(), ...supersets.slice(0, at).flat()]
  return order.find(({ sets }) => sets.some(({ logged }) => !logged))?.exercise.id ?? null
}
