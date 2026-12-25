import { useState } from 'react'
import {
  changeCorrection,
  type Correction,
  type ExerciseProgress,
  type HistoryToShow,
  type PastWorkout,
  type SavedSet,
} from '../rules'
import { ProgressLine } from './ProgressLine'
import { Stepper } from './Stepper'

/** Resolves to whether the correction was saved. */
type OnCorrect = (set: SavedSet, correction: Correction) => Promise<boolean>

type HistoryScreenProps = {
  history: HistoryToShow
  onCorrect: OnCorrect
  onClose: () => void
}

const views = ['Workouts', 'Exercises'] as const

export function HistoryScreen({ history, onCorrect, onClose }: HistoryScreenProps) {
  const [view, setView] = useState<(typeof views)[number]>('Workouts')
  const [openId, setOpenId] = useState<string | null>(null)
  const { workouts, exercises } = history
  const toggle = (id: string) => setOpenId(id === openId ? null : id)

  return (
    <>
      <button type="button" className="back" onClick={onClose}>
        ‹ Back
      </button>
      <header>
        <h1>History</h1>
      </header>
      {workouts.length === 0 ? (
        <p className="empty">No past workouts yet. Each one appears here once it ends.</p>
      ) : (
        <>
          <div className="views" role="group" aria-label="Show">
            {views.map((name) => (
              <button key={name} type="button" aria-pressed={name === view} onClick={() => setView(name)}>
                {name}
              </button>
            ))}
          </div>
          {view === 'Workouts'
            ? workouts.map((workout) => (
                <Row
                  key={workout.id}
                  name={workout.name}
                  summary={formatDay(workout.day)}
                  open={workout.id === openId}
                  onToggle={() => toggle(workout.id)}
                >
                  <WorkoutDetails workout={workout} onCorrect={onCorrect} />
                </Row>
              ))
            : exercises.map((progress) => (
                <Row
                  key={progress.exercise.id}
                  name={progress.exercise.name}
                  summary={formatSets(progress.points.at(-1)!.sets)}
                  open={progress.exercise.id === openId}
                  onToggle={() => toggle(progress.exercise.id)}
                >
                  <ProgressDetails progress={progress} />
                </Row>
              ))}
        </>
      )}
    </>
  )
}

type RowProps = {
  name: string
  summary: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}

function Row({ name, summary, open, onToggle, children }: RowProps) {
  return (
    <div className="exercise">
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle}>
          <span className="name">{name}</span> <span className="summary">{summary}</span>
        </button>
      </h3>
      {open && children}
    </div>
  )
}

function WorkoutDetails({ workout, onCorrect }: { workout: PastWorkout; onCorrect: OnCorrect }) {
  return workout.exercises.map(({ exercise, sets }) => (
    <div key={exercise.id}>
      <h4>{exercise.name}</h4>
      <ol className="past-sets" aria-label={`${exercise.name} sets`}>
        {sets.map((set) => (
          <PastSet key={set.number} set={set} onCorrect={onCorrect} />
        ))}
      </ol>
    </div>
  ))
}

function PastSet({ set, onCorrect }: { set: SavedSet; onCorrect: OnCorrect }) {
  const [correction, setCorrection] = useState<Correction | null>(null)
  const { weightKg, reps } = correction ?? set
  const step = (part: 'weight' | 'reps') => (by: 1 | -1) =>
    setCorrection((current) => current && changeCorrection(current, part, by))

  return (
    <li>
      <span className="number">{set.number}</span>
      {weightKg === null ? (
        <span />
      ) : (
        <Stepper
          value={weightKg}
          unit="kg"
          less="Less weight"
          more="More weight"
          fixed={!correction}
          onStep={step('weight')}
        />
      )}
      <Stepper
        value={reps}
        unit="reps"
        less="Fewer reps"
        more="More reps"
        fixed={!correction}
        onStep={step('reps')}
      />
      {correction ? (
        <div className="correcting">
          <button
            type="button"
            className="setting-button"
            onClick={async () => {
              if (await onCorrect(set, correction)) setCorrection(null)
            }}
          >
            Save
          </button>
          <button type="button" className="setting-button" onClick={() => setCorrection(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="setting-button"
          aria-label={`Correct set ${set.number}`}
          onClick={() => setCorrection({ weightKg, reps })}
        >
          Correct
        </button>
      )}
    </li>
  )
}

function ProgressDetails({ progress: { exercise, points } }: { progress: ExerciseProgress }) {
  const [first, last] = [points[0]!, points.at(-1)!]
  return (
    <>
      {points.length === 1 ? (
        <p className="reason">The line starts after the next time.</p>
      ) : (
        <>
          <ProgressLine
            points={points}
            label={`${exercise.name}, from ${formatSets(first.sets)} to ${formatSets(last.sets)}`}
          />
          <p className="cue">
            {exercise.startKg === null
              ? 'Higher means more reps.'
              : 'Higher means more weight, or more reps at the same weight.'}
          </p>
        </>
      )}
      <ol className="points" aria-label={`${exercise.name} progress`}>
        {points.toReversed().map(({ workoutId, day, sets }) => (
          <li key={workoutId}>
            <time dateTime={day}>{formatDay(day)}</time>
            <span>{formatSets(sets)}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  // A day is only a date, which parses as midnight UTC.
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const formatDay = (day: string) => dayFormat.format(new Date(day))

/** Such as "10 kg × 12/11/11", with each weight in turn if they differ, or "12/11/11 reps" on bodyweight. */
function formatSets(sets: SavedSet[]): string {
  const runs: { weightKg: number | null; reps: number[] }[] = []
  for (const { weightKg, reps } of sets) {
    const run = runs.at(-1)
    if (run?.weightKg === weightKg) run.reps.push(reps)
    else runs.push({ weightKg, reps: [reps] })
  }
  return runs
    .map(({ weightKg, reps }) => (weightKg === null ? `${reps.join('/')} reps` : `${weightKg} kg × ${reps.join('/')}`))
    .join(', ')
}
