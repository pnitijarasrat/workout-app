import { expect, type Page, test } from '@playwright/test'

const openSettings = (page: Page) => page.getByRole('button', { name: 'Settings' }).click()

const trainingDay = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Training days' }).getByRole('button', { name })

/** Opens the app on Friday, 2 January 2026, at 6:00 pm. */
async function openOnFriday(page: Page) {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
}

test('settings open from both tabs', async ({ page }) => {
  await page.goto('./')
  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: '‹ Back' }).click()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()

  await page.getByRole('button', { name: 'Checklist' }).click()
  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('button', { name: 'Checklist' }).click()
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()
})

test('changed training days move the next workout, and last after reopening', async ({ page }) => {
  await openOnFriday(page)
  await expect(page.getByText('Next: Workout A today')).toBeVisible()

  await openSettings(page)
  await expect(trainingDay(page, 'Monday')).toHaveAttribute('aria-pressed', 'true')
  await expect(trainingDay(page, 'Tuesday')).toHaveAttribute('aria-pressed', 'false')
  await trainingDay(page, 'Friday').click()
  await expect(trainingDay(page, 'Friday')).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: '‹ Back' }).click()
  await expect(page.getByText('Next: Workout A on Monday')).toBeVisible()

  await openSettings(page)
  await trainingDay(page, 'Saturday').click()
  await page.getByRole('button', { name: '‹ Back' }).click()
  await expect(page.getByText('Next: Workout A tomorrow')).toBeVisible()

  await page.reload()
  await expect(page.getByText('Next: Workout A tomorrow')).toBeVisible()
})

test('the last training day stays chosen', async ({ page }) => {
  await openOnFriday(page)
  await openSettings(page)
  await trainingDay(page, 'Monday').click()
  await trainingDay(page, 'Wednesday').click()

  await expect(trainingDay(page, 'Friday')).toBeDisabled()
  await expect(page.getByText('Keep at least one training day.')).toBeVisible()
})

test('a workout on the day after another is allowed, with a rest day suggested', async ({ page }) => {
  await openOnFriday(page)
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await page.getByRole('checkbox', { name: 'Set 1' }).click()
  await expect(page.getByText(/^Next: Workout/)).toBeHidden()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await expect(page.getByText('Next: Workout B on Monday')).toBeVisible()
  const suggestion = page.getByText(/^A rest day/)
  await expect(suggestion).toBeHidden()

  await page.clock.setSystemTime(new Date('2026-01-03T18:00:00'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Workout B' })).toBeVisible()
  await expect(suggestion).toBeVisible()
  await page.getByRole('button', { name: /Split squat/ }).click()
  await page.getByRole('checkbox', { name: 'Set 1' }).click()
  await expect(page.getByRole('button', { name: 'Finish workout' })).toBeVisible()
  await expect(suggestion).toBeHidden()
})

test('the usual rest and the beep are changed in settings', async ({ page }) => {
  await openOnFriday(page)
  await openSettings(page)
  await page.getByRole('button', { name: 'Longer rest' }).click()
  await expect(page.getByText('75 s')).toBeVisible()
  await page.getByRole('switch', { name: 'Beep' }).click()
  await expect(page.getByRole('switch', { name: 'Beep' })).toHaveAttribute('aria-checked', 'false')

  await page.reload()
  await openSettings(page)
  await expect(page.getByText('75 s')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Beep' })).toHaveAttribute('aria-checked', 'false')
})

// Stands in for the phone's answer. What iOS really grants can only be checked on the iPhone.
for (const [granted, text] of [
  [true, 'Protected'],
  [false, 'Not protected'],
] as const) {
  test(`settings show that persistent storage was ${granted ? 'granted' : 'refused'}`, async ({ page }) => {
    await page.addInitScript((answer) => {
      const storage = { persisted: async () => false, persist: async () => answer }
      Object.defineProperty(navigator, 'storage', { value: storage })
    }, granted)
    await page.goto('./')
    await openSettings(page)
    await expect(page.getByText(text, { exact: true })).toBeVisible()
  })
}
