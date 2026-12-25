type ExerciseDetails = {
  name: string
  /** One short, plain sentence. */
  cue: string
  /** Starting weight on one dumbbell's dial, or null for bodyweight. */
  startKg: number | null
  body: 'upper' | 'lower'
}

/**
 * Every exercise the app ships with. The keys are permanent identifiers: saved
 * data and backups refer to them, so never rename, reuse or remove one.
 */
const catalogue = {
  'goblet-squat': {
    name: 'Goblet squat',
    cue: 'Hold one dumbbell at your chest and sit down between your knees with your chest tall.',
    startKg: 10,
    body: 'lower',
  },
  'lateral-raise': {
    name: 'Lateral raise',
    cue: 'Raise your arms out to the sides to shoulder height, then lower them slowly.',
    startKg: 2,
    body: 'upper',
  },
  'floor-press': {
    name: 'Floor press',
    cue: 'Lie on your back, lower until your elbows touch the floor, pause, then press up.',
    startKg: 8,
    body: 'upper',
  },
  'one-arm-row': {
    name: 'One-arm row',
    cue: 'Lean on a chair and pull the dumbbell to your hip, weaker side first.',
    startKg: 8,
    body: 'upper',
  },
  'romanian-deadlift': {
    name: 'Romanian deadlift',
    cue: 'Push your hips back with soft knees and a flat back until your hamstrings feel tight.',
    startKg: 10,
    body: 'lower',
  },
  curl: {
    name: 'Curl',
    cue: 'Keep your elbows still at your sides and lower the dumbbells slowly.',
    startKg: 4,
    body: 'upper',
  },
  'split-squat': {
    name: 'Split squat',
    cue: 'Stand in a long stride and lower your back knee straight down, weaker leg first.',
    startKg: 6,
    body: 'lower',
  },
  'overhead-press': {
    name: 'Overhead press',
    cue: 'Keep your ribs down and press both dumbbells straight up from your shoulders.',
    startKg: 6,
    body: 'upper',
  },
  'two-arm-bent-over-row': {
    name: 'Two-arm bent-over row',
    cue: 'Hinge forward with a flat back and pull both dumbbells to your hips.',
    startKg: 8,
    body: 'upper',
  },
  'push-up': {
    name: 'Push-up',
    cue: 'Keep your body in one straight line and lower your chest almost to the floor.',
    startKg: null,
    body: 'upper',
  },
  'one-leg-calf-raise': {
    name: 'One-leg calf raise',
    cue: 'Hold something for balance, rise as high as you can and lower slowly, weaker leg first.',
    startKg: null,
    body: 'lower',
  },
  'two-dumbbell-squat': {
    name: 'Two-dumbbell squat',
    cue: 'Hold a dumbbell at each side and sit down with your chest tall and heels on the floor.',
    startKg: 8,
    body: 'lower',
  },
  'reverse-lunge': {
    name: 'Reverse lunge',
    cue: 'Step back, lower your back knee towards the floor and push up through your front foot, weaker leg first.',
    startKg: 6,
    body: 'lower',
  },
  'rear-foot-raised-split-squat': {
    name: 'Rear-foot-raised split squat',
    cue: 'Rest your back foot on a chair and lower straight down over your front foot, weaker leg first.',
    startKg: 4,
    body: 'lower',
  },
  'step-up': {
    name: 'Step-up',
    cue: 'Put your whole foot on a sturdy step and stand up without pushing off the floor, weaker leg first.',
    startKg: 6,
    body: 'lower',
  },
  'feet-raised-push-up': {
    name: 'Feet-raised push-up',
    cue: 'Put your feet on a chair and lower your chest almost to the floor with your body straight.',
    startKg: null,
    body: 'upper',
  },
  'hands-raised-push-up': {
    name: 'Hands-raised push-up',
    cue: 'Put your hands on a sturdy chair and lower your chest to its edge with your body straight.',
    startKg: null,
    body: 'upper',
  },
  'one-arm-overhead-press': {
    name: 'One-arm overhead press',
    cue: 'Stand tall and press one dumbbell straight up without leaning, weaker arm first.',
    startKg: 6,
    body: 'upper',
  },
  'seated-overhead-press': {
    name: 'Seated overhead press',
    cue: 'Sit tall with your feet flat and press both dumbbells straight up.',
    startKg: 6,
    body: 'upper',
  },
  'staggered-stance-row': {
    name: 'Staggered-stance row',
    cue: 'Put one foot back, hinge forward and pull the dumbbell to your hip, weaker side first.',
    startKg: 8,
    body: 'upper',
  },
  'staggered-stance-deadlift': {
    name: 'Staggered-stance deadlift',
    cue: 'Keep most of your weight on your front leg and push your hips back, weaker leg first.',
    startKg: 8,
    body: 'lower',
  },
  'one-leg-deadlift': {
    name: 'One-leg deadlift',
    cue: 'Stand on one leg and tip forward from the hip with a flat back, weaker leg first.',
    startKg: 6,
    body: 'lower',
  },
  'sliding-leg-curl': {
    name: 'Sliding leg curl',
    cue: 'Lie on your back with your hips up, slide your heels away slowly, then pull them back.',
    startKg: null,
    body: 'lower',
  },
  'one-arm-lateral-raise': {
    name: 'One-arm lateral raise',
    cue: 'Raise one arm out to the side to shoulder height without leaning, weaker arm first.',
    startKg: 2,
    body: 'upper',
  },
  'seated-lateral-raise': {
    name: 'Seated lateral raise',
    cue: 'Sit tall and raise your arms out to the sides to shoulder height without swinging.',
    startKg: 2,
    body: 'upper',
  },
  'hammer-curl': {
    name: 'Hammer curl',
    cue: 'Curl with your palms facing each other and your elbows still.',
    startKg: 4,
    body: 'upper',
  },
  'alternating-curl': {
    name: 'Alternating curl',
    cue: 'Curl one arm at a time with your elbows still, weaker arm first.',
    startKg: 4,
    body: 'upper',
  },
  'heel-off-step-calf-raise': {
    name: 'One-leg raise with heel off a step',
    cue: 'Let your heel drop below the step, then rise as high as you can, weaker leg first.',
    startKg: null,
    body: 'lower',
  },
  'two-leg-calf-raise': {
    name: 'Two-leg raise',
    cue: 'Rise onto the balls of both feet as high as you can, pause, then lower slowly.',
    startKg: null,
    body: 'lower',
  },
} satisfies Record<string, ExerciseDetails>

export type ExerciseId = keyof typeof catalogue
export type Exercise = ExerciseDetails & { id: ExerciseId }

export function getExercise(id: ExerciseId): Exercise {
  return { id, ...catalogue[id] }
}

export function allExercises(): Exercise[] {
  return (Object.keys(catalogue) as ExerciseId[]).map(getExercise)
}

/** The fixed swap list of each exercise in the plan. */
const alternatives: Partial<Record<ExerciseId, ExerciseId[]>> = {
  'goblet-squat': ['two-dumbbell-squat', 'reverse-lunge'],
  'split-squat': ['reverse-lunge', 'rear-foot-raised-split-squat', 'step-up'],
  'floor-press': ['push-up', 'feet-raised-push-up'],
  'overhead-press': ['one-arm-overhead-press', 'seated-overhead-press'],
  'one-arm-row': ['two-arm-bent-over-row', 'staggered-stance-row'],
  'two-arm-bent-over-row': ['one-arm-row', 'staggered-stance-row'],
  'romanian-deadlift': ['staggered-stance-deadlift', 'one-leg-deadlift', 'sliding-leg-curl'],
  'lateral-raise': ['one-arm-lateral-raise', 'seated-lateral-raise'],
  curl: ['hammer-curl', 'alternating-curl'],
  'push-up': ['hands-raised-push-up', 'feet-raised-push-up', 'floor-press'],
  'one-leg-calf-raise': ['heel-off-step-calf-raise', 'two-leg-calf-raise'],
}

/** Easier exercises for when there is no lighter weight, the closest first. */
const easierAlternatives: Partial<Record<ExerciseId, ExerciseId[]>> = {
  'push-up': ['hands-raised-push-up'],
  'feet-raised-push-up': ['push-up', 'hands-raised-push-up'],
  'one-leg-calf-raise': ['two-leg-calf-raise'],
  'heel-off-step-calf-raise': ['two-leg-calf-raise'],
}

/**
 * Harder exercises for when there is no heavier weight, the closest first. Exercises
 * whose alternatives are about as hard, such as other curls, have none.
 */
const harderAlternatives: Partial<Record<ExerciseId, ExerciseId[]>> = {
  'goblet-squat': ['two-dumbbell-squat', 'reverse-lunge'],
  'two-dumbbell-squat': ['reverse-lunge'],
  'split-squat': ['rear-foot-raised-split-squat'],
  'reverse-lunge': ['rear-foot-raised-split-squat'],
  'step-up': ['rear-foot-raised-split-squat'],
  'romanian-deadlift': ['staggered-stance-deadlift', 'one-leg-deadlift'],
  'staggered-stance-deadlift': ['one-leg-deadlift'],
  'hands-raised-push-up': ['push-up', 'feet-raised-push-up'],
  'push-up': ['feet-raised-push-up'],
  'two-leg-calf-raise': ['one-leg-calf-raise', 'heel-off-step-calf-raise'],
  'one-leg-calf-raise': ['heel-off-step-calf-raise'],
}

const closestIn =
  (lists: Partial<Record<ExerciseId, ExerciseId[]>>) =>
  (id: ExerciseId, offered: Exercise[]): Exercise | undefined => {
    const closestId = lists[id]?.find((other) => offered.some((exercise) => exercise.id === other))
    return closestId && getExercise(closestId)
  }

/** The closest easier or harder exercise among those on offer. */
export const easierSwap = closestIn(easierAlternatives)
export const harderSwap = closestIn(harderAlternatives)

export function swapAlternatives(id: ExerciseId): Exercise[] {
  return (alternatives[id] ?? []).map(getExercise)
}
