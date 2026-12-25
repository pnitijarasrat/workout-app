import { useState } from 'react'
import { workoutToShow } from './rules'
import { ChecklistScreen } from './screens/ChecklistScreen'
import { WorkoutScreen } from './screens/WorkoutScreen'

const tabs = ['Workout', 'Checklist'] as const

export function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Workout')

  return (
    <div className="app">
      <main key={tab}>
        {tab === 'Workout' ? <WorkoutScreen workout={workoutToShow()} /> : <ChecklistScreen />}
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
