import { useState } from 'react'
import {
  addReminder,
  addRest,
  addWeighIn,
  type Answer,
  answerPrompt,
  type Backup,
  backupNudge,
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
  erasedData,
  type ExerciseId,
  type ExerciseToShow,
  finishFirstRun,
  finishWorkout,
  hideNudge,
  historyToShow,
  keepAllGoing,
  keepLogged,
  logSet,
  makeBackup,
  nextExercise,
  nextWorkoutToShow,
  openingTab,
  recordExport,
  restoreBackup,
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
  toggleTrainingDay,
  unlogSet,
  type WorkoutKey,
  workoutBefore,
  workoutToShow,
} from './rules'
import type { WeighInActions } from './screens/BodyWeight'
import { ChecklistScreen, type OpenReminder } from './screens/ChecklistScreen'
import { FirstRunScreen } from './screens/FirstRunScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { ImportBackup } from './screens/ImportBackup'
import { InstallScreen } from './screens/InstallScreen'
import { RestBar } from './screens/RestBar'
import { SettingsScreen } from './screens/SettingsScreen'
import { WorkoutScreen } from './screens/WorkoutScreen'
import { isInstalled } from './isInstalled'
import { shareJson } from './shareFile'
import { prepareSound } from './sound'
import { useAppUpdate } from './useAppUpdate'
import { useNow } from './useNow'
import { useRestBeep } from './useRestBeep'
import { useSavedData } from './useSavedData'
import { useScreenOn } from './useScreenOn'
import { useTimeZoneRecord } from './useTimeZoneRecord'

const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function App() {
  // The dev server is only ever opened in a browser, so it goes straight to the app.
  return isInstalled() || import.meta.env.DEV ? <InstalledApp /> : <InstallScreen />
}

function InstalledApp() {
  const { saved, openFailed, open, replacements, replace, ...actions } = useSavedData()
  const update = useAppUpdate()
  const importBackup = (backup: Backup) => replace((onPhone) => restoreBackup(backup, onPhone))

  if (openFailed) {
    return (
      <div className="app problem">
        <p>Couldn't open your data.</p>
        <button type="button" className="action" onClick={open}>
          Try again
        </button>
        <ImportBackup onPhone={null} timeZone={localTimeZone()} onImport={importBackup} />
        {update.ready && <UpdateReady onUpdate={update.apply} />}
      </div>
    )
  }
  if (saved && !saved.firstRunDone) {
    return (
      <div className="app">
        <FirstRunScreen
          saved={saved}
          timeZone={localTimeZone()}
          onToggleTrainingDay={(day) => actions.act((data) => toggleTrainingDay(data, day))}
          onStart={() => actions.act(finishFirstRun)}
          onImport={importBackup}
        />
        {update.ready && <UpdateReady onUpdate={update.apply} />}
        {actions.saveFailed && <SaveFailed />}
      </div>
    )
  }
  return (
    saved && (
      // Starts again on replaced data, as what was open or half filled in was about the old.
      <Tabs
        key={replacements}
        saved={saved}
        onImport={importBackup}
        onErase={() => replace(() => erasedData)}
        update={update}
        {...actions}
      />
    )
  )
}

type TabsProps = {
  saved: SavedData
  /** Each resolves to whether it was saved. */
  onImport: (backup: Backup) => Promise<boolean>
  onErase: () => Promise<boolean>
  update: ReturnType<typeof useAppUpdate>
} & Pick<ReturnType<typeof useSavedData>, 'saveFailed' | 'storageGranted' | 'act' | 'record'>

function Tabs({ saved, onImport, onErase, update, saveFailed, storageGranted, act, record }: TabsProps) {
  const now = useNow(saved.rest && saved.rest.endsAt > Date.now() ? 250 : 10_000)
  const [tab, setTab] = useState<Tab>(() => openingTab(saved, now, localTimeZone()))
  /** Covers either tab, until a tab is tapped. */
  const [cover, setCover] = useState<'History' | 'Settings' | null>(null)
  // Kept here so they survive a visit to the other tab.
  const [openId, setOpenId] = useState<ExerciseId | null>(null)
  const [scrollRequest, setScrollRequest] = useState(0)
  const [drafts, setDrafts] = useState<Drafts>({})
  const [leftId, setLeftId] = useState<string | null>(null)
  const [openReminder, setOpenReminder] = useState<OpenReminder | null>(null)
  const [savingReminder, setSavingReminder] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportFailed, setExportFailed] = useState(false)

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

  async function exportBackup() {
    if (exporting) return
    const time = new Date()
    setExportFailed(false)
    setExporting(true)
    try {
      // If only noting the export fails, the file is still safe, and at worst the nudge comes early.
      if (await shareJson(makeBackup(saved, time, localTimeZone()))) await record(() => recordExport(time))
    } catch {
      setExportFailed(true)
    }
    setExporting(false)
  }

  function showTab(name: Tab) {
    setTab(name)
    setCover(null)
  }

  function goTo(id: ExerciseId) {
    showTab('Workout')
    setOpenId(id)
    setScrollRequest((count) => count + 1)
  }

  const restSettings = {
    settings: saved.settings,
    onChangeLength: (step: 1 | -1) => void act((data) => changeRestLength(data, step)),
    onSetBeep: (beep: boolean) => {
      prepareSound()
      void act((data) => setBeep(data, beep))
    },
  }

  return (
    <div className="app">
      <main key={cover ?? tab}>
        {!cover && (
          <div className="cover-buttons">
            <button type="button" aria-label="History" onClick={() => setCover('History')}>
              <HistoryIcon />
            </button>
            <button type="button" aria-label="Settings" onClick={() => setCover('Settings')}>
              <SettingsIcon />
            </button>
          </div>
        )}
        {cover === 'History' ? (
          <HistoryScreen
            history={historyToShow(saved, now, localTimeZone())}
            onCorrect={correct}
            weighInActions={weighInActions}
            onClose={() => setCover(null)}
          />
        ) : cover === 'Settings' ? (
          <SettingsScreen
            {...restSettings}
            onToggleTrainingDay={(day) => act((data) => toggleTrainingDay(data, day))}
            storageGranted={storageGranted}
            saved={saved}
            timeZone={localTimeZone()}
            exporting={exporting}
            onExport={exportBackup}
            onImport={onImport}
            onErase={onErase}
            onClose={() => setCover(null)}
          />
        ) : tab === 'Workout' ? (
          <WorkoutScreen
            workout={workout}
            next={nextWorkoutToShow(saved, workout, now, localTimeZone())}
            nudge={backupNudge(saved, workout, now, localTimeZone())}
            exporting={exporting}
            onExport={exportBackup}
            onHideNudge={() => act((data) => hideNudge(data, new Date()))}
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
      {update.ready && <UpdateReady onUpdate={update.apply} />}
      {saveFailed && <SaveFailed />}
      {exportFailed && (
        <p className="save-failed" role="alert">
          Couldn't export. Try again.
        </p>
      )}
      {rest && (
        <RestBar
          rest={rest}
          {...restSettings}
          onAdd={() => act((data) => addRest(data, new Date()))}
          onEnd={() => act(endRest)}
          onGoTo={goTo}
        />
      )}
      <nav>
        {tabs.map((name) => {
          const due = name === 'Checklist' ? checklist.dueCount : 0
          return (
            <button
              key={name}
              type="button"
              aria-current={name === tab && !cover ? 'page' : undefined}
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

function UpdateReady({ onUpdate }: { onUpdate: () => void }) {
  return (
    <div className="update" role="status">
      <span>Update ready</span>
      <button type="button" onClick={onUpdate}>
        Update
      </button>
    </div>
  )
}

function SaveFailed() {
  return (
    <p className="save-failed" role="alert">
      Couldn't save. Try again.
    </p>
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

/** A gear with eight teeth. */
function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 5.5V3M12 21v-2.5M5.5 12H3M21 12h-2.5M7.4 7.4 5.6 5.6M18.4 18.4l-1.8-1.8M7.4 16.6l-1.8 1.8M18.4 5.6l-1.8 1.8" />
    </svg>
  )
}
