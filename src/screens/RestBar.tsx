import { useState } from 'react'
import type { ExerciseId, RestToShow, Settings } from '../rules'
import { Stepper } from './Stepper'

type RestBarProps = {
  rest: RestToShow
  settings: Settings
  onAdd: () => void
  /** Skips the rest, or dismisses "Rest done". */
  onEnd: () => void
  onGoTo: (id: ExerciseId) => void
  onChangeLength: (step: 1 | -1) => void
  onSetBeep: (beep: boolean) => void
}

export function RestBar({ rest, settings, onAdd, onEnd, onGoTo, onChangeLength, onSetBeep }: RestBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false)

  return (
    <section className="rest" aria-label="Rest">
      {settingsOpen && (
        <div className="rest-settings">
          <div className="setting">
            <span>Usual rest</span>
            <Stepper
              value={settings.restSeconds}
              unit="s"
              less="Shorter rest"
              more="Longer rest"
              onStep={onChangeLength}
            />
          </div>
          <div className="setting">
            <span>Beep</span>
            <button
              type="button"
              className="setting-button"
              role="switch"
              aria-checked={settings.beep}
              aria-label="Beep"
              onClick={() => onSetBeep(!settings.beep)}
            >
              {settings.beep ? 'On' : 'Off'}
            </button>
          </div>
          <div className="setting">
            <small>A new length starts from the next rest.</small>
            <button type="button" className="setting-button" onClick={() => setSettingsOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
      <div className="rest-bar">
        {rest.status === 'resting' ? (
          <>
            <button
              type="button"
              className="main"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen(!settingsOpen)}
            >
              <span className="time">{formatTime(rest.secondsLeft)}</span> <small>rest</small>
            </button>
            <button type="button" onClick={onAdd}>
              +30 s
            </button>
            <button type="button" onClick={onEnd}>
              Skip
            </button>
          </>
        ) : (
          <>
            <button type="button" className="main" onClick={() => onGoTo(rest.next.id)}>
              <span className="done">Rest done</span>{' '}
              <small>
                Next: {rest.next.name}, set {rest.next.set}
              </small>
            </button>
            <button type="button" onClick={onEnd}>
              Dismiss
            </button>
          </>
        )}
      </div>
    </section>
  )
}

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
