import { useState } from 'react'
import {
  changeReps,
  changeWeight,
  type Drafts,
  type ExerciseId,
  type ExerciseToShow,
  finishWorkout,
  keepLogged,
  logSet,
  nextExercise,
  type SavedData,
  type SetToShow,
  unlogSet,
  type WorkoutKey,
  workoutBefore,
  workoutToShow,
} from './rules'
import { ChecklistScreen } from './screens/ChecklistScreen'
import { WorkoutScreen } from './screens/WorkoutScreen'
import { useNow } from './useNow'
import { useSavedData } from './useSavedData'

const tabs = ['Workout', 'Checklist'] as const

const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function App() {
  const { saved, openFailed, open, saveFailed, act } = useSavedData()

  if (openFailed) {
    return (
      <div className="app problem">
        <p>Couldn't open your data.</p>
        <button type="button" className="action" onClick={open}>
          Try again
        </button>
      </div>
    )
  }
  return saved && <Tabs saved={saved} saveFailed={saveFailed} act={act} />
}

type TabsProps = { saved: SavedData } & Pick<ReturnType<typeof useSavedData>, 'saveFailed' | 'act'>

function Tabs({ saved, saveFailed, act }: TabsProps) {
  const now = useNow()
  const [tab, setTab] = useState<(typeof tabs)[number]>('Workout')
  // Kept here so they survive a visit to the checklist.
  const [openId, setOpenId] = useState<ExerciseId | null>(null)
  const [drafts, setDrafts] = useState<Drafts>({})
  const [leftId, setLeftId] = useState<string | null>(null)

  const workout = workoutToShow(saved, now, localTimeZone(), drafts, leftId)

  const [shownKey, setShownKey] = useState<WorkoutKey>(workout.key)
  if (workout.key !== shownKey) {
    setShownKey(workout.key)
    setOpenId(null)
    setDrafts({})
  }

  async function toggleSet(item: ExerciseToShow, set: SetToShow) {
    const { id } = item.exercise
    if (set.logged) {
      // If this is the workout's only set, stay here rather than return to an ended workout.
      setLeftId(workoutBefore(saved, workout.id))
      const after = await act((data) => unlogSet(data, workout, id, set.number))
      if (after) setDrafts((current) => keepLogged(current, item, set))
      return
    }
    const time = new Date()
    const after = await act((data) => logSet(data, workout, id, set.number, time, localTimeZone()))
    if (after) setOpenId(nextExercise(workoutToShow(after, now, localTimeZone(), {}, leftId), id) ?? id)
  }

  return (
    <div className="app">
      <main key={tab}>
        {tab === 'Workout' ? (
          <WorkoutScreen
            workout={workout}
            openId={openId}
            onOpen={setOpenId}
            onChangeWeight={(...change) => setDrafts((current) => changeWeight(current, ...change))}
            onChangeReps={(...change) => setDrafts((current) => changeReps(current, ...change))}
            onToggleSet={toggleSet}
            onFinish={() => act((data) => finishWorkout(data, workout, new Date()))}
            onNext={() => setLeftId(workout.id)}
          />
        ) : (
          <ChecklistScreen />
        )}
      </main>
      {saveFailed && (
        <p className="save-failed" role="alert">
          Couldn't save. Try again.
        </p>
      )}
      <nav>
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            aria-current={name === tab ? 'page' : undefined}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
    </div>
  )
}
