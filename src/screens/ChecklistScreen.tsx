import { allWeekdays, type ChecklistRow, type ChecklistToShow, type ReminderDraft } from '../rules'
import { ReminderForm } from './ReminderForm'

type ChecklistScreenProps = {
  checklist: ChecklistToShow
  onToggle: (row: ChecklistRow) => void
  /** The reminder being added, or null when the form is closed. */
  draft: ReminderDraft | null
  onDraft: (draft: ReminderDraft | null) => void
  onAdd: (draft: ReminderDraft) => Promise<void>
}

const newDraft: ReminderDraft = { name: '', weekdays: [...allWeekdays], times: ['08:00'] }

export function ChecklistScreen({ checklist, onToggle, draft, onDraft, onAdd }: ChecklistScreenProps) {
  const { groups, total, done } = checklist
  return (
    <>
      <header>
        <h1>Checklist</h1>
        <p>{total === 0 ? "Nothing on today's checklist" : `${done} of ${total} done today`}</p>
      </header>
      {groups.map(({ name, rows }) => (
        <section key={name} aria-labelledby={`part-${name}`}>
          <h2 id={`part-${name}`}>{name}</h2>
          {rows.map((row) => (
            <ReminderRow key={`${row.reminderId} ${row.timeId}`} row={row} onToggle={() => onToggle(row)} />
          ))}
        </section>
      ))}
      {draft ? (
        <ReminderForm
          draft={draft}
          onChange={onDraft}
          onSave={() => onAdd(draft)}
          onCancel={() => onDraft(null)}
        />
      ) : (
        <button type="button" className="action" onClick={() => onDraft(newDraft)}>
          Add reminder
        </button>
      )}
    </>
  )
}

function ReminderRow({ row, onToggle }: { row: ChecklistRow; onToggle: () => void }) {
  const { name, time, due, ticked } = row
  return (
    <button
      type="button"
      className={due || ticked ? 'reminder' : 'reminder later'}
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
