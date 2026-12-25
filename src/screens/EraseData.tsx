import { useState } from 'react'

type EraseDataProps = {
  onExport: () => void
  /** Resolves to whether it was erased. */
  onErase: () => Promise<boolean>
}

export function EraseData({ onExport, onErase }: EraseDataProps) {
  const [confirming, setConfirming] = useState(false)
  const [erasing, setErasing] = useState(false)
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
        <button type="button" className="setting-button" disabled={erasing} onClick={onExport}>
          Export first
        </button>
        <button type="button" className="setting-button" disabled={erasing} onClick={erase}>
          Erase
        </button>
        <button type="button" className="setting-button" disabled={erasing} onClick={() => setConfirming(false)}>
          Keep
        </button>
      </div>
      {failed && <p role="alert">Couldn't erase. Try again.</p>}
    </div>
  )
}
