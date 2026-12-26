import type { Backup, SavedData, Weekday } from '../rules'
import { EraseData } from './EraseData'
import { ImportBackup } from './ImportBackup'
import { RestSettings, type RestSettingsProps } from './RestSettings'
import { TrainingDays } from './TrainingDays'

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
  return (
    <>
      <button type="button" className="back" onClick={onClose}>
        ‹ Back
      </button>
      <header>
        <h1>Settings</h1>
      </header>
      <section aria-labelledby="training-days">
        <h2 id="training-days">Training days</h2>
        <TrainingDays chosen={settings.trainingDays} onToggle={onToggleTrainingDay} />
      </section>
      <section aria-labelledby="rest-timer">
        <h2 id="rest-timer">Rest timer</h2>
        <div className="card">
          <RestSettings settings={settings} {...restActions} />
        </div>
      </section>
      <section aria-labelledby="storage">
        <h2 id="storage">Storage</h2>
        <div className="card">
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
        </div>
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
