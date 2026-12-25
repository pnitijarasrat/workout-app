import { type Change, noData, type SavedData } from './log'

/** Confirms the setup, so that it never shows again. */
export const finishFirstRun = (): Change => ({ firstRunDone: true })

/** The data after erasing everything. The setup was already seen, so it stays done. */
export const erasedData: SavedData = { ...noData, firstRunDone: true }
