import { type Answer, type Exercise, type ExerciseId, type Prompt, stallTimes } from '../rules'

type PromptNoteProps = {
  exercise: Exercise
  prompt: Prompt
  onAnswer: (answer: Answer) => void
  /** Opens the list of swaps. */
  onChooseSwap: () => void
  onSwap: (id: ExerciseId) => void
}

/** The choices for an exercise that stopped progressing or outgrew the dumbbells. */
export function PromptNote({ exercise, prompt, onAnswer, onChooseSwap, onSwap }: PromptNoteProps) {
  return (
    <div className="prompt" role="group" aria-label={`Choices for ${exercise.name}`}>
      {prompt.kind === 'stall' ? (
        <>
          <p>No change in {stallTimes} workouts. Eating and sleeping enough?</p>
          <div className="prompt-buttons">
            <button type="button" className="setting-button" onClick={() => onAnswer('keep going')}>
              Keep going
            </button>
            {prompt.lighterKg !== null && (
              <button type="button" className="setting-button" onClick={() => onAnswer('lighter')}>
                Go to {prompt.lighterKg} kg
              </button>
            )}
            <button type="button" className="setting-button" onClick={onChooseSwap}>
              Swap
            </button>
          </div>
        </>
      ) : (
        <>
          <p>You've outgrown this one. A harder swap: {prompt.swap.name}.</p>
          <div className="prompt-buttons">
            <button type="button" className="setting-button" onClick={() => onSwap(prompt.swap.id)}>
              Swap
            </button>
            <button type="button" className="setting-button" onClick={() => onAnswer('keep going')}>
              No thanks
            </button>
          </div>
        </>
      )}
    </div>
  )
}
