import { allWeekdays, type ChecklistRow, type ChecklistToShow, type ReminderDraft } from '../rules'
import { ReminderForm } from './ReminderForm'

type ChecklistScreenProps = {
  checklist: ChecklistToShow
  onToggle: (row: ChecklistRow) => void
  /** The reminder being added, or null when the form is closed. */
  draft: ReminderDraft | null
  onDraft: (draft: ReminderDraft | null) => void
  /** Whether the draft is being saved. */
  adding: boolean
  onAdd: (draft: ReminderDraft) => void
}

const newDraft: ReminderDraft = { name: '', weekdays: [...allWeekdays], times: ['08:00'] }

export function ChecklistScreen({ checklist, onToggle, draft, onDraft, adding, onAdd }: ChecklistScreenProps) {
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
          {rows.map((row) => (
            <ReminderRow key={`${row.reminderId} ${row.timeId}`} row={row} onToggle={() => onToggle(row)} />
          ))}
        </section>
      ))}
      {draft ? (
        <ReminderForm
          draft={draft}
          onChange={onDraft}
          saving={adding}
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
