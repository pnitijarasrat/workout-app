import { useState } from 'react'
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
import { Chevron, OpeningCard, OpeningCards } from './OpeningCards'
import { type OpenEditor, PlanEditor } from './PlanEditor'
import { PromptNote } from './PromptNote'
import { SetSteppers } from './SetSteppers'
import { Unfold } from './Unfold'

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
  const [adviceOpen, setAdviceOpen] = useState(false)
  return (
    <>
      <header>
        <h1>{workout.name}</h1>
        <p>{workout.status === 'ended' ? 'Workout complete' : workout.description}</p>
        {/* Always a line here, so the first tick doesn't move the exercises. */}
        <p className="next">{next ? `Next: Workout ${next.key} ${formatDaysAway(next)}` : 'In progress'}</p>
        {next?.suggestRest && <p>A rest day between workouts is best, but you can train today.</p>}
      </header>
      <div className="advice">
        <button type="button" aria-expanded={adviceOpen} onClick={() => setAdviceOpen(!adviceOpen)}>
          How to train <Chevron />
        </button>
        <Unfold open={adviceOpen}>
          <p>Warm-up: {workout.warmUp}</p>
          <p>{workout.effortCue}</p>
        </Unfold>
      </div>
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
      <OpeningCards openId={openId} scrollRequest={scrollRequest}>
        {workout.supersets.map((superset, index) => (
          <section key={index} className="superset" aria-labelledby={`superset-${index}`}>
            <h2 id={`superset-${index}`}>Superset {index + 1}</h2>
            <div className="pair">
              {superset.map((item) => {
                const { id, name } = item.exercise
                const open = id === openId
                return (
                  <OpeningCard
                    key={id}
                    id={id}
                    name={name}
                    summary={summarise(item.sets)}
                    aside={<SetDots sets={item.sets} />}
                    open={open}
                    onToggle={() => onOpen(open ? null : id)}
                  >
                    <ExerciseDetails item={item} {...actions} />
                  </OpeningCard>
                )
              })}
            </div>
          </section>
        ))}
      </OpeningCards>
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

/** One dot per set, filled once it is logged. */
function SetDots({ sets }: { sets: SetToShow[] }) {
  const loggedCount = sets.filter(({ logged }) => logged).length
  return (
    <span className="dots" role="img" aria-label={`${loggedCount} of ${sets.length} sets done`}>
      {sets.map(({ number, logged }) => (
        <i key={number} className={logged ? 'logged' : undefined} />
      ))}
    </span>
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
    <li className={logged ? 'logged' : undefined}>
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
  return `${formatTargets(sets)} · ${formatWeight(next.weightKg)}`
}

/** Such as "3 sets · 10-20 reps", or "12/11/11 reps" when the sets differ. */
function formatTargets(sets: SetToShow[]) {
  const targets = sets.map(({ target }) => `${target.reps ?? formatRange(target.repRange)}`)
  if (new Set(targets).size > 1) return `${targets.join('/')} reps`
  return `${targets.length} ${targets.length === 1 ? 'set' : 'sets'} · ${targets[0]} reps`
}

const formatRange = ({ min, max }: RepRange) => `${min}-${max}`

const formatWeight = (weightKg: number | null) =>
  weightKg === null ? 'bodyweight' : `${weightKg} kg`
