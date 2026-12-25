const dayFormat = new Intl.DateTimeFormat('en-GB', {
  // A day is only a date, which parses as midnight UTC.
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Such as "Fri 2 Jan 2026". */
export const formatDay = (day: string) => dayFormat.format(new Date(day)).replace(',', '')
