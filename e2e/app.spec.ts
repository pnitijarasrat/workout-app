import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { preview } from 'vite'

test('opening the app shows Workout A, and an exercise expands to its cue and sets', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await expect(page.getByText(/^Warm-up:/)).toBeVisible()
  await expect(page.getByText('Stop when you could do only one or two more good reps.')).toBeVisible()
  await expect(page.getByRole('region', { name: /^Superset/ })).toHaveCount(3)

  const squat = page.getByRole('button', { name: /Goblet squat/ })
  await expect(squat).toContainText('3 × 10-20, 10 kg')
  await expect(page.getByText(/^Hold one dumbbell at your chest/)).toBeHidden()

  await squat.click()

  await expect(page.getByText(/^Hold one dumbbell at your chest/)).toBeVisible()
  const sets = page.getByRole('list', { name: 'Goblet squat sets' }).getByRole('listitem')
  await expect(sets).toHaveCount(3)
  await expect(sets.first()).toContainText('10 kg')
  await expect(sets.first()).toContainText('10-20 reps')

  await squat.click()
  await expect(sets).toHaveCount(0)
})

test('the checklist has its own tab, and coming back keeps the exercise open', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()

  await page.getByRole('button', { name: 'Checklist' }).click()
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeHidden()

  await page.getByRole('button', { name: 'Workout', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Goblet squat sets' })).toBeVisible()
})

test('after the first load, the app reloads and works with no connection', async ({ page }) => {
  // WebKit's setOffline also blocks pages a service worker could serve, so stop a real server instead.
  const server = await preview({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    base: '/workout-app/',
    preview: { port: 4174 },
  })
  const url = server.resolvedUrls!.local[0]!
  try {
    await page.goto(url)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
  } finally {
    await server.close()
  }
  await expect(fetch(url)).rejects.toThrow()

  await page.reload()

  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await expect(page.getByRole('list', { name: 'Goblet squat sets' })).toBeVisible()
})

test('the app contacts nothing outside its own path', async ({ page, context, baseURL }) => {
  const requested: string[] = []
  context.on('request', (request) => requested.push(request.url()))

  await page.goto('./')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await page.getByRole('button', { name: 'Checklist' }).click()
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()

  expect(requested).toContain(baseURL)
  expect(requested.filter((url) => !url.startsWith(baseURL!))).toEqual([])
})
