import { useEffect, useRef } from 'react'
import type { Edit, ExerciseId, ExerciseToShow, RepRange, SetToShow, WorkoutToShow } from '../rules'
import { PlanEditor } from './PlanEditor'
import { Stepper } from './Stepper'

type SetActions = {
  onChangeWeight: (item: ExerciseToShow, number: number, step: 1 | -1) => void
  onChangeReps: (item: ExerciseToShow, number: number, step: 1 | -1) => void
  onToggleSet: (item: ExerciseToShow, set: SetToShow) => void
}

/** Each resolves to whether the change was saved. */
type PlanActions = {
  onSwap: (item: ExerciseToShow, id: ExerciseId) => Promise<boolean>
  onEdit: (item: ExerciseToShow, edit: Edit) => Promise<boolean>
}

type WorkoutScreenProps = SetActions & PlanActions & {
  workout: WorkoutToShow
  openId: ExerciseId | null
  /** Changes to bring the open exercise into view again. */
  scrollRequest: number
  onOpen: (id: ExerciseId | null) => void
  onFinish: () => void
  onNext: () => void
}

export function WorkoutScreen({
  workout,
  openId,
  scrollRequest,
  onOpen,
  onFinish,
  onNext,
  ...actions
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
                scrollRequest={scrollRequest}
                onToggle={() => onOpen(open ? null : id)}
                {...actions}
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

type ExerciseRowProps = SetActions & PlanActions & {
  item: ExerciseToShow
  open: boolean
  scrollRequest: number
  onToggle: () => void
}

function ExerciseRow({ item, open, scrollRequest, onToggle, onSwap, onEdit, ...setActions }: ExerciseRowProps) {
  const { exercise, sets, reason } = item
  const row = useRef<HTMLDivElement>(null)

  // A tick or the rest bar can lead to an exercise that is off screen.
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: 'nearest' })
  }, [open, scrollRequest])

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
          <p className="reason">{reason}</p>
          <p className="cue">{exercise.cue}</p>
          <ol aria-label={`${exercise.name} sets`}>
            {sets.map((set) => (
              <SetRow key={set.number} item={item} set={set} {...setActions} />
            ))}
          </ol>
          <PlanEditor item={item} onSwap={(id) => onSwap(item, id)} onEdit={(edit) => onEdit(item, edit)} />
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

function summarise(sets: SetToShow[]) {
  const next = sets.find(({ logged }) => !logged)
  if (!next) return 'Done'
  return `${formatTargets(sets)}, ${formatWeight(next.weightKg)}`
}

/** Such as "3 × 10-20", or "12/11/11" when the sets differ. */
function formatTargets(sets: SetToShow[]) {
  const targets = sets.map(({ target }) => `${target.reps ?? formatRange(target.repRange)}`)
  return new Set(targets).size === 1 ? `${targets.length} × ${targets[0]}` : targets.join('/')
}

const formatRange = ({ min, max }: RepRange) => `${min}-${max}`

const formatWeight = (weightKg: number | null) =>
  weightKg === null ? 'bodyweight' : `${weightKg} kg`
