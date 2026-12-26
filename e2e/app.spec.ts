import { fileURLToPath } from 'node:url'
import { expect, nothingStored, type Page, test } from './installedApp'
import { preview } from 'vite'

const setRow = (page: Page, exercise: string, number: number) =>
  page.getByRole('list', { name: `${exercise} sets` }).getByRole('listitem').nth(number - 1)

const setBox = (page: Page, exercise: string, number: number) =>
  setRow(page, exercise, number).getByRole('checkbox')

test('opening the app shows Workout A, and an exercise expands to its cue and sets', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await page.getByRole('button', { name: 'How to train' }).click()
  await expect(page.getByText(/^Warm-up:/)).toBeVisible()
  await expect(page.getByText('Stop when you could do only one or two more good reps.')).toBeVisible()
  await expect(page.getByRole('region', { name: /^Superset/ })).toHaveCount(3)

  const squat = page.getByRole('button', { name: /Goblet squat/ })
  await expect(squat).toContainText('3 sets · 10-20 reps · 10 kg')
  await expect(page.getByText(/^Hold one dumbbell at your chest/)).toBeHidden()

  await squat.click()

  await expect(page.getByText(/^Hold one dumbbell at your chest/)).toBeVisible()
  const sets = page.getByRole('list', { name: 'Goblet squat sets' }).getByRole('listitem')
  await expect(sets).toHaveCount(3)
  await expect(sets.first()).toContainText('10 kg')
  await expect(sets.first()).toContainText('10 reps')

  await squat.click()
  await expect(sets).toHaveCount(0)
})

test('opening an exercise closes the one above without moving the one tapped', async ({ page }) => {
  // As tall as the installed app, so that the sets fit below it.
  await page.setViewportSize({ width: 393, height: 800 })
  await page.goto('./')
  const raise = page.getByRole('button', { name: /Lateral raise/ })
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await expect(page.getByRole('button', { name: 'Swap' })).toBeInViewport({ ratio: 1 })
  await page.waitForTimeout(400)
  await raise.evaluate((button: HTMLElement) => {
    const main = button.closest('main')!
    main.scrollTop += button.getBoundingClientRect().top - 150
  })

  const tops = await raise.evaluate(async (button: HTMLElement) => {
    const seen = [button.getBoundingClientRect().top]
    button.click()
    const end = performance.now() + 500
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame)
      // What was painted, not a step on the way to it.
      await new Promise((resolve) => setTimeout(resolve))
      seen.push(button.getBoundingClientRect().top)
    }
    return seen
  })

  await expect(page.getByRole('list', { name: 'Goblet squat sets' })).toHaveCount(0)
  await expect(setBox(page, 'Lateral raise', 3)).toBeInViewport({ ratio: 1 })
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2)
})

test('an exercise opened near the bottom glides up until all of it shows', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /One-arm row/ }).click()
  await expect(page.getByRole('button', { name: 'Swap' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: /One-arm row/ })).toBeInViewport({ ratio: 1 })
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
    // Another port is another address, with its own storage.
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
  } finally {
    await server.close()
  }
  await expect(fetch(url)).rejects.toThrow()

  await page.reload()

  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await setBox(page, 'Goblet squat', 1).click()
  await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await expect(setBox(page, 'Goblet squat', 1)).toBeChecked()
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

test('a ticked set moves to its superset partner and is still there after reopening', async ({ page, context }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await setRow(page, 'Goblet squat', 1).getByRole('button', { name: 'More weight' }).click()
  await setRow(page, 'Goblet squat', 1).getByRole('button', { name: 'More reps' }).click()
  await expect(setRow(page, 'Goblet squat', 3)).toContainText('12 kg')
  await setBox(page, 'Goblet squat', 1).click()

  await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()
  await page.close()

  const reopened = await context.newPage()
  await reopened.goto('./')
  await reopened.getByRole('button', { name: /Goblet squat/ }).click()
  await expect(setBox(reopened, 'Goblet squat', 1)).toBeChecked()
  await expect(setRow(reopened, 'Goblet squat', 1)).toContainText('12 kg')
  await expect(setRow(reopened, 'Goblet squat', 1)).toContainText('11 reps')
  await expect(setRow(reopened, 'Goblet squat', 2)).toContainText('12 kg')
  await expect(setBox(reopened, 'Goblet squat', 2)).not.toBeChecked()

  // Unticking keeps the numbers on screen, ready to correct.
  await setBox(reopened, 'Goblet squat', 1).click()
  await expect(setBox(reopened, 'Goblet squat', 1)).not.toBeChecked()
  await expect(setRow(reopened, 'Goblet squat', 1)).toContainText('11 reps')
})

test('bodyweight sets show only reps, and a whole workout leads to the other one', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  for (const superset of [
    ['Goblet squat', 'Lateral raise'],
    ['Floor press', 'One-arm row'],
    ['Romanian deadlift', 'Curl'],
  ]) {
    for (const number of [1, 2, 3]) {
      for (const exercise of superset) await setBox(page, exercise, number).click()
    }
  }
  await expect(page.getByText('Workout complete')).toBeVisible()

  await setBox(page, 'Curl', 3).click()
  await expect(page.getByText('Workout complete')).toBeHidden()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await expect(page.getByText('Workout complete')).toBeVisible()

  await page.getByRole('button', { name: 'Go to Workout B' }).click()
  await expect(page.getByRole('heading', { name: 'Workout B' })).toBeVisible()
  await page.getByRole('button', { name: /Push-up/ }).click()
  await expect(setRow(page, 'Push-up', 1)).toContainText('8 reps')
  await expect(setRow(page, 'Push-up', 1)).not.toContainText('kg')
  await expect(page.getByRole('button', { name: 'More weight' })).toHaveCount(0)
})

test('the next time, an exercise shows higher targets and why', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
  const squat = page.getByRole('button', { name: /Goblet squat/ })
  await squat.click()
  await expect(page.getByText('First time: aim for 10-20 reps on every set.')).toBeVisible()
  await setRow(page, 'Goblet squat', 1).getByRole('button', { name: 'More reps' }).click()
  for (const number of [1, 2, 3]) {
    await setBox(page, 'Goblet squat', number).click()
    await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()
    await squat.click()
  }
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('button', { name: 'Go to Workout B' }).click()
  await page.getByRole('button', { name: /Split squat/ }).click()
  await page.clock.fastForward(1000)
  await setBox(page, 'Split squat', 1).click()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('button', { name: 'Go to Workout A' }).click()

  await expect(squat).toContainText('12/11/11 reps · 10 kg')
  await squat.click()
  await expect(page.getByText('One more rep than last time.')).toBeVisible()
  await expect(setRow(page, 'Goblet squat', 1)).toContainText('12 reps')
})

test('a forgotten workout ends at 3:00 am while the app stays open', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T23:00:00') })
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await setBox(page, 'Goblet squat', 1).click()
  await expect(page.getByRole('button', { name: 'Finish workout' })).toBeVisible()

  await page.clock.fastForward('03:59:00')
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await page.clock.fastForward('01:10')
  await expect(page.getByRole('heading', { name: 'Workout B' })).toBeVisible()
})

test('a failed save leaves the set unticked and says so', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })

  await setBox(page, 'Goblet squat', 1).click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't save. Try again.")
  await expect(setBox(page, 'Goblet squat', 1)).not.toBeChecked()

  await setBox(page, 'Goblet squat', 1).click()
  await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()
  await expect(page.getByRole('alert')).toBeHidden()
})

test('a failed save is still reported when a quick second tick is saved', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put
      throw new DOMException('Full', 'QuotaExceededError')
    }
    const boxes = document.querySelectorAll<HTMLElement>('[role=checkbox]')
    boxes[0]!.click()
    boxes[1]!.click()
  })

  await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText("Couldn't save. Try again.")
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await expect(setBox(page, 'Goblet squat', 1)).not.toBeChecked()
  await expect(setBox(page, 'Goblet squat', 2)).toBeChecked()
})

test("unticking the second workout's only set after reopening stays on that workout", async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await setBox(page, 'Goblet squat', 1).click()
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('button', { name: 'Go to Workout B' }).click()
  await page.getByRole('button', { name: /Split squat/ }).click()
  await setRow(page, 'Split squat', 1).getByRole('button', { name: 'More reps' }).click()
  await page.clock.fastForward(1000)
  await setBox(page, 'Split squat', 1).click()
  await expect(page.getByRole('list', { name: 'Overhead press sets' })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: /Split squat/ }).click()
  await setBox(page, 'Split squat', 1).click()
  await expect(setBox(page, 'Split squat', 1)).not.toBeChecked()
  await expect(page.getByRole('heading', { name: 'Workout B' })).toBeVisible()
  await expect(setRow(page, 'Split squat', 1)).toContainText('9 reps')
})

test('data that cannot be opened is never shown as an empty app', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function () {
      IDBFactory.prototype.open = open
      throw new DOMException('Broken', 'UnknownError')
    }
  })
  await page.goto('./')

  await expect(page.getByText("Couldn't open your data.")).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeHidden()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
})

test('the app asks for persistent storage on first use', async ({ page }) => {
  await page.addInitScript(() => {
    StorageManager.prototype.persisted = async () => false
    StorageManager.prototype.persist = async () => {
      document.documentElement.dataset.askedToPersist = 'yes'
      return true
    }
  })
  await page.goto('./')

  await expect(page.locator('html')).toHaveAttribute('data-asked-to-persist', 'yes')
})

test('swapping an exercise replaces it, keeps it open, and lasts after reopening', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await page.getByRole('button', { name: 'Swap' }).click()
  const swaps = page.getByRole('group', { name: 'Swap Goblet squat' }).getByRole('button')
  await expect(swaps).toHaveText(['Two-dumbbell squat', 'Reverse lunge', 'Cancel'])
  await expect(swaps.last()).toBeInViewport({ ratio: 1 })
  await swaps.filter({ hasText: 'Reverse lunge' }).click()

  await expect(page.getByRole('list', { name: 'Reverse lunge sets' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Goblet squat/ })).toHaveCount(0)

  await page.reload()
  await page.getByRole('button', { name: /Reverse lunge/ }).click()
  await page.getByRole('button', { name: 'Swap' }).click()
  await page.getByRole('button', { name: 'Goblet squat original' }).click()
  await expect(page.getByRole('list', { name: 'Goblet squat sets' })).toBeVisible()
})

test('editing sets and reps applies now, or next time once a set is logged', async ({ page }) => {
  await page.goto('./')
  const squat = page.getByRole('button', { name: /Goblet squat.*kg/ })
  await squat.click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'More sets' }).click()
  await page.getByRole('button', { name: 'Lower top' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(squat).toContainText('4 sets · 10-19 reps · 10 kg')

  await setBox(page, 'Goblet squat', 1).click()
  await expect(page.getByRole('list', { name: 'Lateral raise sets' })).toBeVisible()
  await squat.click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Fewer sets' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('From next time: Goblet squat, 3 × 10-19')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Goblet squat sets' }).getByRole('listitem')).toHaveCount(4)
})

test.describe('with older data', () => {
  test.use(nothingStored)

  test('data saved before the plan could change still opens', async ({ page }) => {
    // An empty page at the app's address, to save data before the app starts.
    await page.route('**/old-data', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
    await page.goto('./old-data')
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('workout-app', 2)
          request.onupgradeneeded = () => {
            const db = request.result
            db.createObjectStore('workouts', { keyPath: 'id' })
            db.createObjectStore('sets', { keyPath: ['workoutId', 'exerciseId', 'number'] })
            db.createObjectStore('settings')
            db.createObjectStore('appState')
            const { transaction } = request
            const startedAt = Date.now()
            const day = new Date(startedAt + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
            transaction!.objectStore('workouts').put({ id: 'old', key: 'A', day, startedAt, endedAt: null })
            transaction!.objectStore('sets').put({
              workoutId: 'old',
              exerciseId: 'goblet-squat',
              number: 1,
              weightKg: 10,
              reps: 12,
              target: { weightKg: 10, reps: null, repRange: { min: 10, max: 20 } },
            })
          }
          request.onsuccess = () => {
            request.result.close()
            resolve()
          }
          request.onerror = () => reject(request.error)
        }),
    )
    await page.goto('./')

    await page.getByRole('button', { name: /Goblet squat/ }).click()
    await expect(page.getByRole('list', { name: 'Goblet squat sets' }).getByRole('listitem')).toHaveCount(3)
    await expect(setBox(page, 'Goblet squat', 1)).toBeChecked()
  })

  test('an app used before there was a first run skips it, even with nothing logged', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
    // What an older version leaves behind: the time zone, but no word of a first run.
    const forgetFirstRun = () =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve, reject) => {
            const request = indexedDB.open('workout-app')
            request.onerror = () => reject(request.error)
            request.onsuccess = () => {
              const db = request.result
              const tx = db.transaction('appState', 'readwrite')
              const timeZones = tx.objectStore('appState').get('timeZones')
              tx.objectStore('appState').delete('firstRunDone')
              tx.oncomplete = () => {
                db.close()
                resolve(timeZones.result !== undefined)
              }
              tx.onabort = () => reject(tx.error)
            }
          }),
      )
    await expect.poll(forgetFirstRun).toBe(true)

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  })
})

/** Saves workouts, two days apart, that each did these exercises for the same reps on 3 sets. The last was B, two days before now. */
async function saveHistory(page: Page, exercises: { id: string; weightKg: number | null; reps: number[] }[]) {
  // Early evening, so each workout's local date is also its day.
  await page.clock.install({ time: new Date('2026-01-30T18:00:00') })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await page.evaluate(
    (exercises) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('workout-app')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction(['workouts', 'sets'], 'readwrite')
          const times = exercises[0]!.reps.length
          for (let index = 0; index < times * 2; index++) {
            const startedAt = Date.now() - (times * 2 - index) * 2 * 24 * 60 * 60 * 1000
            const id = `workout-${index}`
            const date = new Date(startedAt)
            const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
              .map((part) => String(part).padStart(2, '0'))
              .join('-')
            const isA = index % 2 === 0
            tx.objectStore('workouts').put({ id, key: isA ? 'A' : 'B', day, startedAt, endedAt: startedAt })
            for (const { id: exerciseId, weightKg, reps } of isA ? exercises : []) {
              for (const number of [1, 2, 3]) {
                tx.objectStore('sets').put({
                  workoutId: id,
                  exerciseId,
                  number,
                  weightKg,
                  reps: reps[index / 2],
                  target: { weightKg, reps: null, repRange: { min: 10, max: 20 } },
                  setCount: 3,
                })
              }
            }
          }
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
    exercises,
  )
  await page.reload()
}

const stalledReps = [14, 12, 12, 12]

test('a stalled exercise offers choices, and going lighter lasts after reopening', async ({ page }) => {
  await saveHistory(page, [{ id: 'goblet-squat', weightKg: 10, reps: stalledReps }])
  const squat = page.getByRole('button', { name: /Goblet squat.*kg/ })
  await squat.click()
  const choices = page.getByRole('group', { name: 'Choices for Goblet squat' })
  await expect(choices).toContainText('No change in 3 workouts. Eating and sleeping enough?')

  await choices.getByRole('button', { name: 'Swap' }).click()
  const swaps = page.getByRole('group', { name: 'Swap Goblet squat' })
  await expect(swaps.getByRole('button', { name: 'Reverse lunge' })).toBeVisible()
  await swaps.getByRole('button', { name: 'Cancel' }).click()

  // A weight set by hand first does not get in the way.
  await setRow(page, 'Goblet squat', 1).getByRole('button', { name: 'More weight' }).click()
  await choices.getByRole('button', { name: 'Go to 8 kg' }).click()
  await expect(choices).toBeHidden()
  await expect(squat).toContainText('3 sets · 15 reps · 8 kg')

  await page.reload()
  await expect(squat).toContainText('3 sets · 15 reps · 8 kg')
  await squat.click()
  await expect(page.getByText('You chose to go 2 kg lighter, with the same reps.')).toBeVisible()
  await expect(choices).toBeHidden()
})

test('three stalled exercises share one note, which "Keep going" clears', async ({ page }) => {
  await saveHistory(page, [
    { id: 'goblet-squat', weightKg: 10, reps: stalledReps },
    { id: 'floor-press', weightKg: 8, reps: stalledReps },
    { id: 'curl', weightKg: 4, reps: stalledReps },
  ])
  const note = page.getByRole('group', { name: 'Several exercises have stopped progressing' })
  await expect(note).toContainText('No change in 3 workouts: Goblet squat, Floor press, Curl.')
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  await expect(page.getByRole('group', { name: 'Choices for Goblet squat' })).toHaveCount(0)

  await note.getByRole('button', { name: 'Keep going' }).click()
  await expect(note).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()
  await expect(note).toBeHidden()
})

test('an exercise at maximum weight and reps suggests a harder swap', async ({ page }) => {
  await saveHistory(page, [{ id: 'goblet-squat', weightKg: 24, reps: [30] }])
  await page.getByRole('button', { name: /Goblet squat/ }).click()
  const choices = page.getByRole('group', { name: 'Choices for Goblet squat' })
  await expect(choices).toContainText('A harder swap: Two-dumbbell squat.')
  await choices.getByRole('button', { name: 'Swap' }).click()

  await expect(page.getByRole('list', { name: 'Two-dumbbell squat sets' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Goblet squat/ })).toHaveCount(0)
})
