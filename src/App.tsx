import { useState } from 'react'
import {
  addReminder,
  addRest,
  addWeighIn,
  type Answer,
  answerPrompt,
  type Change,
  changeReps,
  changeRestLength,
  changeWeight,
  type ChecklistRow,
  checklistToShow,
  type Correction,
  correctSet,
  correctWeighIn,
  deleteReminder,
  deleteWeighIn,
  type Drafts,
  type Edit,
  editableReminders,
  editExercise,
  editReminder,
  endRest,
  type ExerciseId,
  type ExerciseToShow,
  finishWorkout,
  historyToShow,
  keepAllGoing,
  keepLogged,
  logSet,
  nextExercise,
  openingTab,
  restToShow,
  type SavedData,
  type SavedSet,
  seeTimeZone,
  setBeep,
  type SetToShow,
  swapExercise,
  type Tab,
  tabs,
  toggleRow,
  unlogSet,
  type WorkoutKey,
  workoutBefore,
  workoutToShow,
} from './rules'
import type { WeighInActions } from './screens/BodyWeight'
import { ChecklistScreen, type OpenReminder } from './screens/ChecklistScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { RestBar } from './screens/RestBar'
import { WorkoutScreen } from './screens/WorkoutScreen'
import { prepareSound } from './sound'
import { useNow } from './useNow'
import { useRestBeep } from './useRestBeep'
import { useSavedData } from './useSavedData'
import { useScreenOn } from './useScreenOn'
import { useTimeZoneRecord } from './useTimeZoneRecord'

const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function App() {
  const { saved, openFailed, open, saveFailed, act, record } = useSavedData()

  if (openFailed) {
    return (
      <div className="app problem">
        <p>Couldn't open your data.</p>
        <button type="button" className="action" onClick={open}>
          Try again
        </button>
      </div>
    )
  }
  return saved && <Tabs saved={saved} saveFailed={saveFailed} act={act} record={record} />
}

type TabsProps = { saved: SavedData } & Pick<ReturnType<typeof useSavedData>, 'saveFailed' | 'act' | 'record'>

function Tabs({ saved, saveFailed, act, record }: TabsProps) {
  const now = useNow(saved.rest && saved.rest.endsAt > Date.now() ? 250 : 10_000)
  const [tab, setTab] = useState<Tab>(() => openingTab(saved, now, localTimeZone()))
  /** History covers either tab, until a tab is tapped. */
  const [historyOpen, setHistoryOpen] = useState(false)
  // Kept here so they survive a visit to the other tab.
  const [openId, setOpenId] = useState<ExerciseId | null>(null)
  const [scrollRequest, setScrollRequest] = useState(0)
  const [drafts, setDrafts] = useState<Drafts>({})
  const [leftId, setLeftId] = useState<string | null>(null)
  const [openReminder, setOpenReminder] = useState<OpenReminder | null>(null)
  const [savingReminder, setSavingReminder] = useState(false)

  const workout = workoutToShow(saved, now, localTimeZone(), drafts, leftId)
  const checklist = checklistToShow(saved, now, localTimeZone())
  useTimeZoneRecord(checklist.day, localTimeZone(), () => {
    const time = new Date()
    const timeZone = localTimeZone()
    // Not shown if it fails, as it is nothing the user did. The next return tries again.
    void record((data) => seeTimeZone(data, time, timeZone))
  })
  const rest = restToShow(saved, workout, now)
  useRestBeep(rest && saved.rest, saved.settings.beep)
  useScreenOn(workout.status === 'in progress')

  const [shownKey, setShownKey] = useState<WorkoutKey>(workout.key)
  if (workout.key !== shownKey) {
    setShownKey(workout.key)
    setOpenId(null)
    setDrafts({})
  }

  async function toggleSet(item: ExerciseToShow, set: SetToShow) {
    const { id } = item.exercise
    if (set.logged) {
      // If this is the workout's only set, stay here rather than return to an ended workout.
      const newLeftId = workoutBefore(saved, workout.id)
      setLeftId(newLeftId)
      const after = await act((data) => unlogSet(data, workout, id, set.number))
      if (after) {
        setDrafts((current) => keepLogged(current, item, set))
        followPlace(after, item, newLeftId)
      }
      return
    }
    prepareSound()
    const time = new Date()
    const after = await act((data) => logSet(data, workout, id, set.number, time, localTimeZone()))
    if (after) setOpenId(nextExercise(workoutToShow(after, now, localTimeZone(), {}, leftId), id) ?? id)
  }

  /** Keeps an exercise's place open, whichever exercise is there now. */
  function followPlace(after: SavedData, { exercise, place }: ExerciseToShow, left = leftId) {
    const items = workoutToShow(after, new Date(), localTimeZone(), {}, left).supersets.flat()
    const id = items.find((item) => item.place.originalId === place.originalId)?.exercise.id
    if (id) setOpenId((current) => (current === exercise.id ? id : current))
  }

  async function changePlan(item: ExerciseToShow, action: (data: SavedData) => Change) {
    const after = await act(action)
    if (after) followPlace(after, item)
    return after !== null
  }

  async function answer(item: ExerciseToShow, choice: Answer) {
    const after = await act(() => answerPrompt(item, choice))
    // Numbers set by hand before the choice would hide the lighter weight.
    if (after && choice === 'lighter') setDrafts((current) => ({ ...current, [item.exercise.id]: {} }))
  }

  async function correct(set: SavedSet, correction: Correction) {
    const after = await act((data) => correctSet(data, set, correction))
    // Numbers set by hand before the correction would hide the new targets.
    if (after) setDrafts((current) => ({ ...current, [set.exerciseId]: {} }))
    return after !== null
  }

  const weighInActions: WeighInActions = {
    onAdd: async (weight) => {
      const time = new Date()
      return (await act(() => addWeighIn(weight, time, localTimeZone()))) !== null
    },
    onCorrect: async (day, weight) => (await act((data) => correctWeighIn(data, day, weight))) !== null,
    onDelete: async (day) => (await act(() => deleteWeighIn(day))) !== null,
  }

  async function changeReminder(action: (data: SavedData, time: Date, timeZone: string) => Change) {
    // Read at the tap, as the save can wait for others.
    const time = new Date()
    const timeZone = localTimeZone()
    setSavingReminder(true)
    const after = await act((data) => action(data, time, timeZone))
    setSavingReminder(false)
    if (after) setOpenReminder(null)
  }

  const saveReminder = ({ id, draft }: OpenReminder) =>
    changeReminder((data, time, timeZone) =>
      id === null ? addReminder(draft, time, timeZone) : editReminder(data, id, draft, time, timeZone),
    )

  function toggleReminder(row: ChecklistRow) {
    const time = new Date()
    void act(() => toggleRow(checklist, row, time, localTimeZone()))
  }

  function showTab(name: Tab) {
    setTab(name)
    setHistoryOpen(false)
  }

  function goTo(id: ExerciseId) {
    showTab('Workout')
    setOpenId(id)
    setScrollRequest((count) => count + 1)
  }

  return (
    <div className="app">
      <main key={historyOpen ? 'History' : tab}>
        {!historyOpen && (
          <button type="button" className="history-button" aria-label="History" onClick={() => setHistoryOpen(true)}>
            <HistoryIcon />
          </button>
        )}
        {historyOpen ? (
          <HistoryScreen
            history={historyToShow(saved, now, localTimeZone())}
            onCorrect={correct}
            weighInActions={weighInActions}
            onClose={() => setHistoryOpen(false)}
          />
        ) : tab === 'Workout' ? (
          <WorkoutScreen
            workout={workout}
            openId={openId}
            scrollRequest={scrollRequest}
            onOpen={setOpenId}
            onChangeWeight={(...change) => setDrafts((current) => changeWeight(current, ...change))}
            onChangeReps={(...change) => setDrafts((current) => changeReps(current, ...change))}
            onToggleSet={toggleSet}
            onSwap={(item, id) => changePlan(item, (data) => swapExercise(data, item, id, new Date()))}
            onEdit={(item, edit: Edit) => changePlan(item, (data) => editExercise(data, item, edit, new Date()))}
            onAnswer={answer}
            onKeepAllGoing={() => act(() => keepAllGoing(workout))}
            onFinish={() => act((data) => finishWorkout(data, workout, new Date()))}
            onNext={() => setLeftId(workout.id)}
          />
        ) : (
          <ChecklistScreen
            checklist={checklist}
            onToggle={toggleReminder}
            reminders={editableReminders(saved, now, localTimeZone())}
            open={openReminder}
            onOpen={setOpenReminder}
            saving={savingReminder}
            onSave={saveReminder}
            onDelete={(id) => changeReminder((data, time, timeZone) => deleteReminder(data, id, time, timeZone))}
          />
        )}
      </main>
      {saveFailed && (
        <p className="save-failed" role="alert">
          Couldn't save. Try again.
        </p>
      )}
      {rest && (
        <RestBar
          rest={rest}
          settings={saved.settings}
          onAdd={() => act((data) => addRest(data, new Date()))}
          onEnd={() => act(endRest)}
          onGoTo={goTo}
          onChangeLength={(step) => act((data) => changeRestLength(data, step))}
          onSetBeep={(beep) => {
            prepareSound()
            void act((data) => setBeep(data, beep))
          }}
        />
      )}
      <nav>
        {tabs.map((name) => {
          const due = name === 'Checklist' ? checklist.dueCount : 0
          return (
            <button
              key={name}
              type="button"
              aria-current={name === tab && !historyOpen ? 'page' : undefined}
              aria-label={due > 0 ? `${name}, ${due} due` : undefined}
              onClick={() => showTab(name)}
            >
              {name}
              {due > 0 && <span className="count">{due}</span>}
            </button>
          )
        })}
      </nav>
    </div>
  )
}

/** A clock with an arrow running back around it. */
function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4v5h5M4.6 9A8.5 8.5 0 1 1 3.5 13M12 8v4.5l3 2" />
    </svg>
  )
}
