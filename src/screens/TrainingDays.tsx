import type { Weekday } from '../rules'
import { WeekdayPicker } from './WeekdayPicker'

type TrainingDaysProps = { chosen: Weekday[]; onToggle: (day: Weekday) => void }

/** Picks the training days, of which there is always at least one. */
export function TrainingDays({ chosen, onToggle }: TrainingDaysProps) {
  const onlyDay = chosen.length === 1 ? chosen[0]! : null
  return (
    <div className="card training-days">
      <WeekdayPicker label="Training days" chosen={chosen} fixed={onlyDay} onToggle={onToggle} />
      <p className="cue">
        {onlyDay
          ? 'Keep at least one training day.'
          : 'A rest day between workouts is best, but you can train on any day.'}
      </p>
    </div>
  )
}
