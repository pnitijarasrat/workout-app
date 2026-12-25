import { useState } from 'react'
import type { ExerciseToShow, RepRange, WorkoutToShow } from '../rules'

export function WorkoutScreen({ workout }: { workout: WorkoutToShow }) {
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <>
      <header>
        <h1>{workout.name}</h1>
        <p>Full body, about 45 min</p>
        <p className="warm-up">Warm-up: {workout.warmUp}</p>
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
                onToggle={() => setOpenId(open ? null : id)}
              />
            )
          })}
        </section>
      ))}
    </>
  )
}

type ExerciseRowProps = { item: ExerciseToShow; open: boolean; onToggle: () => void }

function ExerciseRow({ item: { exercise, sets }, open, onToggle }: ExerciseRowProps) {
  return (
    <div className="exercise">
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
            {sets.map(({ weightKg, repRange }, index) => (
              <li key={index}>
                <span className="number">{index + 1}</span>
                <span>{formatWeight(weightKg)}</span>
                <span>{formatRange(repRange)} reps</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

function summarise(sets: ExerciseToShow['sets']) {
  const [first] = sets
  if (!first) return ''
  return `${sets.length} × ${formatRange(first.repRange)}, ${formatWeight(first.weightKg)}`
}

const formatRange = ({ min, max }: RepRange) => `${min}-${max}`

const formatWeight = (weightKg: number | null) =>
  weightKg === null ? 'bodyweight' : `${weightKg} kg`
