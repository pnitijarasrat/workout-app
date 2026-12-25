import { expect, test } from 'vitest'
import {
  addWeighIn,
  applyChange,
  correctWeighIn,
  deleteWeighIn,
  historyToShow,
  noData,
  type SavedData,
  weighInProblem,
} from './index'

const zone = 'Asia/Bangkok'
const at = (local: string) => new Date(`${local}+07:00`)

const add = (saved: SavedData, weight: string, local: string) =>
  applyChange(saved, addWeighIn(weight, at(local), zone))

const bodyWeight = (saved: SavedData, local = '2026-01-20T18:00:00') =>
  historyToShow(saved, at(local), zone).bodyWeight

const listed = (saved: SavedData) => bodyWeight(saved).weighIns.map(({ day, weightKg }) => [day, weightKg])

test('weigh-ins are listed newest first, whatever order they were saved in', () => {
  let saved = add(noData, '61.2', '2026-01-09T08:00:00')
  saved = add(saved, '60.5', '2026-01-02T08:00:00')
  saved = add(saved, '61', '2026-01-16T08:00:00')
  expect(listed(saved)).toEqual([
    ['2026-01-16', 61],
    ['2026-01-09', 61.2],
    ['2026-01-02', 60.5],
  ])
})

test('a weigh-in after midnight belongs to the day before, and a day has only one', () => {
  let saved = add(noData, '60', '2026-01-02T08:00:00')
  expect(bodyWeight(saved, '2026-01-03T02:59:00').canAdd).toBe(false)
  expect(bodyWeight(saved, '2026-01-03T03:00:00').canAdd).toBe(true)
  saved = add(saved, '60.4', '2026-01-03T02:59:00')
  expect(listed(saved)).toEqual([['2026-01-02', 60.4]])
})

test('a weigh-in is corrected or deleted without touching the others', () => {
  let saved = add(noData, '60', '2026-01-02T08:00:00')
  saved = add(saved, '66', '2026-01-09T08:00:00')
  saved = applyChange(saved, correctWeighIn(saved, '2026-01-09', '60.6'))
  expect(listed(saved)).toEqual([
    ['2026-01-09', 60.6],
    ['2026-01-02', 60],
  ])

  saved = applyChange(saved, deleteWeighIn('2026-01-02'))
  expect(listed(saved)).toEqual([['2026-01-09', 60.6]])
  // One already deleted stays deleted.
  expect(correctWeighIn(saved, '2026-01-02', '60')).toEqual({})
})

test.each(['', 'abc', '0', '29.9', '250.1', '6 1', '-60', '1e2'])('"%s" is not a weight that can be saved', (text) => {
  expect(weighInProblem(text)).not.toBeNull()
  expect(() => addWeighIn(text, at('2026-01-02T08:00:00'), zone)).toThrow()
})

test.each([
  ['60', 60],
  ['60,5', 60.5],
  [' 61.25 ', 61.3],
  ['30', 30],
  ['250', 250],
])('"%s" is saved as %d kg', (text, weightKg) => {
  expect(weighInProblem(text)).toBeNull()
  expect(listed(add(noData, text, '2026-01-02T08:00:00'))).toEqual([['2026-01-02', weightKg]])
})
