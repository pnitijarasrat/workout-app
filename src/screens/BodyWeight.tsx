import { type FormEvent, useState } from 'react'
import { type BodyWeightToShow, type SavedWeighIn, weighInProblem } from '../rules'
import { formatDay } from './formatDay'
import { ProgressLine } from './ProgressLine'

/** Each resolves to whether it was saved. A weight is passed as typed. */
export type WeighInActions = {
  onAdd: (weight: string) => Promise<boolean>
  onCorrect: (day: string, weight: string) => Promise<boolean>
  onDelete: (day: string) => Promise<boolean>
}

type BodyWeightProps = { bodyWeight: BodyWeightToShow; actions: WeighInActions }

export function BodyWeight({ bodyWeight: { weighIns, canAdd }, actions }: BodyWeightProps) {
  const [adding, setAdding] = useState(false)
  const oldestFirst = weighIns.toReversed()

  return (
    <>
      {weighIns.length === 0 && <p className="empty">No weigh-ins yet. They are optional, and one a week is enough.</p>}
      {weighIns.length > 1 && (
        <div className="card">
          <ProgressLine
            points={oldestFirst.map(({ day, weightKg }) => ({ at: Date.parse(day), level: weightKg }))}
            label={`Body weight, from ${oldestFirst[0]!.weightKg} kg to ${weighIns[0]!.weightKg} kg`}
          />
        </div>
      )}
      {weighIns.length > 0 && (
        <ol className="card points" aria-label="Weigh-ins">
          {weighIns.map((weighIn) => (
            <WeighIn key={weighIn.day} weighIn={weighIn} actions={actions} />
          ))}
        </ol>
      )}
      {canAdd &&
        (adding ? (
          <div className="card">
            <WeightForm
              label="Today's weight"
              weight=""
              onSave={actions.onAdd}
              onClose={() => setAdding(false)}
            />
          </div>
        ) : (
          <button type="button" className="action" onClick={() => setAdding(true)}>
            Add weigh-in
          </button>
        ))}
    </>
  )
}

function WeighIn({ weighIn: { day, weightKg }, actions }: { weighIn: SavedWeighIn; actions: WeighInActions }) {
  const [correcting, setCorrecting] = useState(false)
  if (correcting) {
    return (
      <li>
        <WeightForm
          label={`Weight on ${formatDay(day)}`}
          weight={String(weightKg)}
          onSave={(weight) => actions.onCorrect(day, weight)}
          onDelete={() => actions.onDelete(day)}
          onClose={() => setCorrecting(false)}
        />
      </li>
    )
  }
  return (
    <li>
      <time dateTime={day}>{formatDay(day)}</time>
      <span className="weight">{weightKg} kg</span>
      <button
        type="button"
        className="setting-button"
        aria-label={`Correct ${formatDay(day)}`}
        onClick={() => setCorrecting(true)}
      >
        Correct
      </button>
    </li>
  )
}

type WeightFormProps = {
  label: string
  weight: string
  onSave: (weight: string) => Promise<boolean>
  /** Left out for a new weigh-in. */
  onDelete?: () => Promise<boolean>
  onClose: () => void
}

function WeightForm({ label, weight, onSave, onDelete, onClose }: WeightFormProps) {
  const [text, setText] = useState(weight)
  const [problem, setProblem] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  async function closeAfter(saving: Promise<boolean>) {
    if (await saving) onClose()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = weighInProblem(text)
    setProblem(found)
    if (!found) void closeAfter(onSave(text))
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        {label}, in kg
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          value={text}
          onChange={(event) => {
            setProblem(null)
            setText(event.target.value)
          }}
        />
      </label>
      {problem && <p role="alert">{problem}</p>}
      <div className="form-buttons">
        <button type="submit" className="setting-button">
          Save
        </button>
        <button type="button" className="setting-button" onClick={onClose}>
          Cancel
        </button>
        {onDelete && !confirming && (
          <button type="button" className="setting-button" onClick={() => setConfirming(true)}>
            Delete weigh-in
          </button>
        )}
      </div>
      {onDelete && confirming && (
        <div role="group" aria-label="Confirm deleting">
          <p>Delete this weigh-in? A past day's can't be added again.</p>
          <div className="form-buttons">
            <button type="button" className="setting-button" onClick={() => closeAfter(onDelete())}>
              Delete
            </button>
            <button type="button" className="setting-button" onClick={() => setConfirming(false)}>
              Keep
            </button>
          </div>
        </div>
      )}
    </form>
  )
}
