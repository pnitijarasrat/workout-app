import { expect, type Page, test } from './installedApp'

const openHistory = (page: Page) => page.getByRole('button', { name: 'History' }).click()

const tick = (page: Page, exercise: string, number: number) =>
  page.getByRole('list', { name: `${exercise} sets` }).getByRole('checkbox', { name: `Set ${number}` }).click()

test('history opens from both tabs and says when there is nothing yet', async ({ page }) => {
  await page.goto('./')
  await openHistory(page)
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(page.getByText(/^No past workouts yet/)).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Workout A' })).toBeVisible()

  await page.getByRole('button', { name: 'Checklist' }).click()
  await openHistory(page)
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await page.getByRole('button', { name: 'Checklist' }).click()
  await expect(page.getByRole('heading', { name: 'Checklist' })).toBeVisible()
})

test('a past set is corrected, which changes the next target and lasts after reopening', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
  await page.getByRole('button', { name: /Romanian deadlift/ }).click()
  await tick(page, 'Romanian deadlift', 1)
  await page.getByRole('button', { name: 'Finish workout' }).click()
  await page.getByRole('button', { name: 'Go to Workout B' }).click()
  const deadlift = page.getByRole('button', { name: /Romanian deadlift/ })
  await expect(deadlift).toContainText('9/8-15/8-15 reps · 10 kg')

  await openHistory(page)
  await page.getByRole('button', { name: /Workout A.*2 Jan 2026/ }).click()
  const set = page.getByRole('list', { name: 'Romanian deadlift sets' }).getByRole('listitem')
  await set.getByRole('button', { name: 'Correct set 1' }).click()
  await set.getByRole('button', { name: 'More weight' }).click()
  await set.getByRole('button', { name: 'More reps' }).click()
  await set.getByRole('button', { name: 'Save' }).click()
  await expect(set.getByRole('button', { name: 'Correct set 1' })).toBeVisible()
  await expect(set).toContainText('12 kg')
  await expect(set).toContainText('9 reps')

  await page.getByRole('button', { name: 'Workout', exact: true }).click()
  await expect(deadlift).toContainText('12 kg')

  await page.reload()
  await openHistory(page)
  await page.getByRole('button', { name: /Workout A/ }).click()
  await expect(set).toContainText('12 kg')
})

test('an exercise shows its progress as a line, with weight and reps', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
  await page.getByRole('button', { name: /Romanian deadlift/ }).click()
  await tick(page, 'Romanian deadlift', 1)
  await page.getByRole('button', { name: 'Finish workout' }).click()

  await openHistory(page)
  await page.getByRole('button', { name: 'Exercises' }).click()
  await page.getByRole('button', { name: /Romanian deadlift/ }).click()
  await expect(page.getByText('The line starts after the next time.')).toBeVisible()

  await page.clock.setSystemTime(new Date('2026-01-04T18:00:00'))
  await page.reload()
  await page.getByRole('button', { name: /Romanian deadlift/ }).click()
  await tick(page, 'Romanian deadlift', 1)
  await page.getByRole('button', { name: /Push-up/ }).click()
  await tick(page, 'Push-up', 1)
  await page.getByRole('button', { name: 'Finish workout' }).click()

  await openHistory(page)
  await page.getByRole('button', { name: 'Exercises' }).click()
  await expect(page.getByRole('button', { name: /Push-up/ })).toContainText('8 reps')
  await page.getByRole('button', { name: /Romanian deadlift/ }).click()
  await expect(
    page.getByRole('img', { name: 'Romanian deadlift, from 10 kg × 8 to 10 kg × 9' }),
  ).toBeVisible()
  await expect(page.getByRole('list', { name: 'Romanian deadlift progress' }).getByRole('listitem')).toHaveText([
    /4 Jan 2026.*10 kg × 9/,
    /2 Jan 2026.*10 kg × 8/,
  ])
})

const openView = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Show' }).getByRole('button', { name }).click()

test('weigh-ins are added, corrected and deleted, with a line from the second one', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T08:00:00') })
  await page.goto('./')
  await openHistory(page)
  await openView(page, 'Weigh-ins')
  const weighIns = page.getByRole('list', { name: 'Weigh-ins' }).getByRole('listitem')
  await page.getByRole('button', { name: 'Add weigh-in' }).click()
  await page.getByLabel("Today's weight").fill('6')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toHaveText('Enter a weight from 30 to 250 kg.')
  await page.getByLabel("Today's weight").fill('60,5')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(weighIns).toHaveText([/2 Jan 2026.*60\.5 kg/])
  // A day has one weigh-in, so today's can now only be corrected.
  await expect(page.getByRole('button', { name: 'Add weigh-in' })).toBeHidden()
  await expect(page.getByRole('img')).toBeHidden()

  await page.clock.setSystemTime(new Date('2026-01-09T08:00:00'))
  await page.reload()
  await openHistory(page)
  await openView(page, 'Weigh-ins')
  await page.getByRole('button', { name: 'Add weigh-in' }).click()
  await page.getByLabel("Today's weight").fill('66')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(weighIns).toHaveCount(2)

  await weighIns.first().getByRole('button', { name: 'Correct' }).click()
  await page.getByLabel(/Weight on .*9 Jan 2026/).fill('61')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('img', { name: 'Body weight, from 60.5 kg to 61 kg' })).toBeVisible()

  await weighIns.last().getByRole('button', { name: 'Correct' }).click()
  await page.getByRole('button', { name: 'Delete weigh-in' }).click()
  await expect(weighIns).toHaveCount(2)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(weighIns).toHaveText([/9 Jan 2026.*61 kg/])

  await page.reload()
  await openHistory(page)
  await openView(page, 'Weigh-ins')
  await expect(weighIns).toHaveText([/9 Jan 2026.*61 kg/])
})

test('each reminder shows a plain count of the days that have ended', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-02T18:00:00') })
  await page.goto('./')
  await openHistory(page)
  await openView(page, 'Reminders')
  await expect(page.getByText(/^No reminders yet/)).toBeVisible()

  await page.getByRole('navigation').getByRole('button', { name: 'Checklist' }).click()
  await page.getByRole('button', { name: 'Add reminder' }).click()
  await page.getByLabel('Name').fill('Creatine')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('checkbox', { name: 'Creatine' }).click()
  await expect(page.getByRole('checkbox', { name: 'Creatine' })).toBeChecked()
  await openHistory(page)
  await openView(page, 'Reminders')
  const reminders = page.getByRole('list', { name: 'Reminder counts' }).getByRole('listitem')
  await expect(reminders).toHaveText([/Creatine.*Nothing to count yet/])

  await page.clock.setSystemTime(new Date('2026-01-05T18:00:00'))
  await page.reload()
  await openHistory(page)
  await openView(page, 'Reminders')
  await expect(reminders).toHaveText([/Creatine.*1 of 3/])
})
