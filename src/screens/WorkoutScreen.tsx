import { useEffect, useRef } from 'react'
import type { ExerciseId, ExerciseToShow, RepRange, SetToShow, WorkoutToShow } from '../rules'

type SetActions = {
  onChangeWeight: (item: ExerciseToShow, number: number, step: 1 | -1) => void
  onChangeReps: (item: ExerciseToShow, number: number, step: 1 | -1) => void
  onToggleSet: (item: ExerciseToShow, set: SetToShow) => void
}

type WorkoutScreenProps = SetActions & {
  workout: WorkoutToShow
  openId: ExerciseId | null
  onOpen: (id: ExerciseId | null) => void
  onFinish: () => void
  onNext: () => void
}

export function WorkoutScreen({
  workout,
  openId,
  onOpen,
  onFinish,
  onNext,
  ...setActions
}: WorkoutScreenProps) {
  return (
    <>
      <header>
        <h1>{workout.name}</h1>
        <p>{workout.status === 'ended' ? 'Workout complete' : workout.description}</p>
        <p className="note">Warm-up: {workout.warmUp}</p>
        <p className="note">{workout.effortCue}</p>
      </header>
      {workout.supersets.map((superset, index) => (
        <section key={index} aria-labelledby={`superset-${index}`}>
          <h2 id={`superset-${index}`}>Superset {index + 1}</h2>
          {superset.map((item) => {
            const { id } = item.exercise
            const open = id === openId
            return (
              <ExerciseRow
                key={id}
                item={item}
                open={open}
                onToggle={() => onOpen(open ? null : id)}
                {...setActions}
              />
            )
          })}
        </section>
      ))}
      {workout.status === 'in progress' && (
        <button type="button" className="action" onClick={onFinish}>
          Finish workout
        </button>
      )}
      {workout.status === 'ended' && (
        <button type="button" className="action" onClick={onNext}>
          Go to Workout {workout.next}
        </button>
      )}
    </>
  )
}

type ExerciseRowProps = SetActions & { item: ExerciseToShow; open: boolean; onToggle: () => void }

function ExerciseRow({ item, open, onToggle, ...setActions }: ExerciseRowProps) {
  const { exercise, sets } = item
  const row = useRef<HTMLDivElement>(null)

  // A tick can open an exercise that is off screen.
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  return (
    <div className="exercise" ref={row}>
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle}>
          <span className="name">{exercise.name}</span>{' '}
          <span className="summary">{summarise(sets)}</span>
        </button>
      </h3>
      {open && (
        <>
          <p className="cue">{exercise.cue}</p>
          <ol aria-label={`${exercise.name} sets`}>
            {sets.map((set) => (
              <SetRow key={set.number} item={item} set={set} {...setActions} />
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

type SetRowProps = SetActions & { item: ExerciseToShow; set: SetToShow }

function SetRow({ item, set, onChangeWeight, onChangeReps, onToggleSet }: SetRowProps) {
  const { number, logged, weightKg, reps } = set
  return (
    <li>
      <span className="number">{number}</span>
      {weightKg === null ? (
        <span />
      ) : (
        <Stepper
          value={weightKg}
          unit="kg"
          less="Less weight"
          more="More weight"
          fixed={logged}
          onStep={(step) => onChangeWeight(item, number, step)}
        />
      )}
      <Stepper
        value={reps}
        unit="reps"
        less="Fewer reps"
        more="More reps"
        fixed={logged}
        onStep={(step) => onChangeReps(item, number, step)}
      />
      <button
        type="button"
        className="tick"
        role="checkbox"
        aria-checked={logged}
        aria-label={`Set ${number}`}
        onClick={() => onToggleSet(item, set)}
      >
        <span>{logged && '✓'}</span>
      </button>
    </li>
  )
}

type StepperProps = {
  value: number
  unit: string
  less: string
  more: string
  /** A logged set must be unticked before it can change. */
  fixed: boolean
  onStep: (step: 1 | -1) => void
}

function Stepper({ value, unit, less, more, fixed, onStep }: StepperProps) {
  return (
    <div className="stepper">
      {!fixed && (
        <button type="button" aria-label={less} onClick={() => onStep(-1)}>
          −
        </button>
      )}
      <span className="value">
        {value} <small>{unit}</small>
      </span>
      {!fixed && (
        <button type="button" aria-label={more} onClick={() => onStep(1)}>
          +
        </button>
      )}
    </div>
  )
}

function summarise(sets: SetToShow[]) {
  const next = sets.find(({ logged }) => !logged)
  if (!next) return 'Done'
  return `${sets.length} × ${formatRange(next.target.repRange)}, ${formatWeight(next.weightKg)}`
}

const formatRange = ({ min, max }: RepRange) => `${min}-${max}`

const formatWeight = (weightKg: number | null) =>
  weightKg === null ? 'bodyweight' : `${weightKg} kg`
