import { toggleWeekday, type Weekday } from './day'
import type { Change, SavedData } from './log'

export type Settings = {
  /** Never empty. */
  trainingDays: Weekday[]
  /** The usual rest after a set. */
  restSeconds: number
  /** Whether the end of a rest beeps. */
  beep: boolean
}

export const defaultSettings: Settings = {
  trainingDays: ['Monday', 'Wednesday', 'Friday'],
  restSeconds: 60,
  beep: true,
}

const restStepSeconds = 15
const shortestRestSeconds = 30
const longestRestSeconds = 180

/** Adds or removes a training day, but never the last one. */
export function toggleTrainingDay({ settings }: SavedData, day: Weekday): Change {
  const trainingDays = toggleWeekday(settings.trainingDays, day)
  return trainingDays.length > 0 ? { settings: { ...settings, trainingDays } } : {}
}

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
