import { type ChangeEvent, useState } from 'react'
import { type Backup, type BackupContents, contentsOf, dayOf, readBackup, type SavedData } from '../rules'
import { formatDay } from './formatDay'

type ImportBackupProps = {
  /** Null if it can't be opened. */
  onPhone: SavedData | null
  timeZone: string
  /** Shares the data on the phone. Left out if it can't be opened, or nothing was entered yet. */
  onExport?: () => void
  /** Nothing is replaced meanwhile, so the export is always of what was there. */
  exporting?: boolean
  /** Resolves to whether it was saved. */
  onImport: (backup: Backup) => Promise<boolean>
}

const kinds: { name: string; show: (contents: BackupContents) => string | number }[] = [
  { name: 'Workouts', show: ({ workouts }) => workouts },
  { name: 'Last workout', show: ({ lastWorkoutDay }) => (lastWorkoutDay ? formatDay(lastWorkoutDay) : 'None') },
  { name: 'Sets', show: ({ sets }) => sets },
  { name: 'Plan changes', show: ({ planChanges }) => planChanges },
  { name: 'Reminders', show: ({ reminders }) => reminders },
  { name: 'Reminder ticks', show: ({ ticks }) => ticks },
  { name: 'Weigh-ins', show: ({ weighIns }) => weighIns },
  { name: 'Stall and swap choices', show: ({ answers }) => answers },
  { name: 'Training days', show: ({ settings }) => settings.trainingDays.map((day) => day.slice(0, 3)).join(', ') },
  { name: 'Rest', show: ({ settings }) => `${settings.restSeconds} s` },
  { name: 'Beep', show: ({ settings }) => (settings.beep ? 'On' : 'Off') },
]

/** Picks a backup file, compares it with the phone, and replaces everything once confirmed. */
export function ImportBackup({ onPhone, timeZone, onExport, exporting = false, onImport }: ImportBackupProps) {
  const [backup, setBackup] = useState<Backup | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const busy = importing || exporting

  async function choose({ target }: ChangeEvent<HTMLInputElement>) {
    const file = target.files?.[0]
    if (!file) return
    setBackup(null)
    setProblem(null)
    try {
      const result = readBackup(await file.text())
      if ('problem' in result) setProblem(result.problem)
      else setBackup(result.backup)
    } catch {
      setProblem("Couldn't read this file. Nothing was changed.")
    }
    // So that the same file can be chosen again.
    target.value = ''
  }

  async function replace(chosen: Backup) {
    setProblem(null)
    setImporting(true)
    // Once saved, the app starts again on the new data, without this screen.
    if (await onImport(chosen)) return
    setImporting(false)
    setProblem("Couldn't import. Try again.")
  }

  return (
    <>
      <label className="action file">
        Import a backup
        <input type="file" accept=".json,.txt,application/json,text/plain" disabled={busy} onChange={choose} />
      </label>
      {backup && (
        <div className="prompt" role="group" aria-label="Replace your data">
          <p>
            Backup from {formatDay(dayOf(backup.exportedAt, timeZone))}. It replaces everything on this phone.
          </p>
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">Backup</th>
                {onPhone && <th scope="col">Phone</th>}
              </tr>
            </thead>
            <tbody>
              {kinds.map(({ name, show }) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{show(contentsOf(backup.data))}</td>
                  {onPhone && <td>{show(contentsOf(onPhone))}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {!onPhone && (
            <p>The data on this phone couldn't be opened, so it can't be compared or exported. It will be lost for good.</p>
          )}
          <div className="prompt-buttons">
            {onExport && (
              <button type="button" className="setting-button" disabled={busy} onClick={onExport}>
                Export first
              </button>
            )}
            <button type="button" className="setting-button" disabled={busy} onClick={() => replace(backup)}>
              Replace
            </button>
            <button type="button" className="setting-button" disabled={busy} onClick={() => setBackup(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {problem && (
        <p className="file-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  )
}
