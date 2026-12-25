import { expect, type Page, test } from '@playwright/test'

type Shared = { name: string; type: string; text: string }

/** Stands in for the share sheet, which only the iPhone has. Shared files are kept in the page. */
async function fakeShareSheet(page: Page, { refuses = '', cancels = false } = {}) {
  await page.addInitScript(
    ({ refuses, cancels }) => {
      const shared: Shared[] = []
      Object.assign(window, { shared })
      Object.assign(navigator, {
        canShare: ({ files }: { files: File[] }) => !refuses || !files[0]!.name.endsWith(refuses),
        share: async ({ files }: { files: File[] }) => {
          if (cancels) throw new DOMException('Cancelled', 'AbortError')
          const file = files[0]!
          shared.push({ name: file.name, type: file.type, text: await file.text() })
        },
      })
    },
    { refuses, cancels },
  )
}

const sharedFiles = (page: Page) => page.evaluate(() => (window as unknown as { shared: Shared[] }).shared)

async function lastShared(page: Page): Promise<Shared> {
  await expect.poll(async () => (await sharedFiles(page)).length).toBeGreaterThan(0)
  return (await sharedFiles(page)).at(-1)!
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const openSettings = (page: Page) => button(page, 'Settings').click()

async function openOn(page: Page, date: string) {
  await page.clock.install({ time: new Date(`${date}T18:00:00`) })
  await page.goto('./')
}

async function trainOn(page: Page, date: string, exercise: RegExp) {
  await page.clock.setSystemTime(new Date(`${date}T18:00:00`))
  await page.reload()
  await page.getByRole('button', { name: exercise }).click()
  await page.getByRole('checkbox', { name: 'Set 1' }).click()
  await expect(button(page, 'Finish workout')).toBeVisible()
}

const choose = (page: Page, text: string, name = 'workout-backup.json') =>
  page.getByLabel('Import a backup').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) })

const comparison = (page: Page) => page.getByRole('group', { name: 'Replace your data' })

/** Exports one ended workout, on a Friday. */
async function exportOneWorkout(page: Page) {
  await openOn(page, '2026-01-02')
  await trainOn(page, '2026-01-02', /Goblet squat/)
  await button(page, 'Finish workout').click()
  await openSettings(page)
  await button(page, 'Export').click()
  return lastShared(page)
}

test('data is exported, erased and imported again', async ({ page }) => {
  await fakeShareSheet(page)
  const file = await exportOneWorkout(page)
  expect(file).toMatchObject({ name: 'workout-backup-2026-01-02.json', type: 'application/json' })

  await button(page, 'Erase all data').click()
  const confirm = page.getByRole('group', { name: 'Confirm erasing' })
  await button(page, 'Keep').click()
  await expect(confirm).toBeHidden()
  await button(page, 'Erase all data').click()
  await confirm.getByRole('button', { name: 'Export first' }).click()
  await expect.poll(async () => (await sharedFiles(page)).length).toBe(2)
  await confirm.getByRole('button', { name: 'Erase', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await expect(page.getByText('Workout complete')).toBeHidden()
  await page.reload()
  await expect(page.getByText('Next: Workout A today')).toBeVisible()

  await openSettings(page)
  await choose(page, file.text)
  await expect(comparison(page)).toContainText('2 Jan 2026')
  await expect(comparison(page).getByRole('row', { name: /^Workouts/ })).toHaveText(/Workouts\s*1\s*0/)
  await button(page, 'Cancel').click()
  await expect(comparison(page)).toBeHidden()
  await choose(page, file.text)
  await comparison(page).getByRole('button', { name: 'Export first' }).click()
  await expect.poll(async () => (await sharedFiles(page)).length).toBe(1)
  await comparison(page).getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Workout complete')).toBeVisible()
})

test('a backup is shared as .txt when .json is refused', async ({ page }) => {
  await fakeShareSheet(page, { refuses: '.json' })
  const file = await exportOneWorkout(page)
  expect(file).toMatchObject({ name: 'workout-backup-2026-01-02.txt', type: 'text/plain' })
  await choose(page, file.text, file.name)
  await expect(comparison(page)).toBeVisible()
})

test('an export that cannot be shared says so', async ({ page }) => {
  await fakeShareSheet(page)
  await page.addInitScript(() => Object.assign(navigator, { canShare: () => false }))
  await page.goto('./')
  await openSettings(page)
  await button(page, 'Export').click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't export. Try again.")
})

test('damaged and newer files are refused and change nothing', async ({ page }) => {
  await fakeShareSheet(page)
  const file = await exportOneWorkout(page)
  await choose(page, file.text.slice(0, -10))
  await expect(page.getByRole('alert')).toContainText('damaged')
  await choose(page, JSON.stringify({ ...JSON.parse(file.text), formatVersion: 99 }))
  await expect(page.getByRole('alert')).toContainText('newer version')
  await expect(comparison(page)).toBeHidden()

  await page.reload()
  await expect(page.getByText('Workout complete')).toBeVisible()
})

test('the nudge follows the third workout, never during one, and "Not now" hides it for a week', async ({ page }) => {
  await fakeShareSheet(page, { cancels: true })
  const nudge = page.getByRole('group', { name: 'Backup' })
  await openOn(page, '2026-01-02')
  await trainOn(page, '2026-01-02', /Goblet squat/)
  await button(page, 'Finish workout').click()
  await trainOn(page, '2026-01-05', /Split squat/)
  await button(page, 'Finish workout').click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await expect(nudge).toBeHidden()

  await trainOn(page, '2026-01-07', /Goblet squat/)
  await expect(nudge).toBeHidden()
  await button(page, 'Finish workout').click()
  await expect(nudge).toBeVisible()
  // A share sheet closed without choosing is no export, and no failure.
  await nudge.getByRole('button', { name: 'Export' }).click()
  await expect(nudge.getByRole('button', { name: 'Export' })).toBeEnabled()
  await expect(page.getByRole('alert')).toBeHidden()
  await nudge.getByRole('button', { name: 'Not now' }).click()
  await expect(nudge).toBeHidden()

  await trainOn(page, '2026-01-09', /Split squat/)
  await button(page, 'Finish workout').click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await expect(nudge).toBeHidden()

  await trainOn(page, '2026-01-14', /Goblet squat/)
  await button(page, 'Finish workout').click()
  await expect(nudge).toBeVisible()
})

test('exporting from the nudge clears it', async ({ page }) => {
  await fakeShareSheet(page)
  await openOn(page, '2026-01-02')
  for (const [date, exercise] of [
    ['2026-01-02', /Goblet squat/],
    ['2026-01-05', /Split squat/],
    ['2026-01-07', /Goblet squat/],
  ] as const) {
    await trainOn(page, date, exercise)
    await button(page, 'Finish workout').click()
    await expect(page.getByText('Workout complete')).toBeVisible()
  }
  await page.getByRole('group', { name: 'Backup' }).getByRole('button', { name: 'Export' }).click()
  await lastShared(page)
  await expect(page.getByRole('group', { name: 'Backup' })).toBeHidden()
})

test('data that cannot be opened can be replaced by a backup', async ({ page }) => {
  await fakeShareSheet(page)
  const file = await exportOneWorkout(page)
  // Broken until the database is deleted.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('deleted')) return
    const { open, deleteDatabase } = IDBFactory.prototype
    IDBFactory.prototype.open = () => {
      throw new DOMException('Broken', 'UnknownError')
    }
    IDBFactory.prototype.deleteDatabase = function (name) {
      sessionStorage.setItem('deleted', 'yes')
      IDBFactory.prototype.open = open
      return deleteDatabase.call(this, name)
    }
  })
  await page.reload()
  await expect(page.getByText("Couldn't open your data.")).toBeVisible()
  await button(page, 'Try again').click()
  await expect(page.getByText("Couldn't open your data.")).toBeVisible()

  await choose(page, 'not a backup')
  await expect(page.getByRole('alert')).toContainText('damaged')
  await choose(page, file.text)
  await expect(comparison(page)).toContainText("can't be compared or exported")
  await expect(comparison(page).getByRole('button', { name: 'Export first' })).toBeHidden()
  await comparison(page).getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Workout complete')).toBeVisible()
})

test('an import that fails after the broken data is gone never leads to an empty app', async ({ page }) => {
  await fakeShareSheet(page)
  const file = await exportOneWorkout(page)
  // Nothing opens on this visit, before or after deleting the database.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('deleted')) return
    const { deleteDatabase } = IDBFactory.prototype
    IDBFactory.prototype.open = () => {
      throw new DOMException('Broken', 'UnknownError')
    }
    IDBFactory.prototype.deleteDatabase = function (name) {
      sessionStorage.setItem('deleted', 'yes')
      return deleteDatabase.call(this, name)
    }
  })
  await page.reload()
  await choose(page, file.text)
  await comparison(page).getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't import. Try again.")

  await page.reload()
  await expect(page.getByText("Couldn't open your data.")).toBeVisible()
  await choose(page, file.text)
  await comparison(page).getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Workout complete')).toBeVisible()
})
