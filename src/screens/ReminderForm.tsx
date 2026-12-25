import { type FormEvent, useEffect, useRef, useState } from 'react'
import { allWeekdays, type ReminderDraft, reminderProblem } from '../rules'

type ReminderFormProps = {
  /** The name it is saved under, or null for a new one. */
  savedName: string | null
  draft: ReminderDraft
  onChange: (draft: ReminderDraft) => void
  /** Nothing can be changed or saved again meanwhile. */
  saving: boolean
  onSave: () => void
  onCancel: () => void
  onDelete: () => void
}

export function ReminderForm({ savedName, draft, onChange, saving, onSave, onCancel, onDelete }: ReminderFormProps) {
  const { name, weekdays, times } = draft
  const [problem, setProblem] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  const confirmation = useRef<HTMLDivElement>(null)

  // It opens below the rows, which can be off screen.
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  useEffect(() => {
    if (confirming) confirmation.current?.scrollIntoView({ block: 'nearest' })
  }, [confirming])

  function change(part: Partial<ReminderDraft>) {
    setProblem(null)
    onChange({ ...draft, ...part })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = reminderProblem(draft)
    setProblem(found)
    if (!found) onSave()
  }

  return (
    <form ref={form} aria-label={savedName === null ? 'Add reminder' : `Edit ${savedName}`} onSubmit={submit}>
      <fieldset className="reminder-form" disabled={saving}>
        <label>
          Name
          <input
            type="text"
            maxLength={30}
            placeholder="Creatine"
            value={name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>
        <div role="group" aria-label="Days" className="days">
          {allWeekdays.map((day) => (
            <button
              key={day}
              type="button"
              aria-label={day}
              aria-pressed={weekdays.includes(day)}
              onClick={() =>
                change({
                  weekdays: allWeekdays.filter((other) => weekdays.includes(other) !== (other === day)),
                })
              }
            >
              {day[0]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Times">
          {times.map(({ id, time }, index) => (
            <div key={index} className="time">
              <input
                type="time"
                aria-label={`Time ${index + 1}`}
                value={time}
                onChange={(event) => change({ times: times.with(index, { id, time: event.target.value }) })}
              />
              {times.length > 1 && (
                <button
                  type="button"
                  className="setting-button"
                  aria-label={`Remove time ${index + 1}`}
                  onClick={() => change({ times: times.toSpliced(index, 1) })}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <button type="button" className="setting-button" onClick={() => change({ times: [...times, { id: null, time: '' }] })}>
            Add time
          </button>
        </div>
        {problem && <p role="alert">{problem}</p>}
        <div className="form-buttons">
          <button type="submit" className="setting-button">
            Save
          </button>
          <button type="button" className="setting-button" onClick={onCancel}>
            Cancel
          </button>
          {savedName !== null && !confirming && (
            <button type="button" className="setting-button" onClick={() => setConfirming(true)}>
              Delete reminder
            </button>
          )}
        </div>
        {confirming && (
          <div ref={confirmation} role="group" aria-label="Confirm deleting">
            <p>Delete {savedName} from today on? Past days keep it.</p>
            <div className="form-buttons">
              <button type="button" className="setting-button" onClick={onDelete}>
                Delete
              </button>
              <button type="button" className="setting-button" onClick={() => setConfirming(false)}>
                Keep
              </button>
            </div>
          </div>
        )}
      </fieldset>
    </form>
  )
}
