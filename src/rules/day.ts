/** A calendar date such as "2026-01-31", which sorts as text. */
export type Day = string

const dayStartsAtHour = 3

/** The day a moment belongs to. Every day runs from 3:00 am to 3:00 am by the local clock. */
export function dayOf(moment: Date, timeZone: string): Day {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
  }).formatToParts(moment)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)!.value)

  // Date.UTC is only calendar arithmetic here: day 0 is the last day of the month before.
  const date = read('hour') < dayStartsAtHour ? read('day') - 1 : read('day')
  return new Date(Date.UTC(read('year'), read('month') - 1, date)).toISOString().slice(0, 10)
}

export function daysBetween(from: Day, to: Day): number {
  return (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000)
}
