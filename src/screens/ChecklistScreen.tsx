import { useEffect, useRef, useState } from 'react'
import { bringIntoView } from '../motion'
import {
  allWeekdays,
  type ChecklistRow,
  type ChecklistToShow,
  type EditableReminder,
  type ReminderDraft,
} from '../rules'
import { ReminderForm } from './ReminderForm'

/** The reminder in the form. The id is null for a new one. */
export type OpenReminder = { id: string | null; draft: ReminderDraft }

type ChecklistScreenProps = {
  checklist: ChecklistToShow
  onToggle: (row: ChecklistRow) => void
  /** Every reminder, due today or not. */
  reminders: EditableReminder[]
  /** Null when the form is closed. */
  open: OpenReminder | null
  onOpen: (open: OpenReminder | null) => void
  /** Whether the open reminder is being saved or deleted. */
  saving: boolean
  onSave: (open: OpenReminder) => void
  onDelete: (id: string) => void
}

const newDraft: ReminderDraft = { name: '', weekdays: [...allWeekdays], times: [{ id: null, time: '08:00' }] }

export function ChecklistScreen({
  checklist,
  onToggle,
  reminders,
  open,
  onOpen,
  saving,
  onSave,
  onDelete,
}: ChecklistScreenProps) {
  const edited = reminders.find(({ id }) => id === open?.id) ?? null
  const [choosing, setChoosing] = useState(false)
  const { groups, rowCount, tickedCount } = checklist
  return (
    <>
      <header>
        <h1>Checklist</h1>
        <p>{rowCount === 0 ? "Nothing on today's checklist" : `${tickedCount} of ${rowCount} done today`}</p>
      </header>
      {groups.map(({ name, rows }) => (
        <section key={name} aria-labelledby={`part-${name}`}>
          <h2 id={`part-${name}`}>{name}</h2>
          <div className="cards">
            {rows.map((row) => (
              <ReminderRow key={`${row.reminderId} ${row.timeId}`} row={row} onToggle={() => onToggle(row)} />
            ))}
          </div>
        </section>
      ))}
      {open ? (
        <ReminderForm
          existing={edited && { name: edited.draft.name, onDelete: () => onDelete(edited.id) }}
          draft={open.draft}
          onChange={(draft) => onOpen({ ...open, draft })}
          saving={saving}
          onSave={() => onSave(open)}
          onCancel={() => onOpen(null)}
        />
      ) : choosing ? (
        <ReminderChoice
          reminders={reminders}
          onChoose={(reminder) => {
            setChoosing(false)
            onOpen(reminder)
          }}
          onCancel={() => setChoosing(false)}
        />
      ) : (
        <>
          <button type="button" className="action" onClick={() => onOpen({ id: null, draft: newDraft })}>
            Add reminder
          </button>
          {reminders.length > 0 && (
            <button type="button" className="action" onClick={() => setChoosing(true)}>
              Edit reminders
            </button>
          )}
        </>
      )}
    </>
  )
}

function ReminderRow({ row, onToggle }: { row: ChecklistRow; onToggle: () => void }) {
  const { name, time, due, ticked } = row
  return (
    <button
      type="button"
      className={due || ticked ? 'card reminder' : 'card reminder later'}
      role="checkbox"
      aria-checked={ticked}
      onClick={onToggle}
    >
      <span className="name">{name}</span> <time>{time}</time>
      <span className="tick" aria-hidden="true">
        <span>{ticked && '✓'}</span>
      </span>
    </button>
  )
}

type ReminderChoiceProps = {
  reminders: EditableReminder[]
  onChoose: (reminder: EditableReminder) => void
  onCancel: () => void
}

/** Lists every reminder, as one that isn't due today has no row above. */
function ReminderChoice({ reminders, onChoose, onCancel }: ReminderChoiceProps) {
  const list = useRef<HTMLElement>(null)

  // It opens below the rows, which can be off screen.
  useEffect(() => {
    bringIntoView(list.current)
  }, [])

  return (
    <section ref={list} className="card choices" aria-labelledby="edit-reminders">
      <h2 id="edit-reminders">Edit reminders</h2>
      {reminders.map((reminder) => {
        const { name, weekdays, times } = reminder.draft
        return (
          <button key={reminder.id} type="button" onClick={() => onChoose(reminder)}>
            {name}{' '}
            <small>
              {weekdays.length === allWeekdays.length ? 'Every day' : weekdays.map((day) => day.slice(0, 3)).join(', ')}
              {' · '}
              {times.map(({ time }) => time).join(', ')}
            </small>
          </button>
        )
      })}
      <button type="button" className="setting-button" onClick={onCancel}>
        Cancel
      </button>
    </section>
  )
}
