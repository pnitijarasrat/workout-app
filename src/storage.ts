import { type DBSchema, deleteDB, type IDBPDatabase, type IDBPTransaction, openDB } from 'idb'
import {
  type Change,
  defaultSettings,
  noData,
  type SavedAnswer,
  type SavedData,
  type SavedExports,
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
  appState: { key: 'rest' | 'timeZones' | 'exports' | 'firstRunDone'; value: SavedRest | SavedTimeZone[] | SavedExports | boolean }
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

const databaseName = 'workout-app'

let connection: Promise<IDBPDatabase<Schema>> | null = null

/** Runs work on the open database. After a failure the next call reconnects, as iOS can drop a connection. */
async function withDatabase<T>(work: (db: IDBPDatabase<Schema>) => Promise<T>): Promise<T> {
  connection ??= openDB<Schema>(databaseName, 6, {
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
    // Lets the app delete the database while it is also open elsewhere, such as in another tab.
    blocking(_currentVersion, _blockedVersion, event) {
      ;(event.target as IDBDatabase).close()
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

/** Rejects if the data can't be opened, or was deleted for a replacement that was never saved. */
export async function load(): Promise<SavedData> {
  if (localStorage.getItem(replacingKey)) throw new Error('The data was deleted, but not yet replaced')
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
      exports,
      firstRunDone,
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
      tx.objectStore('appState').get('exports') as Promise<SavedExports | undefined>,
      tx.objectStore('appState').get('firstRunDone') as Promise<boolean | undefined>,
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
      exports: exports ?? noData.exports,
      // Before there was a first run, using the app left a workout or a time zone behind.
      firstRunDone: firstRunDone ?? (workouts.length > 0 || timeZones !== undefined),
    }
  })
}

type WriteTransaction = IDBPTransaction<Schema, typeof everyStore, 'readwrite'>

/** Does every write in one transaction, or rejects having done none of them. */
function write(startWrites: (tx: WriteTransaction) => unknown[]): Promise<void> {
  return withDatabase(async (db) => {
    // Strict: resolves only once the data has reached the phone's storage.
    const tx = db.transaction(everyStore, 'readwrite', { durability: 'strict' })
    try {
      await Promise.all(startWrites(tx))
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

/** Saves one action in full, or rejects having saved none of it. */
export function save(change: Change): Promise<void> {
  const { putWorkout, putSet, deleteWorkout, deleteSet, putPlanChange, putAnswers = [] } = change
  const { putReminder, deleteReminders = [], putTick, deleteTick, putWeighIn, deleteWeighIn } = change
  const { rest, settings, timeZones, exports, firstRunDone } = change
  return write((tx) => {
    const workouts = tx.objectStore('workouts')
    const sets = tx.objectStore('sets')
    const appState = tx.objectStore('appState')
    return [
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
      exports && appState.put(exports, 'exports'),
      firstRunDone !== undefined && appState.put(firstRunDone, 'firstRunDone'),
      settings && tx.objectStore('settings').put(settings, 'settings'),
    ]
  })
}

/** Replaces everything stored, or rejects having changed nothing. */
export function replaceAll(saved: SavedData): Promise<void> {
  const { workouts, sets, planChanges, answers, reminders, ticks, weighIns } = saved
  const { rest, settings, timeZones, exports, firstRunDone } = saved
  return write((tx) => {
    const clears = everyStore.map((name) => tx.objectStore(name).clear())
    const appState = tx.objectStore('appState')
    // Named by store, so that a new one can't be cleared here without being filled.
    const puts: Record<(typeof everyStore)[number], unknown[]> = {
      workouts: workouts.map((workout) => tx.objectStore('workouts').put(workout)),
      sets: sets.map((set) => tx.objectStore('sets').put(set)),
      planChanges: planChanges.map((change) => tx.objectStore('planChanges').put(change)),
      answers: answers.map((answer) => tx.objectStore('answers').put(answer)),
      reminders: reminders.map((reminder) => tx.objectStore('reminders').put(reminder)),
      ticks: ticks.map((tick) => tx.objectStore('ticks').put(tick)),
      weighIns: weighIns.map((weighIn) => tx.objectStore('weighIns').put(weighIn)),
      settings: [tx.objectStore('settings').put(settings, 'settings')],
      appState: [
        rest && appState.put(rest, 'rest'),
        appState.put(timeZones, 'timeZones'),
        appState.put(exports, 'exports'),
        appState.put(firstRunDone, 'firstRunDone'),
      ],
    }
    return [...clears, ...Object.values(puts).flat()]
  })
}

/**
 * Set outside the database from before it is deleted until its replacement is
 * saved. Without it, a failure in between would open as an empty app.
 */
const replacingKey = 'workout-app-replacing'

/** Replaces data that couldn't be opened. The database is deleted only if it still can't be written to. */
export async function replaceUnopened(saved: SavedData): Promise<void> {
  try {
    await replaceAll(saved)
  } catch {
    localStorage.setItem(replacingKey, 'yes')
    await deleteDB(databaseName)
    await replaceAll(saved)
  }
  localStorage.removeItem(replacingKey)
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
