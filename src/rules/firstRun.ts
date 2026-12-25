import { type Change, noData, type SavedData } from './log'

/** Ends the first run, so that its screen never shows again. */
export const finishFirstRun = (): Change => ({ firstRunDone: true })

/** The data after erasing everything. The first run is behind it, so it stays done. */
export const erasedData: SavedData = { ...noData, firstRunDone: true }
