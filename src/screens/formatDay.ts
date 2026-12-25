const dayFormat = new Intl.DateTimeFormat('en-GB', {
  // A day is only a date, which parses as midnight UTC.
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Such as "Fri, 2 Jan 2026". */
export const formatDay = (day: string) => dayFormat.format(new Date(day))

const weekdayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' })

/** Such as "today", "tomorrow" or "on Monday", with the date once the weekday could mean this week's. */
export function formatDaysAway({ day, daysAway }: { day: string; daysAway: number }): string {
  if (daysAway === 0) return 'today'
  if (daysAway === 1) return 'tomorrow'
  return `on ${daysAway < 7 ? weekdayFormat.format(new Date(day)) : formatDay(day)}`
}
