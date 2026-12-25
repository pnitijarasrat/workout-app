import { type Day, dayOf } from './day'
import type { Change, SavedData } from './log'

/** The body weight on a day, which has at most one. */
export type SavedWeighIn = { day: Day; weightKg: number }

export type BodyWeightToShow = {
  /** Newest first. */
  weighIns: SavedWeighIn[]
  /** False once today has one, which can be corrected instead. */
  canAdd: boolean
}

const lightestKg = 30
const heaviestKg = 250

/** Reads a weight as typed, to 0.1 kg, or null if it can't be one. The decimal key can be a comma. */
function readWeight(text: string): number | null {
  if (!/^\d+([.,]\d+)?$/.test(text.trim())) return null
  const weightKg = Number(text.trim().replace(',', '.'))
  return weightKg >= lightestKg && weightKg <= heaviestKg ? Math.round(weightKg * 10) / 10 : null
}

/** Why a weight can't be saved as typed, or null if it can. */
export const weighInProblem = (text: string): string | null =>
  readWeight(text) === null ? `Enter a weight from ${lightestKg} to ${heaviestKg} kg.` : null

function weighIn(day: Day, text: string): SavedWeighIn {
  const weightKg = readWeight(text)
  if (weightKg === null) throw new Error(`"${text}" is not a body weight`)
  return { day, weightKg }
}

export function bodyWeightToShow({ weighIns }: SavedData, now: Date, timeZone: string): BodyWeightToShow {
  const today = dayOf(now, timeZone)
  return {
    weighIns: weighIns.toSorted((a, b) => (a.day < b.day ? 1 : -1)),
    canAdd: !weighIns.some(({ day }) => day === today),
  }
}

/** Adds today's weigh-in. */
export const addWeighIn = (text: string, now: Date, timeZone: string): Change => ({
  putWeighIn: weighIn(dayOf(now, timeZone), text),
})

export const correctWeighIn = ({ weighIns }: SavedData, day: Day, text: string): Change =>
  weighIns.some((other) => other.day === day) ? { putWeighIn: weighIn(day, text) } : {}

export const deleteWeighIn = (day: Day): Change => ({ deleteWeighIn: day })
