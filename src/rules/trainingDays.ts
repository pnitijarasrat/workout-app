import { type Day, dayAfter, dayOf, daysBetween, weekdayOf } from './day'
import { lastWorkout, type SavedData } from './log'
import type { WorkoutKey } from './plan'
import type { WorkoutToShow } from './workout'

export type NextWorkoutToShow = {
  key: WorkoutKey
  day: Day
  /** 0 for today. */
  daysAway: number
  /** Whether a workout today would leave no rest day after the last one. It is allowed all the same. */
  suggestRest: boolean
}

/**
 * The next workout and its training day, or null while one is in progress. A
 * missed workout moves on by itself, as its day is always counted from today.
 */
export function nextWorkoutToShow(
  saved: SavedData,
  shown: WorkoutToShow,
  now: Date,
  timeZone: string,
): NextWorkoutToShow | null {
  if (shown.status === 'in progress') return null
  const today = dayOf(now, timeZone)
  const lastDay = lastWorkout(saved)?.day
  const { trainingDays } = saved.settings

  // Flying west can put today before the last workout's day.
  let day = lastDay !== undefined && lastDay >= today ? dayAfter(lastDay) : today
  while (!trainingDays.includes(weekdayOf(day))) day = dayAfter(day)

  const isEnded = shown.status === 'ended'
  return {
    key: isEnded ? shown.next : shown.key,
    day,
    daysAway: daysBetween(today, day),
    suggestRest: !isEnded && lastDay !== undefined && daysBetween(lastDay, today) <= 1,
  }
}
