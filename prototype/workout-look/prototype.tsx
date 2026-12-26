// PROTOTYPE, throwaway. Three looks for the Workout screen, switched with ?variant=A|B|C.
// Question: which is easiest to read, and does opening an exercise feel smooth without jumping?
// Everything is in memory: nothing is saved, and reloading starts again.
import { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { erasedData, type ExerciseToShow, workoutToShow } from '../../src/rules'
import '../../src/styles.css'
import './prototype.css'

const variants = { A: 'Superset cards', B: 'Flat list, strong lines', C: 'Card per exercise' }
type Variant = keyof typeof variants
const keys = Object.keys(variants) as Variant[]

const workout = workoutToShow(erasedData, new Date(), 'UTC', {}, null)
const items = workout.supersets.flat()
type SetState = { kg: number | null; reps: number; done: boolean }
const startSets = () =>
  Object.fromEntries(
    items.map(({ exercise, sets }) => [
      exercise.id,
      sets.map((set): SetState => ({ kg: set.weightKg, reps: set.reps, done: false })),
    ]),
  ) as Record<string, SetState[]>

const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220
/** Room kept clear at the bottom for the rest bar, so its arrival never moves the list. */
const restBarHeight = 64
const ease = (t: number) => 1 - (1 - t) ** 3

/**
 * Opens one panel while closing the others, in one movement. The opened row stays where it is on
 * screen, unless its panel would not fit, when it glides just far enough.
 */
function useAccordion(openId: string | null) {
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const lastOpen = useRef<string | null>(null)

  useLayoutEffect(() => {
    const scroller = main.current!
    const panels = [...scroller.querySelectorAll<HTMLElement>('.p-panel')]
    if (first.current) {
      first.current = false
      return
    }
    // Follow the opened row, or the one that has just closed.
    const followed = panels.find(({ dataset }) => dataset.id === (openId ?? lastOpen.current))
    lastOpen.current = openId
    if (!followed) return
    const row = followed.parentElement!
    const topOf = () => row.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    const from = panels.map((panel) => panel.offsetHeight)
    const to = panels.map((panel) => (panel.dataset.id === openId ? panel.scrollHeight : 0))
    const startTop = topOf()

    const rowHeight = row.offsetHeight - followed.offsetHeight + to[panels.indexOf(followed)]!
    const lowest = scroller.clientHeight - restBarHeight - 12 - rowHeight
    const endTop = Math.max(8, Math.min(startTop, lowest))

    let frame = 0
    const began = performance.now()
    const step = (now: number) => {
      const t = duration ? Math.min(1, Math.max(0, (now - began) / duration)) : 1
      const e = ease(t)
      panels.forEach((panel, i) => {
        panel.style.height = `${from[i]! + (to[i]! - from[i]!) * e}px`
      })
      scroller.scrollTop += topOf() - (startTop + (endTop - startTop) * e)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    step(began)
    return () => cancelAnimationFrame(frame)
  }, [openId])

  return main
}

function Prototype() {
  const [variant, setVariant] = useState<Variant>(() => {
    const asked = new URLSearchParams(location.search).get('variant') as Variant
    return keys.includes(asked) ? asked : 'A'
  })
  const [sets, setSets] = useState(startSets)
  const [openId, setOpenId] = useState<string | null>(null)
  const [resting, setResting] = useState(false)
  const [howTo, setHowTo] = useState(false)
  const main = useAccordion(openId)

  function cycle(by: number) {
    const next = keys[(keys.indexOf(variant) + by + keys.length) % keys.length]!
    history.replaceState(null, '', `?variant=${next}`)
    setVariant(next)
  }

  function change(id: string, index: number, part: Partial<SetState>) {
    const after = { ...sets, [id]: sets[id]!.map((set, i) => (i === index ? { ...set, ...part } : set)) }
    setSets(after)
    if (part.done === undefined) return
    setResting(part.done)
    if (!part.done) return
    // As in the app: alternate within the superset, then move on to the next one.
    const left = (item: ExerciseToShow) => after[item.exercise.id]!.filter(({ done }) => !done).length
    const pair = workout.supersets.find((s) => s.some(({ exercise }) => exercise.id === id))!
    const next = [...pair].sort((a, b) => left(b) - left(a)).find((i) => left(i) > 0) ?? items.find((i) => left(i) > 0)
    setOpenId(next?.exercise.id ?? id)
  }

  return (
    <div className={`app proto v${variant}`}>
      <main ref={main}>
        <header>
          <h1>{workout.name}</h1>
          <p>{workout.description}</p>
        </header>
        <div className="p-how">
          <button type="button" aria-expanded={howTo} onClick={() => setHowTo(!howTo)}>
            How to train <Chevron />
          </button>
          <div className={howTo ? 'p-fold open' : 'p-fold'} inert={!howTo}>
            <div>
              <p>Warm-up: {workout.warmUp}</p>
              <p>{workout.effortCue}</p>
            </div>
          </div>
        </div>
        {workout.supersets.map((superset, index) => (
          <section key={index}>
            <h2>Superset {index + 1}</h2>
            <div className="p-group">
              {superset.map((item) => {
                const { id, name, cue } = item.exercise
                const open = id === openId
                const own = sets[id]!
                const done = own.filter((set) => set.done).length
                const { min, max } = item.edit.repRange
                const kg = own[0]!.kg
                const weight = kg === null ? 'bodyweight' : `${kg} kg`
                return (
                  <div className={`p-row${open ? ' open' : ''}${done === own.length ? ' done' : ''}`} key={id}>
                    <button type="button" className="p-head" aria-expanded={open} onClick={() => setOpenId(open ? null : id)}>
                      <span className="p-name">{name}</span>
                      <span className="p-sum">
                        {variant === 'B' ? `${own.length} × ${min}-${max}, ${weight}` : `${own.length} sets · ${min}-${max} reps · ${weight}`}
                      </span>
                      <span className="p-dots" aria-label={`${done} of ${own.length} sets done`}>
                        {own.map((set, i) => <i key={i} className={set.done ? 'on' : ''} />)}
                      </span>
                      <Chevron />
                    </button>
                    <div className="p-panel" data-id={id} inert={!open}>
                      <div className="p-inner">
                        <p className="p-reason">{item.reason}</p>
                        <p className="p-cue">{cue}</p>
                        <ol>
                          {own.map((set, i) => (
                            <li key={i} className={set.done ? 'on' : ''}>
                              <span className="p-num">{i + 1}</span>
                              {set.kg === null ? <span className="p-body">bodyweight</span> : (
                                <Step value={set.kg} unit="kg" fixed={set.done} onStep={(by) => change(id, i, { kg: Math.min(24, Math.max(2, set.kg! + by * 2)) })} />
                              )}
                              <Step value={set.reps} unit="reps" fixed={set.done} onStep={(by) => change(id, i, { reps: Math.max(1, set.reps + by) })} />
                              <button type="button" className="tick" role="checkbox" aria-checked={set.done} aria-label={`Set ${i + 1}`} onClick={() => change(id, i, { done: !set.done })}>
                                <span>{set.done && '✓'}</span>
                              </button>
                            </li>
                          ))}
                        </ol>
                        <div className="p-tools"><button type="button">Swap</button><button type="button">Edit</button></div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        <div style={{ height: restBarHeight + 16 }} />
      </main>
      <div className="p-bottom">
        <div className={resting ? 'p-rest on' : 'p-rest'} inert={!resting}>
          <b>1:00</b> <span>rest</span>
          <button type="button">+30 s</button>
          <button type="button" onClick={() => setResting(false)}>Skip</button>
        </div>
        <nav>
          <button type="button" aria-current="page">Workout</button>
          <button type="button">Checklist</button>
        </nav>
      </div>
      <div className="p-switch">
        <button type="button" aria-label="Previous look" onClick={() => cycle(-1)}>←</button>
        <span>{variant}: {variants[variant]}</span>
        <button type="button" aria-label="Next look" onClick={() => cycle(1)}>→</button>
      </div>
    </div>
  )
}

type StepProps = { value: number; unit: string; fixed: boolean; onStep: (by: 1 | -1) => void }
const Step = ({ value, unit, fixed, onStep }: StepProps) => (
  <span className="p-step">
    <button type="button" disabled={fixed} aria-label={`Less ${unit}`} onClick={() => onStep(-1)}>−</button>
    <span><b>{value}</b> <small>{unit}</small></span>
    <button type="button" disabled={fixed} aria-label={`More ${unit}`} onClick={() => onStep(1)}>+</button>
  </span>
)

const Chevron = () => (
  <svg className="p-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
)

createRoot(document.getElementById('root')!).render(<Prototype />)
