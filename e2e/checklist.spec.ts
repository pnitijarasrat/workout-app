import { expect, type Page, test } from '@playwright/test'

const row = (page: Page, name: string) => page.getByRole('checkbox', { name })
const tab = (page: Page, name: string | RegExp) => page.getByRole('navigation').getByRole('button', { name })

/** Opens the app at a local time with the clock stopped, so that it only moves when told to. */
async function openAt(page: Page, time: string) {
  await page.clock.install({ time: new Date(`${time}:00`) })
  await page.clock.pauseAt(new Date(`${time}:01`))
  await page.goto('./')
}

async function addReminder(page: Page, name: string, times: string[]) {
  await page.getByRole('button', { name: 'Add reminder' }).click()
  await page.getByLabel('Name').fill(name)
  for (const [index, time] of times.entries()) {
    if (index > 0) await page.getByRole('button', { name: 'Add time' }).click()
    await page.getByLabel(`Time ${index + 1}`, { exact: true }).fill(time)
  }
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByLabel('Name')).toBeHidden()
}

test('reminders are added, ticked and unticked, and are still there after reopening', async ({ page }) => {
  // A Friday.
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await expect(page.getByText("Nothing on today's checklist")).toBeVisible()

  await addReminder(page, 'Creatine', ['19:00', '08:00'])
  await expect(page.getByRole('checkbox')).toHaveText([/Creatine\s*08:00/, /Creatine\s*19:00/])
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Morning', 'Evening'])
  await expect(page.getByText("Nothing on today's checklist")).toBeHidden()
  await expect(tab(page, 'Checklist, 1 due')).toBeVisible()

  // The later row is dimmed until its time comes.
  const colour = (name: string) => row(page, name).evaluate((element) => getComputedStyle(element).color)
  expect(await colour('Creatine 19:00')).not.toBe(await colour('Creatine 08:00'))
  await page.clock.runFor('01:00:00')
  await expect(tab(page, 'Checklist, 2 due')).toBeVisible()
  expect(await colour('Creatine 19:00')).toBe(await colour('Creatine 08:00'))

  await row(page, 'Creatine 08:00').click()
  await expect(row(page, 'Creatine 08:00')).toBeChecked()
  await expect(page.getByText('1 of 2 done today')).toBeVisible()
  await expect(tab(page, 'Checklist, 1 due')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()
  await expect(row(page, 'Creatine 08:00')).toBeChecked()
  await row(page, 'Creatine 08:00').click()
  await expect(row(page, 'Creatine 08:00')).not.toBeChecked()
  await page.reload()
  await expect(row(page, 'Creatine 08:00')).not.toBeChecked()
})

test('the form takes chosen days, refuses a repeated time and survives a visit to the workout', async ({ page }) => {
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await page.getByRole('button', { name: 'Add reminder' }).click()
  await page.getByLabel('Name').fill('Whey')
  await page.getByRole('button', { name: 'Friday' }).click()
  await page.getByLabel('Time 1', { exact: true }).fill('08:00')
  await page.getByRole('button', { name: 'Add time' }).click()
  await page.getByLabel('Time 2', { exact: true }).fill('08:00')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toHaveText('Each time can be used only once.')

  await tab(page, 'Workout').click()
  await tab(page, 'Checklist').click()
  await page.getByRole('button', { name: 'Remove time 2' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByLabel('Name')).toBeHidden()

  // Friday was left out, so it first shows on Saturday.
  await expect(page.getByText("Nothing on today's checklist")).toBeVisible()
  await page.clock.runFor('09:00:10')
  await expect(row(page, 'Whey 08:00')).toBeVisible()
})

test('the checklist starts again at 3:00 am while the app stays open', async ({ page }) => {
  await openAt(page, '2026-01-02T23:00')
  await tab(page, 'Checklist').click()
  await addReminder(page, 'Eggs', ['07:30'])
  await row(page, 'Eggs 07:30').click()
  await expect(row(page, 'Eggs 07:30')).toBeChecked()

  await page.clock.runFor('03:59:00')
  await expect(row(page, 'Eggs 07:30')).toBeChecked()
  await page.clock.runFor('01:10')
  await expect(row(page, 'Eggs 07:30')).not.toBeChecked()
  await expect(tab(page, /^Checklist$/)).toBeVisible()
})

test('a failed save leaves the reminder unticked, or the form open, and says so', async ({ page }) => {
  const failNextSave = () =>
    page.evaluate(() => {
      const put = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function () {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Full', 'QuotaExceededError')
      }
    })
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await addReminder(page, 'Eggs', ['07:30'])

  await failNextSave()
  await row(page, 'Eggs 07:30').click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't save. Try again.")
  await expect(row(page, 'Eggs 07:30')).not.toBeChecked()
  await row(page, 'Eggs 07:30').click()
  await expect(row(page, 'Eggs 07:30')).toBeChecked()
  await expect(page.getByRole('alert')).toBeHidden()

  await page.getByRole('button', { name: 'Add reminder' }).click()
  await page.getByLabel('Name').fill('Whey')
  await page.getByLabel('Time 1', { exact: true }).fill('10:30')
  await failNextSave()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't save. Try again.")
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(row(page, 'Whey 10:30')).toBeVisible()
})

test('the app opens on the workout while one is in progress', async ({ page }) => {
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await addReminder(page, 'Eggs', ['07:30'])
  await tab(page, 'Workout').click()
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await page.getByRole('checkbox', { name: 'Set 1' }).click()
  await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()
})

test('a reminder being saved cannot be added twice by leaving the form and coming back', async ({ page }) => {
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await page.getByRole('button', { name: 'Add reminder' }).click()
  await page.getByLabel('Name').fill('Eggs')
  // Another transaction kept busy makes the save wait.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.open('workout-app')
        request.onsuccess = () => {
          const store = request.result.transaction('reminders', 'readwrite').objectStore('reminders')
          const keepBusy = () => {
            if (!document.documentElement.dataset.release) store.count().onsuccess = keepBusy
            else request.result.close()
          }
          keepBusy()
          resolve()
        }
      }),
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await tab(page, 'Workout').click()
  await tab(page, 'Checklist').click()
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await expect(page.getByLabel('Name')).toBeDisabled()

  await page.evaluate(() => {
    document.documentElement.dataset.release = 'yes'
  })
  await expect(page.getByLabel('Name')).toBeHidden()
  await expect(row(page, 'Eggs 08:00')).toHaveCount(1)
})

test('a reminder is edited from today on, keeping its tick, even when it is not due today', async ({ page }) => {
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await expect(page.getByRole('button', { name: 'Edit reminders' })).toBeHidden()
  await addReminder(page, 'Creatine', ['08:00', '19:00'])
  await row(page, 'Creatine 08:00').click()

  await page.getByRole('button', { name: 'Edit reminders' }).click()
  await page.getByRole('button', { name: /^Creatine/ }).click()
  await page.getByLabel('Name').fill('Creatine powder')
  await page.getByLabel('Time 1', { exact: true }).fill('10:00')
  await page.getByRole('button', { name: 'Remove time 2' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByLabel('Name')).toBeHidden()
  await expect(page.getByRole('checkbox')).toHaveText([/Creatine powder\s*10:00/])
  await expect(row(page, 'Creatine powder 10:00')).toBeChecked()

  await page.reload()
  await expect(row(page, 'Creatine powder 10:00')).toBeChecked()
  await page.getByRole('button', { name: 'Edit reminders' }).click()
  await page.getByRole('button', { name: /^Creatine powder/ }).click()
  await page.getByRole('button', { name: 'Friday' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText("Nothing on today's checklist")).toBeVisible()

  await page.getByRole('button', { name: 'Edit reminders' }).click()
  await page.getByRole('button', { name: /^Creatine powder/ }).click()
  await expect(page.getByRole('button', { name: 'Friday' })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByLabel('Name')).toBeHidden()
})

test('deleting a reminder asks first', async ({ page }) => {
  await openAt(page, '2026-01-02T18:00')
  await tab(page, 'Checklist').click()
  await addReminder(page, 'Eggs', ['07:30'])
  await page.getByRole('button', { name: 'Edit reminders' }).click()
  await page.getByRole('button', { name: /^Eggs/ }).click()

  await page.getByRole('button', { name: 'Delete reminder' }).click()
  await expect(page.getByText('Delete Eggs from today on? Past days keep it.')).toBeVisible()
  await page.getByRole('button', { name: 'Keep' }).click()
  await expect(row(page, 'Eggs 07:30')).toBeVisible()

  await page.getByRole('button', { name: 'Delete reminder' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText("Nothing on today's checklist")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit reminders' })).toBeHidden()
  await page.reload()
  await tab(page, 'Checklist').click()
  await expect(page.getByText("Nothing on today's checklist")).toBeVisible()
})
