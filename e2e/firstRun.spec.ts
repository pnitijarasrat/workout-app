import { expect, test } from '@playwright/test'
import { nothingStored, type Page, test as installedTest } from './installedApp'

test.use(nothingStored)

test.describe('in Safari', () => {
  test('only the steps to add the app to the Home Screen are shown, and nothing is stored', async ({ page }) => {
    await page.goto('./')

    await expect(page.getByRole('heading', { name: 'Add Workout to your Home Screen' })).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'Add to Home Screen' })).toBeVisible()
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(page.locator('input')).toHaveCount(0)
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0)
  })
})

installedTest.describe('once installed', () => {
  installedTest.use(nothingStored)

  const trainingDay = (page: Page, name: string) =>
    page.getByRole('group', { name: 'Training days' }).getByRole('button', { name })
  const start = (page: Page) => page.getByRole('button', { name: 'Start' })

  installedTest('one screen confirms the training days, and appears once', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
    await page.goto('./')

    await expect(page.getByRole('heading', { name: 'Your training days' })).toBeVisible()
    for (const day of ['Monday', 'Wednesday', 'Friday']) {
      await expect(trainingDay(page, day)).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(page.getByRole('button', { pressed: true })).toHaveCount(3)
    await expect(page.getByLabel('Import a backup')).toBeAttached()
    await expect(page.getByRole('navigation')).toBeHidden()
    await expect(page.locator('main')).not.toContainText(/weight|kg/i)

    await trainingDay(page, 'Friday').click()
    await trainingDay(page, 'Saturday').click()
    await expect(trainingDay(page, 'Saturday')).toHaveAttribute('aria-pressed', 'true')

    // Leaving halfway keeps the days, and the screen.
    await page.reload()
    await expect(trainingDay(page, 'Saturday')).toHaveAttribute('aria-pressed', 'true')
    await start(page).click()
    await expect(page.getByText('Next: Workout A tomorrow')).toBeVisible()

    await page.reload()
    await expect(page.getByText('Next: Workout A tomorrow')).toBeVisible()
    await expect(start(page)).toBeHidden()

    // Erasing starts the data over, not the first run.
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Erase all data' }).click()
    await page.getByRole('button', { name: 'Erase', exact: true }).click()
    await expect(page.getByText('Next: Workout A today')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Next: Workout A today')).toBeVisible()
  })

  installedTest('importing a backup takes its place, but a refused file does not', async ({ page }) => {
    await page.goto('./')
    const choose = (text: string) =>
      page
        .getByLabel('Import a backup')
        .setInputFiles({ name: 'workout-backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await choose('not a backup')
    await expect(page.getByRole('alert')).toContainText('damaged')
    await expect(start(page)).toBeVisible()

    const settings = { trainingDays: ['Tuesday'], restSeconds: 90, beep: false }
    const nothing = { workouts: [], sets: [], planChanges: [], answers: [], reminders: [], ticks: [], weighIns: [] }
    await choose(
      JSON.stringify({
        app: 'workout-app',
        formatVersion: 1,
        exportedAt: '2026-01-02T18:00:00.000Z',
        data: { ...nothing, settings },
      }),
    )
    await page.getByRole('button', { name: 'Replace' }).click()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(trainingDay(page, 'Tuesday')).toHaveAttribute('aria-pressed', 'true')
  })

  installedTest('a failed save keeps the screen and says so', async ({ page }) => {
    await page.goto('./')
    await expect(start(page)).toBeVisible()
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function () {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Full', 'QuotaExceededError')
      }
    })
    await start(page).click()
    await expect(page.getByRole('alert')).toHaveText("Couldn't save. Try again.")
    await start(page).click()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  })

  installedTest('data that cannot be opened leads to recovery, not to the first run', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('Broken', 'UnknownError')
      }
    })
    await page.goto('./')
    await expect(page.getByText("Couldn't open your data.")).toBeVisible()
    await expect(start(page)).toBeHidden()
  })
})
