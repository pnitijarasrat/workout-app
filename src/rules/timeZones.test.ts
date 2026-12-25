import { expect, test } from 'vitest'
import { applyChange, noData, type SavedData, seeTimeZone } from './index'

const see = (saved: SavedData, moment: string, timeZone: string) =>
  applyChange(saved, seeTimeZone(saved, new Date(moment), timeZone))

test('each stay in a time zone is recorded with when it was first and last seen', () => {
  let saved = see(noData, '2026-01-01T09:00:00-08:00', 'America/Los_Angeles')
  saved = see(saved, '2026-01-02T22:00:00-08:00', 'America/Los_Angeles')
  saved = see(saved, '2026-01-04T06:00:00+13:00', 'Pacific/Auckland')
  saved = see(saved, '2026-01-10T06:00:00-08:00', 'America/Los_Angeles')

  const moment = (time: string) => new Date(time).getTime()
  expect(saved.timeZones).toEqual([
    {
      timeZone: 'America/Los_Angeles',
      firstSeenAt: moment('2026-01-01T09:00:00-08:00'),
      lastSeenAt: moment('2026-01-02T22:00:00-08:00'),
    },
    {
      timeZone: 'Pacific/Auckland',
      firstSeenAt: moment('2026-01-04T06:00:00+13:00'),
      lastSeenAt: moment('2026-01-04T06:00:00+13:00'),
    },
    {
      timeZone: 'America/Los_Angeles',
      firstSeenAt: moment('2026-01-10T06:00:00-08:00'),
      lastSeenAt: moment('2026-01-10T06:00:00-08:00'),
    },
  ])
})
