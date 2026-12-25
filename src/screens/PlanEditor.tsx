import { useState } from 'react'
import { changeEdit, type Edit, type ExerciseId, type ExerciseToShow } from '../rules'
import { Stepper } from './Stepper'

type PlanEditorProps = {
  item: ExerciseToShow
  /** Both resolve to whether the change was saved. */
  onSwap: (id: ExerciseId) => Promise<boolean>
  onEdit: (edit: Edit) => Promise<boolean>
}

/** Swaps an exercise, or edits its sets and rep range. */
export function PlanEditor({ item, onSwap, onEdit }: PlanEditorProps) {
  const { exercise, place, sets, swaps, nextTime } = item
  const [open, setOpen] = useState<'swap' | 'edit' | null>(null)
  const [edit, setEdit] = useState<Edit | null>(null)

  const close = () => setOpen(null)

  function startEdit() {
    setEdit(nextTime ?? { setCount: sets.length, repRange: sets[0]!.target.repRange })
    setOpen('edit')
  }

  const step = (part: 'sets' | 'min' | 'max') => (by: 1 | -1) =>
    setEdit((current) => current && changeEdit(current, part, by))

  return (
    <>
      {nextTime && (
        <p className="next-time">
          From next time: {nextTime.exercise.name}, {nextTime.setCount} × {nextTime.repRange.min}-
          {nextTime.repRange.max}
        </p>
      )}
      {open === null && (
        <div className="plan-buttons">
          <button type="button" className="setting-button" onClick={() => setOpen('swap')}>
            Swap
          </button>
          <button type="button" className="setting-button" onClick={startEdit}>
            Edit
          </button>
        </div>
      )}
      {open === 'swap' && (
        <div className="swaps" role="group" aria-label={`Swap ${exercise.name}`}>
          {swaps.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              onClick={async () => {
                if (await onSwap(id)) close()
              }}
            >
              {name} {id === place.originalId && <small>original</small>}
            </button>
          ))}
          <button type="button" className="setting-button" onClick={close}>
            Cancel
          </button>
        </div>
      )}
      {open === 'edit' && edit && (
        <div role="group" aria-label={`Edit ${exercise.name}`}>
          <div className="setting">
            <span>Sets</span>
            <Stepper value={edit.setCount} unit="sets" less="Fewer sets" more="More sets" onStep={step('sets')} />
          </div>
          <div className="setting">
            <span>Lowest reps</span>
            <Stepper
              value={edit.repRange.min}
              unit="reps"
              less="Lower bottom"
              more="Higher bottom"
              onStep={step('min')}
            />
          </div>
          <div className="setting">
            <span>Highest reps</span>
            <Stepper value={edit.repRange.max} unit="reps" less="Lower top" more="Higher top" onStep={step('max')} />
          </div>
          <div className="plan-buttons">
            <button
              type="button"
              className="setting-button"
              onClick={async () => {
                if (await onEdit(edit)) close()
              }}
            >
              Save
            </button>
            <button type="button" className="setting-button" onClick={close}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  )
}
