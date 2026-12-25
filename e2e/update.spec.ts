import { appendFile, cp } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, test } from './installedApp'
import { preview } from 'vite'

test('a new version waits for a tap, and never reloads the app by itself', async ({ page }, testInfo) => {
  const outDir = testInfo.outputPath('site')
  await cp(fileURLToPath(new URL('../dist', import.meta.url)), outDir, { recursive: true })
  const server = await preview({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    base: '/workout-app/',
    build: { outDir },
    preview: { port: 4175 },
  })
  try {
    await page.goto(server.resolvedUrls!.local[0]!)
    // Another port is another address, with its own storage.
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    // Only a page the worker already controls can be updated.
    await page.reload()
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
    await page.evaluate(() => {
      document.body.dataset.sameLoad = 'yes'
    })
    const body = page.locator('body')
    await expect(page.getByText('Update ready')).toBeHidden()

    await appendFile(`${outDir}/sw.js`, '\n// A new version')
    // As on returning to the app.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

    await expect(page.getByText('Update ready')).toBeVisible()
    await expect(body).toHaveAttribute('data-same-load', 'yes')

    await page.getByRole('button', { name: 'Update', exact: true }).click()
    await expect(body).not.toHaveAttribute('data-same-load')
    await expect(page.getByRole('button', { name: /Goblet squat/ })).toBeVisible()
    await expect(page.getByText('Update ready')).toBeHidden()
  } finally {
    await server.close()
  }
})

test('the app can be installed under its own name and icon', async ({ page, request, baseURL }) => {
  await page.goto('')
  const link = (rel: string) => page.locator(`link[rel="${rel}"]`).getAttribute('href')
  const manifestUrl = new URL((await link('manifest'))!, baseURL).href
  const manifest = await (await request.get(manifestUrl)).json()
  expect(manifest).toMatchObject({ name: 'Workout', display: 'standalone', start_url: '/workout-app/' })

  const icons = [(await link('apple-touch-icon'))!, ...manifest.icons.map((icon: { src: string }) => icon.src)]
  for (const icon of icons) {
    const response = await request.get(new URL(icon, manifestUrl).href)
    expect(response.headers()['content-type']).toBe('image/png')
  }
})
