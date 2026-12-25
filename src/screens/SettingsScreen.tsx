import type { Backup, SavedData, Weekday } from '../rules'
import { EraseData } from './EraseData'
import { ImportBackup } from './ImportBackup'
import { RestSettings, type RestSettingsProps } from './RestSettings'
import { WeekdayPicker } from './WeekdayPicker'

type SettingsScreenProps = RestSettingsProps & {
  onToggleTrainingDay: (day: Weekday) => void
  /** Whether the phone agreed not to clear the data by itself. Null until it answers. */
  storageGranted: boolean | null
  saved: SavedData
  timeZone: string
  exporting: boolean
  onExport: () => void
  /** Each resolves to whether it was saved. */
  onImport: (backup: Backup) => Promise<boolean>
  onErase: () => Promise<boolean>
  onClose: () => void
}

export function SettingsScreen({
  settings,
  onToggleTrainingDay,
  storageGranted,
  saved,
  timeZone,
  exporting,
  onExport,
  onImport,
  onErase,
  onClose,
  ...restActions
}: SettingsScreenProps) {
  const { trainingDays } = settings
  const onlyDay = trainingDays.length === 1 ? trainingDays[0]! : null

  return (
    <>
      <button type="button" className="back" onClick={onClose}>
        ‹ Back
      </button>
      <header>
        <h1>Settings</h1>
      </header>
      <section className="training-days" aria-labelledby="training-days">
        <h2 id="training-days">Training days</h2>
        <WeekdayPicker label="Training days" chosen={trainingDays} fixed={onlyDay} onToggle={onToggleTrainingDay} />
        <p className="cue">
          {onlyDay
            ? 'Keep at least one training day.'
            : 'A rest day between workouts is best, but you can train on any day.'}
        </p>
      </section>
      <section aria-labelledby="rest-timer">
        <h2 id="rest-timer">Rest timer</h2>
        <RestSettings settings={settings} {...restActions} />
      </section>
      <section aria-labelledby="storage">
        <h2 id="storage">Storage</h2>
        <div className="setting">
          <span>Your data</span>
          <span className="status">
            {storageGranted === null ? 'Checking' : storageGranted ? 'Protected' : 'Not protected'}
          </span>
        </div>
        {storageGranted !== null && (
          <p className="cue">
            {storageGranted
              ? "The phone won't clear it to save space."
              : 'The phone has not agreed to keep it, so it could clear it when space runs low.'}
          </p>
        )}
      </section>
      <section aria-labelledby="backup">
        <h2 id="backup">Backup</h2>
        <p className="cue">One file with everything you have logged and set. Keep it somewhere other than this phone.</p>
        <button type="button" className="action" disabled={exporting} onClick={onExport}>
          Export
        </button>
        <ImportBackup onPhone={saved} timeZone={timeZone} onExport={onExport} exporting={exporting} onImport={onImport} />
        <EraseData onExport={onExport} exporting={exporting} onErase={onErase} />
      </section>
    </>
  )
}
