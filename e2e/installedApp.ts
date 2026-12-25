import { type BrowserContext, test as base } from '@playwright/test'

export { expect, type Page } from '@playwright/test'

/** Where the setup keeps the storage of an app whose first run is done. Every test starts from it. */
export const afterFirstRun = 'test-results/after-first-run.json'

/** For tests that start before the first run instead. */
export const nothingStored = { storageState: { cookies: [], origins: [] } }

/** Stands in for opening the app from the Home Screen, which only the iPhone has. */
const openFromHomeScreen = (context: BrowserContext) =>
  context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))

/** A test of the installed app. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await openFromHomeScreen(context)
    await use(context)
  },
})
