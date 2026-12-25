import { useEffect, useRef, useState } from 'react'
import {
  type Answer,
  type BackupNudge,
  type Edit,
  type ExerciseId,
  type ExerciseToShow,
  mostDaysWithoutExport,
  type NextWorkoutToShow,
  type RepRange,
  type SetToShow,
  stallTimes,
  type WorkoutToShow,
} from '../rules'
import { formatDaysAway } from './formatDay'
import { type OpenEditor, PlanEditor } from './PlanEditor'
import { PromptNote } from './PromptNote'
import { SetSteppers } from './SetSteppers'

type SetActions = {
  onChangeWeight: (item: ExerciseToShow, number: number, step: 1 | -1) => void
  onChangeReps: (item: ExerciseToShow, number: number, step: 1 | -1) => void
  onToggleSet: (item: ExerciseToShow, set: SetToShow) => void
}

/** Each resolves to whether the change was saved. */
type PlanActions = {
  onSwap: (item: ExerciseToShow, id: ExerciseId) => Promise<boolean>
  onEdit: (item: ExerciseToShow, edit: Edit) => Promise<boolean>
  onAnswer: (item: ExerciseToShow, answer: Answer) => void
}

type WorkoutScreenProps = SetActions & PlanActions & {
  workout: WorkoutToShow
  /** Null while a workout is in progress. */
  next: NextWorkoutToShow | null
  /** Null while no export is suggested. */
  nudge: BackupNudge | null
  exporting: boolean
  onExport: () => void
  onHideNudge: () => void
  openId: ExerciseId | null
  /** Changes to bring the open exercise into view again. */
  scrollRequest: number
  onOpen: (id: ExerciseId | null) => void
  onKeepAllGoing: () => void
  onFinish: () => void
  onNext: () => void
}

export function WorkoutScreen({
  workout,
  next,
  nudge,
  exporting,
  onExport,
  onHideNudge,
  openId,
  scrollRequest,
  onOpen,
  onKeepAllGoing,
  onFinish,
  onNext,
  ...actions
}: WorkoutScreenProps) {
  return (
    <>
      <header>
        <h1>{workout.name}</h1>
        <p>{workout.status === 'ended' ? 'Workout complete' : workout.description}</p>
        {next && (
          <p className="next">
            Next: Workout {next.key} {formatDaysAway(next)}
          </p>
        )}
        {next?.suggestRest && <p>A rest day between workouts is best, but you can train today.</p>}
        <p className="note">Warm-up: {workout.warmUp}</p>
        <p className="note">{workout.effortCue}</p>
      </header>
      {nudge && (
        <div className="prompt" role="group" aria-label="Backup">
          <p>
            {nudge === 'never exported'
              ? 'You have no backup yet.'
              : `Your last backup is over ${mostDaysWithoutExport} days old.`}
          </p>
          <div className="prompt-buttons">
            <button type="button" className="setting-button" disabled={exporting} onClick={onExport}>
              Export
            </button>
            <button type="button" className="setting-button" onClick={onHideNudge}>
              Not now
            </button>
          </div>
        </div>
      )}
      {workout.stalledTogether.length > 0 && (
        <div className="prompt" role="group" aria-label="Several exercises have stopped progressing">
          <p>
            No change in {stallTimes} workouts:{' '}
            {workout.stalledTogether.map(({ exercise }) => exercise.name).join(', ')}. Eating and sleeping enough? You could also do 2 sets instead of 3 this week.
          </p>
          <div className="prompt-buttons">
            <button type="button" className="setting-button" onClick={onKeepAllGoing}>
              Keep going
            </button>
          </div>
        </div>
      )}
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

function ExerciseRow({ item, open, scrollRequest, onToggle, ...actions }: ExerciseRowProps) {
  const { exercise, sets } = item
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
      {open && <ExerciseDetails item={item} {...actions} />}
    </div>
  )
}

type ExerciseDetailsProps = SetActions & PlanActions & { item: ExerciseToShow }

function ExerciseDetails({ item, onSwap, onEdit, onAnswer, ...setActions }: ExerciseDetailsProps) {
  const { exercise, sets, reason, prompt } = item
  const [editor, setEditor] = useState<OpenEditor>(null)

  return (
    <>
      <p className="reason">{reason}</p>
      {prompt && (
        <PromptNote
          exercise={exercise}
          prompt={prompt}
          onAnswer={(answer) => onAnswer(item, answer)}
          onChooseSwap={() => setEditor('swap')}
          onSwap={(id) => void onSwap(item, id)}
        />
      )}
      <p className="cue">{exercise.cue}</p>
      <ol aria-label={`${exercise.name} sets`}>
        {sets.map((set) => (
          <SetRow key={set.number} item={item} set={set} {...setActions} />
        ))}
      </ol>
      <PlanEditor
        item={item}
        open={editor}
        onOpen={setEditor}
        onSwap={(id) => onSwap(item, id)}
        onEdit={(edit) => onEdit(item, edit)}
      />
    </>
  )
}

type SetRowProps = SetActions & { item: ExerciseToShow; set: SetToShow }

function SetRow({ item, set, onChangeWeight, onChangeReps, onToggleSet }: SetRowProps) {
  const { number, logged, weightKg, reps } = set
  return (
    <li>
      <span className="number">{number}</span>
      <SetSteppers
        weightKg={weightKg}
        reps={reps}
        fixed={logged}
        onStep={(part, step) => (part === 'weight' ? onChangeWeight : onChangeReps)(item, number, step)}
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
