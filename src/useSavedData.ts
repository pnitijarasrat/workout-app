import { useCallback, useEffect, useRef, useState } from 'react'
import { applyChange, type Change, type SavedData } from './rules'
import { askForPersistentStorage, load, save } from './storage'

type Action = (saved: SavedData) => Change

/** The saved data, and the one way to change it: save first, show after. */
export function useSavedData() {
  const [saved, setSaved] = useState<SavedData | null>(null)
  const [openFailed, setOpenFailed] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  /** Null until the phone answers. */
  const [storageGranted, setStorageGranted] = useState<boolean | null>(null)
  const latest = useRef<SavedData | null>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const open = useCallback(async () => {
    setOpenFailed(false)
    try {
      latest.current = await load()
      setSaved(latest.current)
    } catch {
      setOpenFailed(true)
    }
  }, [])

  useEffect(() => {
    void open()
    void askForPersistentStorage().then(setStorageGranted)
  }, [open])

  /**
   * Saves the change an action makes and resolves to the new data, or to null if
   * saving failed. Actions queue, so each builds on the one before.
   */
  const record = useCallback((action: Action, onFail?: () => void): Promise<SavedData | null> => {
    const run = async () => {
      if (!latest.current) return null
      try {
        const change = action(latest.current)
        await save(change)
        latest.current = applyChange(latest.current, change)
        setSaved(latest.current)
        return latest.current
      } catch {
        onFail?.()
        return null
      }
    }
    const result = queue.current.then(run)
    queue.current = result
    return result
  }, [])

  /** Records what the user did, and shows if that failed. */
  const act = useCallback(
    (action: Action) => {
      // Cleared by the next tap, not the next success, which may be another set's.
      setSaveFailed(false)
      return record(action, () => setSaveFailed(true))
    },
    [record],
  )

  return { saved, openFailed, open, saveFailed, storageGranted, act, record }
}
