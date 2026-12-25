import type { Backup, SavedData, Weekday } from '../rules'
import { ImportBackup } from './ImportBackup'
import { TrainingDays } from './TrainingDays'

type FirstRunScreenProps = {
  saved: SavedData
  timeZone: string
  onToggleTrainingDay: (day: Weekday) => void
  onStart: () => void
  /** Resolves to whether it was saved. */
  onImport: (backup: Backup) => Promise<boolean>
}

export function FirstRunScreen({ saved, timeZone, onToggleTrainingDay, onStart, onImport }: FirstRunScreenProps) {
  return (
    <main>
      <header>
        <h1>Your training days</h1>
        <p className="note">Change them here, or later in Settings.</p>
      </header>
      <TrainingDays chosen={saved.settings.trainingDays} onToggle={onToggleTrainingDay} />
      <button type="button" className="action" onClick={onStart}>
        Start
      </button>
      <ImportBackup onPhone={saved} timeZone={timeZone} onImport={onImport} />
    </main>
  )
}
