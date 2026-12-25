import type { Change, SavedData } from './log'

export type Settings = {
  /** The usual rest after a set. */
  restSeconds: number
  /** Whether the end of a rest beeps. */
  beep: boolean
}

export const defaultSettings: Settings = { restSeconds: 60, beep: true }

const restStepSeconds = 15
const shortestRestSeconds = 30
const longestRestSeconds = 180

/** Moves the usual rest length one step, from the next rest on. */
export function changeRestLength({ settings }: SavedData, step: 1 | -1): Change {
  const restSeconds = Math.min(
    longestRestSeconds,
    Math.max(shortestRestSeconds, settings.restSeconds + step * restStepSeconds),
  )
  return { settings: { ...settings, restSeconds } }
}

export function setBeep({ settings }: SavedData, beep: boolean): Change {
  return { settings: { ...settings, beep } }
}
