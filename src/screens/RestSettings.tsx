import type { Settings } from '../rules'
import { Stepper } from './Stepper'

export type RestSettingsProps = {
  settings: Settings
  onChangeLength: (step: 1 | -1) => void
  onSetBeep: (beep: boolean) => void
}

/** The rest length and beep, as on the rest bar and in settings. */
export function RestSettings({ settings, onChangeLength, onSetBeep }: RestSettingsProps) {
  return (
    <>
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
    </>
  )
}
