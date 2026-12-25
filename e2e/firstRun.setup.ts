import { afterFirstRun, expect, test } from './installedApp'

test('the first run is done', async ({ page, context }) => {
  // Before the date of any test, as the app records when it was open.
  await page.clock.install({ time: new Date('2026-01-01T12:00:00') })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await context.storageState({ path: afterFirstRun, indexedDB: true })
})
