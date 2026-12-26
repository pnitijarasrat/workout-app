import { useEffect, useRef, useState } from 'react'
import { changeEdit, type Edit, type EditPart, type ExerciseId, type ExerciseToShow } from '../rules'
import { bringIntoView } from '../motion'
import { Stepper } from './Stepper'

export type OpenEditor = 'swap' | 'edit' | null

type PlanEditorProps = {
  item: ExerciseToShow
  open: OpenEditor
  onOpen: (open: OpenEditor) => void
  /** Both resolve to whether the change was saved. */
  onSwap: (id: ExerciseId) => Promise<boolean>
  onEdit: (edit: Edit) => Promise<boolean>
}

/** Swaps an exercise, or edits its sets and rep range. */
export function PlanEditor({ item, open, onOpen, onSwap, onEdit }: PlanEditorProps) {
  const { exercise, place, swaps, nextTime } = item
  const [edit, setEdit] = useState<Edit | null>(null)

  const panel = useRef<HTMLDivElement>(null)

  // It opens below the sets, which can be off screen.
  useEffect(() => {
    if (open) bringIntoView(panel.current)
  }, [open])

  const close = () => onOpen(null)

  function startEdit() {
    setEdit(item.edit)
    onOpen('edit')
  }

  const step = (part: EditPart) => (by: 1 | -1) =>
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
          <button type="button" className="setting-button" onClick={() => onOpen('swap')}>
            Swap
          </button>
          <button type="button" className="setting-button" onClick={startEdit}>
            Edit
          </button>
        </div>
      )}
      {open === 'swap' && (
        <div className="choices" ref={panel} role="group" aria-label={`Swap ${exercise.name}`}>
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
        <div ref={panel} role="group" aria-label={`Edit ${exercise.name}`}>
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
