import { checklistToShow } from './checklist'
import type { SavedData } from './log'
import { workoutToShow } from './workout'

export const tabs = ['Workout', 'Checklist'] as const
export type Tab = (typeof tabs)[number]

/** The tab the app opens on. */
export function openingTab(saved: SavedData, now: Date, timeZone: string): Tab {
  if (workoutToShow(saved, now, timeZone).status === 'in progress') return 'Workout'
  return checklistToShow(saved, now, timeZone).rowCount > 0 ? 'Checklist' : 'Workout'
}
