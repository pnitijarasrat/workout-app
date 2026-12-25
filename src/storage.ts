import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import {
  type Change,
  defaultSettings,
  type SavedAnswer,
  type SavedData,
  type SavedPlanChange,
  type SavedReminder,
  type SavedRest,
  type SavedSet,
  type SavedTick,
  type SavedTimeZone,
  type SavedWeighIn,
  type SavedWorkout,
  type Settings,
} from './rules'

interface Schema extends DBSchema {
  workouts: { key: string; value: SavedWorkout }
  sets: { key: [string, string, number]; value: SavedSet }
  planChanges: { key: [string, string, number]; value: SavedPlanChange }
  answers: { key: [string, string, string]; value: SavedAnswer }
  reminders: { key: [string, string]; value: SavedReminder }
  ticks: { key: [string, string, number]; value: SavedTick }
  weighIns: { key: string; value: SavedWeighIn }
  /** One record, under the key 'settings'. */
  settings: { key: 'settings'; value: Settings }
  /** Of this phone only, so never part of a backup. Each key has its own kind of value. */
  appState: { key: 'rest' | 'timeZones'; value: SavedRest | SavedTimeZone[] }
}

const everyStore = [
  'workouts',
  'sets',
  'planChanges',
  'answers',
  'reminders',
  'ticks',
  'weighIns',
  'settings',
  'appState',
] as const

const setKey = ({ workoutId, exerciseId, number }: SavedSet): [string, string, number] => [
  workoutId,
  exerciseId,
  number,
]

const tickKey = ({ day, reminderId, timeId }: SavedTick): [string, string, number] => [day, reminderId, timeId]

/** Sets saved before targets had exact reps were shown the rep range, and before the plan could change it had 3 sets. */
const upgradeSet = (set: SavedSet): SavedSet => ({
  ...set,
  setCount: set.setCount ?? 3,
  target: { ...set.target, reps: set.target.reps ?? null },
})

let connection: Promise<IDBPDatabase<Schema>> | null = null

/** Runs work on the open database. After a failure the next call reconnects, as iOS can drop a connection. */
async function withDatabase<T>(work: (db: IDBPDatabase<Schema>) => Promise<T>): Promise<T> {
  connection ??= openDB<Schema>('workout-app', 6, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('workouts', { keyPath: 'id' })
        db.createObjectStore('sets', { keyPath: ['workoutId', 'exerciseId', 'number'] })
      }
      if (oldVersion < 2) {
        db.createObjectStore('settings')
        db.createObjectStore('appState')
      }
      if (oldVersion < 3) {
        db.createObjectStore('planChanges', { keyPath: ['workoutKey', 'originalId', 'changedAt'] })
      }
      if (oldVersion < 4) {
        db.createObjectStore('answers', { keyPath: ['prompt', 'exerciseId', 'afterWorkoutId'] })
      }
      if (oldVersion < 5) {
        db.createObjectStore('reminders', { keyPath: ['id', 'fromDay'] })
        db.createObjectStore('ticks', { keyPath: ['day', 'reminderId', 'timeId'] })
      }
      if (oldVersion < 6) {
        db.createObjectStore('weighIns', { keyPath: 'day' })
      }
    },
  })
  const opened = connection
  try {
    return await work(await opened)
  } catch (error) {
    if (connection === opened) connection = null
    opened.then((db) => db.close()).catch(() => {})
    throw error
  }
}

export function load(): Promise<SavedData> {
  return withDatabase(async (db) => {
    const tx = db.transaction(everyStore)
    const [
      workouts,
      sets,
      planChanges,
      answers,
      reminders,
      ticks,
      weighIns,
      settings,
      rest,
      timeZones,
    ] = await Promise.all([
      tx.objectStore('workouts').getAll(),
      tx.objectStore('sets').getAll(),
      tx.objectStore('planChanges').getAll(),
      tx.objectStore('answers').getAll(),
      tx.objectStore('reminders').getAll(),
      tx.objectStore('ticks').getAll(),
      tx.objectStore('weighIns').getAll(),
      tx.objectStore('settings').get('settings'),
      tx.objectStore('appState').get('rest') as Promise<SavedRest | undefined>,
      tx.objectStore('appState').get('timeZones') as Promise<SavedTimeZone[] | undefined>,
      tx.done,
    ])
    return {
      workouts,
      sets: sets.map(upgradeSet),
      planChanges,
      answers,
      reminders,
      ticks,
      weighIns,
      rest: rest ?? null,
      settings: { ...defaultSettings, ...settings },
      timeZones: timeZones ?? [],
    }
  })
}

/** Saves one action in full, or rejects having saved none of it. */
export function save(change: Change): Promise<void> {
  const { putWorkout, putSet, deleteWorkout, deleteSet, putPlanChange, putAnswers = [] } = change
  const { putReminder, deleteReminders = [], putTick, deleteTick, putWeighIn, deleteWeighIn } = change
  const { rest, settings, timeZones } = change
  return withDatabase(async (db) => {
    // Strict: resolves only once the data has reached the phone's storage.
    const tx = db.transaction(everyStore, 'readwrite', { durability: 'strict' })
    const workouts = tx.objectStore('workouts')
    const sets = tx.objectStore('sets')
    const appState = tx.objectStore('appState')
    try {
      await Promise.all([
        putWorkout && workouts.put(putWorkout),
        putSet && sets.put(putSet),
        deleteWorkout && workouts.delete(deleteWorkout.id),
        deleteSet && sets.delete(setKey(deleteSet)),
        putPlanChange && tx.objectStore('planChanges').put(putPlanChange),
        ...putAnswers.map((answer) => tx.objectStore('answers').put(answer)),
        putReminder && tx.objectStore('reminders').put(putReminder),
        ...deleteReminders.map(({ id, fromDay }) => tx.objectStore('reminders').delete([id, fromDay])),
        putTick && tx.objectStore('ticks').put(putTick),
        deleteTick && tx.objectStore('ticks').delete(tickKey(deleteTick)),
        putWeighIn && tx.objectStore('weighIns').put(putWeighIn),
        deleteWeighIn && tx.objectStore('weighIns').delete(deleteWeighIn),
        rest && appState.put(rest, 'rest'),
        rest === null && appState.delete('rest'),
        timeZones && appState.put(timeZones, 'timeZones'),
        settings && tx.objectStore('settings').put(settings, 'settings'),
      ])
    } catch (error) {
      tx.done.catch(() => {})
      try {
        tx.abort()
      } catch {
        // The failure already aborted it.
      }
      throw error
    }
    await tx.done
  })
}

/** Asks the browser not to clear the data by itself, and resolves to whether it agreed. The app works either way. */
export async function askForPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    // Not supported here.
    return false
  }
}
