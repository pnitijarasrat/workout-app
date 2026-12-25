/** A calendar date such as "2026-01-31", which sorts as text. */
export type Day = string

/** A time on the clock, such as "08:30". */
export type ClockTime = string

export const allWeekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const
export type Weekday = (typeof allWeekdays)[number]

/** Adds a weekday, or takes it out, in the order of the week. */
export const toggleWeekday = (weekdays: Weekday[], toggled: Weekday): Weekday[] =>
  allWeekdays.filter((day) => weekdays.includes(day) !== (day === toggled))

const dayStartsAtHour = 3

/** Reads the parts of the local date and time at a moment. */
function readLocal(moment: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(moment)
  return (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)!.value)
}

/** The day a moment belongs to. Every day runs from 3:00 am to 3:00 am by the local clock. */
export function dayOf(moment: Date, timeZone: string): Day {
  const read = readLocal(moment, timeZone)
  // Date.UTC is only calendar arithmetic here: day 0 is the last day of the month before.
  const date = read('hour') < dayStartsAtHour ? read('day') - 1 : read('day')
  return new Date(Date.UTC(read('year'), read('month') - 1, date)).toISOString().slice(0, 10)
}

export function clockTimeOf(moment: Date, timeZone: string): ClockTime {
  const read = readLocal(moment, timeZone)
  return [read('hour'), read('minute')].map((part) => String(part).padStart(2, '0')).join(':')
}

/** How many hours the clock in one time zone is ahead of another's at a moment. */
export function hoursAhead(moment: Date, timeZone: string, other: string): number {
  const [clock, otherClock] = [timeZone, other].map((zone) => {
    const read = readLocal(moment, zone)
    return Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'))
  }) as [number, number]
  return (clock - otherClock) / (60 * 60 * 1000)
}

export function daysBetween(from: Day, to: Day): number {
  return (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000)
}

export const dayAfter = (day: Day): Day => new Date(Date.parse(day) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

export function weekdayOf(day: Day): Weekday {
  // getUTCDay counts from Sunday.
  return allWeekdays[(new Date(day).getUTCDay() + 6) % 7]!
}

/** Minutes from the start of the day at 3:00 am to a time on the clock, so that times after midnight come last. */
export function sinceDayStart(time: ClockTime): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return ((hours - dayStartsAtHour + 24) % 24) * 60 + minutes
}
