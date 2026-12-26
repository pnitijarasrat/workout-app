import type { ReminderCount } from '../rules'
import { formatDay } from './formatDay'

export function ReminderCounts({ reminders }: { reminders: ReminderCount[] }) {
  if (reminders.length === 0) return <p className="empty">No reminders yet. Add one on the checklist.</p>
  return (
    <>
      <ol className="card counts" aria-label="Reminder counts">
        {reminders.map(({ id, name, since, deleted, tickedCount, rowCount }) => (
          <li key={id}>
            <span className="name">
              {name}{' '}
              <small>
                Since {formatDay(since)}
                {deleted && ', now deleted'}
              </small>
            </span>{' '}
            <span>{rowCount === 0 ? 'Nothing to count yet' : `${tickedCount} of ${rowCount}`}</span>
          </li>
        ))}
      </ol>
      <p className="cue">Today counts once it has ended.</p>
    </>
  )
}
