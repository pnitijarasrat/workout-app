import { allWeekdays, type Weekday } from '../rules'

type WeekdayPickerProps = {
  label: string
  chosen: Weekday[]
  /** A day that can't be taken out. */
  fixed?: Weekday | null
  onToggle: (day: Weekday) => void
}

export function WeekdayPicker({ label, chosen, fixed = null, onToggle }: WeekdayPickerProps) {
  return (
    <div role="group" aria-label={label} className="days">
      {allWeekdays.map((day) => (
        <button
          key={day}
          type="button"
          aria-label={day}
          aria-pressed={chosen.includes(day)}
          disabled={day === fixed}
          onClick={() => onToggle(day)}
        >
          {day[0]}
        </button>
      ))}
    </div>
  )
}
