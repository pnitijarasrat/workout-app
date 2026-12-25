import type { SetPart } from '../rules'
import { Stepper } from './Stepper'

type SetSteppersProps = {
  /** Null for a bodyweight exercise, which leaves the weight's column empty. */
  weightKg: number | null
  reps: number
  /** Shows the values without the buttons. */
  fixed: boolean
  onStep: (part: SetPart, step: 1 | -1) => void
}

/** The weight and reps of one set, as two columns of its row. */
export function SetSteppers({ weightKg, reps, fixed, onStep }: SetSteppersProps) {
  return (
    <>
      {weightKg === null ? (
        <span />
      ) : (
        <Stepper
          value={weightKg}
          unit="kg"
          less="Less weight"
          more="More weight"
          fixed={fixed}
          onStep={(step) => onStep('weight', step)}
        />
      )}
      <Stepper
        value={reps}
        unit="reps"
        less="Fewer reps"
        more="More reps"
        fixed={fixed}
        onStep={(step) => onStep('reps', step)}
      />
    </>
  )
}
