import { dayOf } from './day'
import { stepWeight } from './dumbbell'
import { type Exercise, type ExerciseId, getExercise } from './exercises'
import { lastWorkout, type SavedData, type SavedSet, type Target } from './log'
import {
  description,
  effortCue,
  type Place,
  type PlannedExercise,
  type WorkoutKey,
  warmUp,
} from './plan'
import { type Edit, exercisesFor, latestIn, latestPlan, planFor, sameEdit } from './planChanges'
import type { Prompt } from './prompts'
import { type ExerciseTargets, targetsFor } from './progression'

export type SetToShow = {
  /** 1 for the exercise's first set. */
  number: number
  logged: boolean
  /** What was logged, or what a tick would log. Null for a bodyweight exercise. */
  weightKg: number | null
  reps: number
  target: Target
}

export type ExerciseToShow = {
  place: Place
  exercise: Exercise
  sets: SetToShow[]
  /** Why the targets are what they are. */
  reason: string
  /** A choice to offer, until a set is logged. Null if there is none. */
  prompt: Prompt | null
  /** The question a swap answers: the prompt, or a stall in the combined note. */
  swapAnswers: Prompt | null
  /** What it can be swapped for, including the way back to the original. */
  swaps: Exercise[]
  /** The sets and rep range as last changed, to edit from. */
  edit: Edit
  /** A change to this place that starts next time, or null if there is none. */
  nextTime: ({ exercise: Exercise } & Edit) | null
}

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
  /**
   * The stalls that share one combined note, from both workouts. Empty when there
   * are too few, and each exercise then has its own.
   */
  stalledTogether: Pick<ExerciseToShow, 'exercise' | 'prompt'>[]
}

const combinedStalls = 3

/** The user's changes to sets not yet ticked, by exercise and set number. */
export type Drafts = Partial<Record<ExerciseId, Record<number, Draft>>>
type Draft = { weightKg?: number | null; reps?: number }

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
  const day = current?.day ?? dayOf(now, timeZone)
  // Leaving out the current workout keeps its targets fixed while it is logged.
  const before = { ...saved, workouts: saved.workouts.filter(({ id }) => id !== current?.id) }

  const supersets = planFor(saved, key, current?.id ?? null).map((superset) =>
    superset.map((planned) => ({ planned, targets: targetsFor(before, planned, day) })),
  )
  const inOther = latestPlan(saved, other(key)).flat()
  const stalls = [
    ...supersets.flat(),
    ...inOther.map((planned) => ({ planned, targets: targetsFor(before, planned, day) })),
  ]
    .filter(({ targets }) => targets.prompt?.kind === 'stall')
    .map(({ planned, targets }) => ({ exercise: getExercise(planned.exerciseId), prompt: targets.prompt }))
    // An exercise in both workouts has one history, so one stall.
    .filter(({ exercise }, index, all) => all.findIndex((stall) => stall.exercise.id === exercise.id) === index)
  const areCombined = stalls.length >= combinedStalls

  return {
    id: current?.id ?? null,
    key,
    name: `Workout ${key}`,
    description,
    warmUp,
    effortCue,
    status: !current ? 'not started' : current.endedAt === null ? 'in progress' : 'ended',
    next: other(key),
    supersets: supersets.map((superset) =>
      superset.map(({ planned, targets }) => {
        const shown = showExercise(planned, targets, logged, drafts[planned.exerciseId] ?? {})
        const prompt = areCombined && shown.prompt?.kind === 'stall' ? null : shown.prompt
        return { ...shown, prompt, swapAnswers: shown.prompt, ...showChanges(planned, latestIn(saved, planned.place)) }
      }),
    ),
    stalledTogether: areCombined ? stalls : [],
  }
}

function showExercise(
  { exerciseId, setCount, repRange }: PlannedExercise,
  targets: ExerciseTargets,
  logged: SavedSet[],
  drafts: Record<number, Draft>,
): Pick<ExerciseToShow, 'exercise' | 'sets' | 'reason' | 'prompt'> {
  const sets: SetToShow[] = []
  let carriedKg = targets.weightKg
  for (let number = 1; number <= setCount; number++) {
    const done = logged.find((set) => set.exerciseId === exerciseId && set.number === number)
    const target = done?.target ?? {
      weightKg: carriedKg,
      reps: targets.reps[number - 1] ?? null,
      repRange,
    }
    const { weightKg = target.weightKg, reps = target.reps ?? repRange.min } = done ?? drafts[number] ?? {}
    sets.push({ number, logged: done !== undefined, weightKg, reps, target })
    // A changed weight carries to the sets after it, whether changed here or carried here before.
    if (weightKg !== target.weightKg || weightKg !== targets.weightKg) carriedKg = weightKg
  }
  // Once a set is logged the targets stay fixed, so the question waits for next time.
  const prompt = sets.some((set) => set.logged) ? null : targets.prompt
  return { exercise: getExercise(exerciseId), sets, reason: targets.reason, prompt }
}

function showChanges(
  now: PlannedExercise,
  latest: PlannedExercise,
): Pick<ExerciseToShow, 'place' | 'swaps' | 'edit' | 'nextTime'> {
  const { place, exerciseId, setCount, repRange } = latest
  const isNow = now.exerciseId === exerciseId && sameEdit(now, latest)
  return {
    place,
    swaps: exercisesFor(place).filter(({ id }) => id !== exerciseId),
    edit: { setCount, repRange },
    nextTime: isNow ? null : { exercise: getExercise(exerciseId), setCount, repRange },
  }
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

  const weightKg = stepWeight(set.weightKg, step)
  return sets
    .filter((candidate) => candidate.number >= number && !candidate.logged)
    .reduce((all, candidate) => editDraft(all, exercise.id, candidate.number, { weightKg }), drafts)
}

/** One rep more or fewer, but never none. */
export const stepReps = (reps: number, step: 1 | -1) => Math.max(1, reps + step)

/** Moves a set's reps by one. Other sets keep theirs. */
export function changeReps(
  drafts: Drafts,
  { exercise, sets }: ExerciseToShow,
  number: number,
  step: 1 | -1,
): Drafts {
  const set = sets.find((candidate) => candidate.number === number)
  if (!set) return drafts
  return editDraft(drafts, exercise.id, number, { reps: stepReps(set.reps, step) })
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
