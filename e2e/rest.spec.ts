import { expect, type Page, test } from './installedApp'

const setBox = (page: Page, exercise: string, number: number) =>
  page
    .getByRole('list', { name: `${exercise} sets` })
    .getByRole('listitem')
    .nth(number - 1)
    .getByRole('checkbox')

const restBar = (page: Page) => page.getByRole('region', { name: 'Rest' })

/** Opens the app at 6:00 pm with the clock stopped, so that it only moves when told to. */
async function openAtSix(page: Page) {
  await page.clock.install({ time: new Date('2026-01-02T17:59:00') })
  await page.goto('./')
  await page.clock.pauseAt(new Date('2026-01-02T18:00:00'))
}

async function tickFirstSet(page: Page) {
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await setBox(page, 'Goblet squat', 1).click()
  // A clock moved before the rest shows would run ahead of its countdown.
  await expect(restBar(page)).toContainText('1:00')
}

/** Stands in for the phone's speaker, and counts beeps on the page. */
const fakeSound = (page: Page) =>
  page.addInitScript(() => {
    const beeps = { count: 0 }
    class FakeAudioContext {
      state = 'suspended'
      currentTime = 0
      destination = {}
      async resume() {
        this.state = 'running'
      }
      createGain() {
        return { gain: { value: 1 }, connect: (next: unknown) => next }
      }
      createOscillator() {
        return {
          frequency: { value: 0 },
          connect: (next: unknown) => next,
          start: () => beeps.count++,
          stop() {},
        }
      }
    }
    Object.assign(window, { AudioContext: FakeAudioContext, beeps })
  })

const beepCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { beeps: { count: number } }).beeps.count)

test('a tick starts the rest bar on both tabs, with +30 s and Skip', async ({ page }) => {
  await openAtSix(page)
  await expect(restBar(page)).toBeHidden()
  await tickFirstSet(page)

  await expect(restBar(page)).toContainText('1:00')
  await page.clock.runFor(15_000)
  await expect(restBar(page)).toContainText('0:45')

  await page.getByRole('button', { name: 'Checklist' }).click()
  await expect(restBar(page)).toContainText('0:45')
  await restBar(page).getByRole('button', { name: '+30 s' }).click()
  await expect(restBar(page)).toContainText('1:15')
  await restBar(page).getByRole('button', { name: 'Skip' }).click()
  await expect(restBar(page)).toBeHidden()
})

test('"Rest done" leads to the next set from the checklist, and can be dismissed', async ({ page }) => {
  await openAtSix(page)
  await tickFirstSet(page)
  await page.getByRole('button', { name: 'Checklist' }).click()
  await page.clock.runFor(60_000)

  const done = restBar(page).getByRole('button', { name: 'Rest done' })
  await expect(done).toContainText('Lateral raise, set 1')
  await done.click()
  await expect(setBox(page, 'Lateral raise', 1)).toBeInViewport()

  await restBar(page).getByRole('button', { name: 'Dismiss' }).click()
  await expect(restBar(page)).toBeHidden()
})

test('"Rest done" brings back the next exercise when it is open but scrolled away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 })
  await openAtSix(page)
  await tickFirstSet(page)
  await page.clock.runFor(60_000)
  await page.getByRole('button', { name: 'Finish workout' }).scrollIntoViewIfNeeded()
  await expect(setBox(page, 'Lateral raise', 1)).not.toBeInViewport()

  await restBar(page).getByRole('button', { name: 'Rest done' }).click()
  await expect(setBox(page, 'Lateral raise', 1)).toBeInViewport()
})

test('reopening mid-rest shows the right time left, and later that the rest is done', async ({ page }) => {
  await openAtSix(page)
  await tickFirstSet(page)
  await expect(restBar(page)).toBeVisible()

  await page.clock.fastForward(20_000)
  await page.reload()
  await expect(restBar(page)).toContainText('0:40')

  await page.clock.fastForward(300_000)
  await page.reload()
  await expect(restBar(page)).toContainText('Rest done')
})

test('the usual length is changed from the time, applies from the next rest and is kept', async ({ page }) => {
  await openAtSix(page)
  await tickFirstSet(page)
  await restBar(page).getByRole('button', { name: /1:00/ }).click()
  await restBar(page).getByRole('button', { name: 'Longer rest' }).click()
  await restBar(page).getByRole('button', { name: 'Longer rest' }).click()
  await expect(restBar(page)).toContainText('90 s')
  await expect(restBar(page)).toContainText('1:00')
  await restBar(page).getByRole('switch', { name: 'Beep' }).click()
  await expect(restBar(page).getByRole('switch', { name: 'Beep' })).not.toBeChecked()
  await restBar(page).getByRole('button', { name: 'Close' }).click()
  await expect(restBar(page).getByRole('switch', { name: 'Beep' })).toBeHidden()

  await page.reload()
  await page.getByRole('button', { name: /Lateral raise/ }).click()
  await setBox(page, 'Lateral raise', 1).click()
  await expect(restBar(page)).toContainText('1:30')
  await restBar(page).getByRole('button', { name: /1:30/ }).click()
  await expect(restBar(page).getByRole('switch', { name: 'Beep' })).not.toBeChecked()
})

test('the end of a rest beeps once', async ({ page }) => {
  await fakeSound(page)
  await openAtSix(page)
  await tickFirstSet(page)
  await page.clock.runFor(59_000)
  expect(await beepCount(page)).toBe(0)

  await page.clock.runFor(1_000)
  await expect(restBar(page)).toContainText('Rest done')
  await page.clock.runFor(120_000)
  expect(await beepCount(page)).toBe(1)
})

test('there is no beep when it is turned off, or late after time away', async ({ page }) => {
  await fakeSound(page)
  await openAtSix(page)
  await tickFirstSet(page)
  // The phone sleeps through the end of the rest.
  await page.clock.fastForward(90_000)
  await expect(restBar(page)).toContainText('Rest done')
  expect(await beepCount(page)).toBe(0)

  await setBox(page, 'Lateral raise', 1).click()
  await restBar(page).getByRole('button', { name: /1:00/ }).click()
  await restBar(page).getByRole('switch', { name: 'Beep' }).click()
  await expect(restBar(page).getByRole('switch', { name: 'Beep' })).not.toBeChecked()
  await page.clock.runFor(60_000)
  await expect(restBar(page)).toContainText('Rest done')
  expect(await beepCount(page)).toBe(0)
})

test('the beep is on time after a short lock, though timers stood still', async ({ page }) => {
  await fakeSound(page)
  await openAtSix(page)
  await tickFirstSet(page)
  await expect(restBar(page)).toContainText('1:00')
  await page.clock.setSystemTime(new Date('2026-01-02T18:00:35'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(restBar(page)).toContainText('0:25')

  await page.clock.runFor(25_000)
  await expect(restBar(page)).toContainText('Rest done')
  expect(await beepCount(page)).toBe(1)
  await page.clock.runFor(60_000)
  expect(await beepCount(page)).toBe(1)
})

test('turning the beep on after reopening mid-rest is enough to hear it', async ({ page }) => {
  await fakeSound(page)
  await openAtSix(page)
  await tickFirstSet(page)
  const beep = restBar(page).getByRole('switch', { name: 'Beep' })
  await restBar(page).getByRole('button', { name: /1:00/ }).click()
  await beep.click()
  await expect(beep).not.toBeChecked()

  await page.reload()
  await restBar(page).getByRole('button', { name: /1:00/ }).click()
  await beep.click()
  await expect(beep).toBeChecked()
  await page.clock.runFor(60_000)
  await expect(restBar(page)).toContainText('Rest done')
  expect(await beepCount(page)).toBe(1)
})

test('the screen stays on during a workout, but not after 10 minutes without a tap', async ({ page }) => {
  await page.addInitScript(() => {
    // As in WebKit, the first request on a page must follow a tap, which counts once the finger lifts.
    let tapped = false
    window.addEventListener('click', () => (tapped = true), { capture: true })
    const request = async () => {
      if (!tapped) throw new DOMException('No tap', 'NotAllowedError')
      const lock = {
        released: false,
        async release() {
          lock.released = true
          delete document.documentElement.dataset.screenOn
        },
      }
      document.documentElement.dataset.screenOn = 'yes'
      return lock
    }
    Object.defineProperty(navigator, 'wakeLock', { value: { request } })
  })
  const root = page.locator('html')
  const on = () => expect(root).toHaveAttribute('data-screen-on', 'yes')
  const off = () => expect(root).not.toHaveAttribute('data-screen-on')

  await openAtSix(page)
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await off()
  await setBox(page, 'Goblet squat', 1).click()
  await on()

  await page.clock.runFor('09:00')
  await page.getByRole('button', { name: 'Checklist' }).click()
  await page.clock.runFor('09:59')
  await on()
  await page.clock.runFor('00:02')
  await off()

  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await on()
  await page.clock.runFor('10:01')
  await off()
  await page.getByRole('button', { name: 'Workout', exact: true }).click()
  await on()

  await page.reload()
  await expect(restBar(page)).toBeVisible()
  await off()
  await page.getByRole('button', { name: 'Checklist' }).tap()
  await on()

  await page.getByRole('button', { name: 'Workout', exact: true }).click()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await off()
})
