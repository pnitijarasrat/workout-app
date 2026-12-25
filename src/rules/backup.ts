import { isDeleted, lastVersions, type SavedReminder, type SavedTick } from './checklist'
import { allWeekdays, type Day, dayOf, daysBetween } from './day'
import { allExercises } from './exercises'
import { type Change, lastWorkout, noData, type SavedData, type SavedSet, type SavedWorkout, type Target } from './log'
import type { RepRange } from './plan'
import { isAllowed, type SavedPlanChange } from './planChanges'
import type { SavedAnswer } from './prompts'
import type { Settings } from './settings'
import type { SavedWeighIn } from './weighIns'
import type { WorkoutToShow } from './workout'

/** When data last left for a file, and when the nudge to do so was last put off. Both are milliseconds since 1970. */
export type SavedExports = { lastExportAt: number | null; nudgeHiddenAt: number | null }

/** Everything but the app state, which is of one phone only. */
export type BackupData = Omit<SavedData, 'rest' | 'timeZones' | 'exports' | 'firstRunDone'>

export type Backup = { exportedAt: Date; data: BackupData }

const app = 'workout-app'

/**
 * Raise this whenever what is stored changes, new kinds of data included, so that
 * an older app refuses the file rather than drop what it doesn't know. Files of
 * every earlier version must still be read.
 */
const formatVersion = 1

/** The file for a backup, named without its extension. */
export function makeBackup(saved: SavedData, now: Date, timeZone: string): { name: string; text: string } {
  const { rest, timeZones, exports, firstRunDone, ...data } = saved
  const file = { app, formatVersion, exportedAt: now.toISOString(), data: data satisfies BackupData }
  return { name: `workout-backup-${dayOf(now, timeZone)}`, text: JSON.stringify(file, null, 2) }
}

/** Reads a backup file in full, or says why it can't be used. */
export function readBackup(text: string): { backup: Backup } | { problem: string } {
  const damaged = { problem: "This file is damaged or isn't a workout backup. Nothing was changed." }
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return damaged
  }
  if (!isObject(file) || file.app !== app || !isCount(file.formatVersion)) return damaged
  if (file.formatVersion > formatVersion) {
    return { problem: 'This backup is from a newer version of the app. Update the app, then try again. Nothing was changed.' }
  }
  const { exportedAt, data } = file
  if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt)) || !isBackupData(data)) return damaged
  return { backup: { exportedAt: new Date(exportedAt), data } }
}

/**
 * The data after an import, which replaces everything. The time zones seen are
 * about this phone, so they stay. They are lost only if its data can't be opened.
 */
export function restoreBackup({ exportedAt, data }: Backup, onPhone: SavedData | null): SavedData {
  return {
    ...data,
    rest: null,
    timeZones: onPhone?.timeZones ?? noData.timeZones,
    // The file itself is a backup of all of this.
    exports: { lastExportAt: exportedAt.getTime(), nudgeHiddenAt: null },
    firstRunDone: true,
  }
}

export type BackupContents = {
  workouts: number
  lastWorkoutDay: Day | null
  sets: number
  planChanges: number
  /** Without the deleted ones. */
  reminders: number
  ticks: number
  weighIns: number
  /** Choices on stalls and harder swaps. */
  answers: number
  settings: Settings
}

/** What there is of each kind of data, to compare a backup with the phone. */
export function contentsOf(data: BackupData): BackupContents {
  return {
    workouts: data.workouts.length,
    lastWorkoutDay: lastWorkout(data)?.day ?? null,
    sets: data.sets.length,
    planChanges: data.planChanges.length,
    reminders: lastVersions(data.reminders).filter((reminder) => !isDeleted(reminder)).length,
    ticks: data.ticks.length,
    weighIns: data.weighIns.length,
    answers: data.answers.length,
    settings: data.settings,
  }
}

export const recordExport = (now: Date): Change => ({
  exports: { lastExportAt: now.getTime(), nudgeHiddenAt: null },
})

/** "Not now". */
export const hideNudge = ({ exports }: SavedData, now: Date): Change => ({
  exports: { ...exports, nudgeHiddenAt: now.getTime() },
})

export type BackupNudge = 'never exported' | 'old export'

export const mostDaysWithoutExport = 30
const daysHidden = 7
const workoutsBeforeNudge = 3

/**
 * Whether to suggest an export. It is about a workout that has ended, by itself or
 * not, and is not in the last export. It stays until answered, but never shows
 * during a workout.
 */
export function backupNudge(
  { workouts, exports: { lastExportAt, nudgeHiddenAt } }: SavedData,
  { status }: Pick<WorkoutToShow, 'status'>,
  now: Date,
  timeZone: string,
): BackupNudge | null {
  if (status === 'in progress') return null
  // In days, so that a workout at the same hour a week later is a week later.
  const daysSince = (moment: number) => daysBetween(dayOf(new Date(moment), timeZone), dayOf(now, timeZone))
  if (nudgeHiddenAt !== null && daysSince(nudgeHiddenAt) < daysHidden) return null
  if (lastExportAt === null) return workouts.length >= workoutsBeforeNudge ? 'never exported' : null
  const hasNewWorkout = workouts.some(({ startedAt }) => startedAt > lastExportAt)
  return hasNewWorkout && daysSince(lastExportAt) > mostDaysWithoutExport ? 'old export' : null
}

// The rest checks a file. Whatever passes is saved as it is, so anything the app relies on has to be checked.

type Check = (value: unknown) => boolean

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Has every field of T, so that a field added to T can't be forgotten here. */
const recordOf =
  <T>(checks: { [Field in keyof Required<T>]: Check }): Check =>
  (value) =>
    isObject(value) && Object.entries<Check>(checks).every(([field, check]) => check(value[field]))

const isText: Check = (value) => typeof value === 'string' && value !== ''
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1
/** Days are counted one by one in places, so a year far away would never be reached. */
const isMoment: Check = (value) =>
  typeof value === 'number' && value >= Date.UTC(2000, 0) && value < Date.UTC(3000, 0)
const isWeight: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0
const isDay: Check = (value) =>
  typeof value === 'string' &&
  /^2\d{3}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value)
const isClockTime: Check = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

const oneOf =
  (values: readonly unknown[]): Check =>
  (value) =>
    values.includes(value)
const orNull =
  (check: Check): Check =>
  (value) =>
    value === null || check(value)

/** A list in which no two items have the same key. */
const listOf =
  <T>(check: Check, keyOf: (item: T) => unknown): Check =>
  (value) =>
    Array.isArray(value) &&
    value.every(check) &&
    new Set(value.map((item) => JSON.stringify(keyOf(item)))).size === value.length

const isExerciseId = oneOf(allExercises().map(({ id }) => id))
const isWorkoutKey = oneOf(['A', 'B'])
const isRepRange = recordOf<RepRange>({ min: isCount, max: isCount })
const isWeekdays: Check = (value) =>
  listOf(oneOf(allWeekdays), (day) => day)(value) && (value as unknown[]).length > 0

const isWorkout = recordOf<SavedWorkout>({
  id: isText,
  key: isWorkoutKey,
  day: isDay,
  startedAt: isMoment,
  endedAt: orNull(isMoment),
})

const isSet: Check = (value) =>
  recordOf<SavedSet>({
    workoutId: isText,
    exerciseId: isExerciseId,
    number: isCount,
    weightKg: orNull(isWeight),
    reps: isCount,
    target: recordOf<Target>({ weightKg: orNull(isWeight), reps: orNull(isCount), repRange: isRepRange }),
    setCount: isCount,
  })(value) &&
  isAllowed({ setCount: (value as SavedSet).setCount, repRange: (value as SavedSet).target.repRange })

const isPlanChange: Check = (value) =>
  recordOf<SavedPlanChange>({
    workoutKey: isWorkoutKey,
    originalId: isExerciseId,
    changedAt: isMoment,
    exerciseId: isExerciseId,
    setCount: isCount,
    repRange: isRepRange,
  })(value) && isAllowed(value as SavedPlanChange)

const isAnswer = recordOf<SavedAnswer>({
  prompt: oneOf(['stall', 'harder swap'] satisfies SavedAnswer['prompt'][]),
  exerciseId: isExerciseId,
  afterWorkoutId: isText,
  answer: oneOf(['keep going', 'lighter', 'swap'] satisfies SavedAnswer['answer'][]),
})

type ReminderTime = SavedReminder['times'][number]

const isReminder = recordOf<SavedReminder>({
  id: isText,
  fromDay: isDay,
  name: isText,
  weekdays: isWeekdays,
  times: listOf<ReminderTime>(recordOf<ReminderTime>({ id: isCount, time: isClockTime }), ({ id }) => id),
})

const isTick = recordOf<SavedTick>({ day: isDay, reminderId: isText, timeId: isCount })
const isWeighIn = recordOf<SavedWeighIn>({ day: isDay, weightKg: isWeight })

const isSettings = recordOf<Settings>({
  trainingDays: isWeekdays,
  restSeconds: isCount,
  beep: (value) => typeof value === 'boolean',
})

const hasBackupFields = recordOf<BackupData>({
  workouts: listOf<SavedWorkout>(isWorkout, ({ id }) => id),
  sets: listOf<SavedSet>(isSet, ({ workoutId, exerciseId, number }) => [workoutId, exerciseId, number]),
  planChanges: listOf<SavedPlanChange>(isPlanChange, ({ workoutKey, originalId, changedAt }) => [
    workoutKey,
    originalId,
    changedAt,
  ]),
  answers: listOf<SavedAnswer>(isAnswer, ({ prompt, exerciseId, afterWorkoutId }) => [
    prompt,
    exerciseId,
    afterWorkoutId,
  ]),
  reminders: listOf<SavedReminder>(isReminder, ({ id, fromDay }) => [id, fromDay]),
  ticks: listOf<SavedTick>(isTick, ({ day, reminderId, timeId }) => [day, reminderId, timeId]),
  weighIns: listOf<SavedWeighIn>(isWeighIn, ({ day }) => day),
  settings: isSettings,
})

function isBackupData(value: unknown): value is BackupData {
  if (!hasBackupFields(value)) return false
  const { workouts, sets } = value as BackupData
  const workoutIds = new Set(workouts.map(({ id }) => id))
  return sets.every(({ workoutId }) => workoutIds.has(workoutId))
}
