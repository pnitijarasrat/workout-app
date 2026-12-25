import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import type { Change, SavedData, SavedSet, SavedWorkout } from './rules'

interface Schema extends DBSchema {
  workouts: { key: string; value: SavedWorkout }
  sets: { key: [string, string, number]; value: SavedSet }
}

const setKey = ({ workoutId, exerciseId, number }: SavedSet): [string, string, number] => [
  workoutId,
  exerciseId,
  number,
]

let connection: Promise<IDBPDatabase<Schema>> | null = null

/** Runs work on the open database. After a failure the next call reconnects, as iOS can drop a connection. */
async function withDatabase<T>(work: (db: IDBPDatabase<Schema>) => Promise<T>): Promise<T> {
  connection ??= openDB<Schema>('workout-app', 1, {
    upgrade(db) {
      db.createObjectStore('workouts', { keyPath: 'id' })
      db.createObjectStore('sets', { keyPath: ['workoutId', 'exerciseId', 'number'] })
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
    const tx = db.transaction(['workouts', 'sets'])
    const [workouts, sets] = await Promise.all([
      tx.objectStore('workouts').getAll(),
      tx.objectStore('sets').getAll(),
      tx.done,
    ])
    return { workouts, sets }
  })
}

/** Saves one action in full, or rejects having saved none of it. */
export function save({ putWorkout, putSet, deleteWorkout, deleteSet }: Change): Promise<void> {
  return withDatabase(async (db) => {
    // Strict: resolves only once the data has reached the phone's storage.
    const tx = db.transaction(['workouts', 'sets'], 'readwrite', { durability: 'strict' })
    const workouts = tx.objectStore('workouts')
    const sets = tx.objectStore('sets')
    try {
      await Promise.all([
        putWorkout && workouts.put(putWorkout),
        putSet && sets.put(putSet),
        deleteWorkout && workouts.delete(deleteWorkout.id),
        deleteSet && sets.delete(setKey(deleteSet)),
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

/** Asks the browser not to clear the data by itself. The app works either way. */
export async function askForPersistentStorage(): Promise<void> {
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    // Not supported here.
  }
}
