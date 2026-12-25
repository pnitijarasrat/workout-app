import { useState } from 'react'

type EraseDataProps = {
  onExport: () => void
  /** Nothing is erased meanwhile, so the export is always of what was there. */
  exporting: boolean
  /** Resolves to whether it was erased. */
  onErase: () => Promise<boolean>
}

export function EraseData({ onExport, exporting, onErase }: EraseDataProps) {
  const [confirming, setConfirming] = useState(false)
  const [erasing, setErasing] = useState(false)
  const busy = erasing || exporting
  const [failed, setFailed] = useState(false)

  async function erase() {
    setFailed(false)
    setErasing(true)
    // Once erased, the app starts again without this screen.
    if (await onErase()) return
    setErasing(false)
    setFailed(true)
  }

  if (!confirming) {
    return (
      <button type="button" className="action" onClick={() => setConfirming(true)}>
        Erase all data
      </button>
    )
  }
  return (
    <div className="prompt" role="group" aria-label="Confirm erasing">
      <p>Erase all workouts, plan changes, reminders, weigh-ins and settings? Only a backup can bring them back.</p>
      <div className="prompt-buttons">
        <button type="button" className="setting-button" disabled={busy} onClick={onExport}>
          Export first
        </button>
        <button type="button" className="setting-button" disabled={busy} onClick={erase}>
          Erase
        </button>
        <button type="button" className="setting-button" disabled={busy} onClick={() => setConfirming(false)}>
          Keep
        </button>
      </div>
      {failed && <p role="alert">Couldn't erase. Try again.</p>}
    </div>
  )
}
