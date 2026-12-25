import { useState } from 'react'
import { type ExerciseId, workoutToShow } from './rules'
import { ChecklistScreen } from './screens/ChecklistScreen'
import { WorkoutScreen } from './screens/WorkoutScreen'

const tabs = ['Workout', 'Checklist'] as const

export function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Workout')
  // Kept here so the open exercise survives a visit to the checklist.
  const [openId, setOpenId] = useState<ExerciseId | null>(null)

  return (
    <div className="app">
      <main key={tab}>
        {tab === 'Workout' ? (
          <WorkoutScreen workout={workoutToShow()} openId={openId} onOpen={setOpenId} />
        ) : (
          <ChecklistScreen />
        )}
      </main>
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
