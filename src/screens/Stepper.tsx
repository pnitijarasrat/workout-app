type StepperProps = {
  value: number
  unit: string
  less: string
  more: string
  /** Shows the value without the buttons. */
  fixed?: boolean
  onStep: (step: 1 | -1) => void
}

export function Stepper({ value, unit, less, more, fixed = false, onStep }: StepperProps) {
  return (
    <div className="stepper">
      {!fixed && (
        <button type="button" aria-label={less} onClick={() => onStep(-1)}>
          −
        </button>
      )}
      <span className="value">
        {value} <small>{unit}</small>
      </span>
      {!fixed && (
        <button type="button" aria-label={more} onClick={() => onStep(1)}>
          +
        </button>
      )}
    </div>
  )
}
