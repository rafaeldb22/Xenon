import { useEffect, useState } from 'react'
import { Activity, Droplets, Footprints, Minus, Moon, Plus } from 'lucide-react'
import { adjacentDay, minDay } from '../agenda/time'
import { adjustWater, defaultPreferences, emptyDay, readHealth, saveHealthDay, savePreferences } from './storage'
import type { HealthWindow, Preferences } from './storage'

const number = new Intl.NumberFormat('es-ES')
const date = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const dateLabel = (day: string) => date.format(new Date(day + 'T00:00Z'))
const duration = (minutes: number) => `${Math.floor(minutes / 60)} h ${minutes % 60} min`

export function Health({ today, full = false }: { today: string; full?: boolean }) {
  const [picked, setPicked] = useState('')
  const day = picked || today
  const first = [minDay, adjacentDay(day, -13)].sort()[1]
  const [result, setResult] = useState<{ day: string; values: HealthWindow }>()
  const data = result?.day === day ? result.values : undefined
  const [editor, setEditor] = useState<'entry' | 'preferences'>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [revision, retry] = useState(0)

  useEffect(() => {
    let active = true
    readHealth(first, day).then(values => { if (active) setResult({ day, values }) }).catch(() => {
      if (active) setError('No se pudo cargar el registro de salud.')
    })
    return () => { active = false }
  }, [first, day, revision])

  async function mutate(action: () => Promise<void>, message?: string) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await action()
      setEditor(undefined)
      if (message) setStatus(message)
      try {
        setResult({ day, values: await readHealth(first, day) })
      } catch {
        setResult(undefined)
        setError('El cambio se guardó, pero no se pudo volver a cargar el registro.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'No se pudo guardar el registro.')
    } finally {
      setBusy(false)
    }
  }

  const preferences = data?.preferences ?? defaultPreferences
  const current = data?.days.find(item => item.day === day) ?? emptyDay(day)
  const glass = preferences.glassMl
  const locked = !data || busy || !!editor

  function open(next: 'entry' | 'preferences') {
    setEditor(next)
    setError('')
    setStatus('')
  }

  return (
    <section className="card widget health" aria-label={full ? 'Registro de salud' : 'Tu día en números'}>
      <div className="agenda-heading">
        <h2><Activity size={16} aria-hidden="true" />{full ? 'Registro de salud' : 'Tu día en números'}</h2>
        {full ? <label className="priority-history">Fecha del registro<input type="date" min={minDay} max={today} value={day} disabled={busy || !!editor} onChange={event => {
          const value = event.target.value
          if (value >= minDay && value <= today && event.target.validity.valid) {
            setPicked(value === today ? '' : value)
            setError('')
            setStatus('')
          }
        }} /></label> : <a className="finance-link" href="#salud">Abrir Salud</a>}
      </div>
      {error && <p className="alert" role="alert">{error} {!data && <button className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button>}</p>}
      {status && <p className="notice" role="status">{status}</p>}
      {!data && !error && <p role="status">Cargando registro…</p>}
      {data && (
        <>
          <dl className="finance-summary health-summary">
            <div><dt><Moon size={14} /> Sueño</dt><dd>{current.sleepMinutes === null ? 'Sin registro' : duration(current.sleepMinutes)}</dd>{preferences.sleepGoalMinutes !== null && <small>Objetivo: {duration(preferences.sleepGoalMinutes)}</small>}</div>
            <div><dt><Footprints size={14} /> Pasos</dt><dd>{current.steps === null ? 'Sin registro' : number.format(current.steps)}</dd>{preferences.stepsGoal !== null && <small>Objetivo: {number.format(preferences.stepsGoal)}</small>}</div>
            <div><dt><Droplets size={14} /> Agua</dt><dd>{current.waterMl === null ? 'Sin registro' : number.format(current.waterMl) + ' ml'}</dd>{preferences.waterGoalMl !== null && <small>Objetivo: {number.format(preferences.waterGoalMl)} ml</small>}</div>
          </dl>
          <div className="health-actions">
            <button type="button" className="secondary add-event" disabled={locked || (current.waterMl ?? 0) < glass} onClick={() => void mutate(() => adjustWater(day, -glass))}><Minus size={15} aria-hidden="true" /> Quitar vaso</button>
            <button type="button" className="secondary add-event" disabled={locked || (current.waterMl ?? 0) + glass > 30000} onClick={() => void mutate(() => adjustWater(day, glass))}><Plus size={15} aria-hidden="true" /> Añadir vaso ({glass} ml)</button>
            {full && <button type="button" className="secondary" disabled={locked} onClick={() => open('preferences')}>Objetivos y vaso</button>}
            <button type="button" className="primary" disabled={locked} onClick={() => open('entry')}>Editar registro</button>
          </div>
          {editor === 'entry' && (
            <HealthForm busy={busy} title="Guardar registro" cancel={() => { setEditor(undefined); setError('') }} submit={fields => {
              void mutate(async () => saveHealthDay({
                day, sleepMinutes: numeric(fields, 'sleep'), steps: numeric(fields, 'steps'), waterMl: numeric(fields, 'water'),
              }), 'Registro guardado.')
            }}>
              <Metric label="Sueño en minutos" name="sleep" max={1440} initial={current.sleepMinutes} />
              <Metric label="Pasos registrados" name="steps" max={200000} initial={current.steps} />
              <Metric label="Agua en mililitros" name="water" max={30000} initial={current.waterMl} />
            </HealthForm>
          )}
          {editor === 'preferences' && (
            <HealthForm busy={busy} title="Guardar preferencias de salud" cancel={() => { setEditor(undefined); setError('') }} submit={fields => {
              void mutate(async () => savePreferences({
                glassMl: numeric(fields, 'glass') ?? defaultPreferences.glassMl,
                sleepGoalMinutes: numeric(fields, 'sleep'), stepsGoal: numeric(fields, 'steps'), waterGoalMl: numeric(fields, 'water'),
              }), 'Preferencias guardadas.')
            }}>
              <Metric label="Tamaño del vaso en mililitros" name="glass" min={1} max={2000} initial={glass} required />
              <GoalFields preferences={preferences} />
            </HealthForm>
          )}
          <SleepHistory first={first} day={day} data={data} />
        </>
      )}
    </section>
  )
}

function numeric(fields: FormData, name: string) {
  const value = String(fields.get(name) ?? '').trim()
  return value ? Number(value) : null
}

function Metric({ label, name, initial, min = 0, max, required = false }: {
  label: string; name: string; initial: number | null; min?: number; max: number; required?: boolean
}) {
  return <label>{label}<input type="number" step={1} name={name} defaultValue={initial ?? ''} min={min} max={max} required={required} /></label>
}

function HealthForm({ children, busy, title, submit, cancel }: {
  children: React.ReactNode; busy: boolean; title: string; submit: (fields: FormData) => void; cancel: () => void
}) {
  return (
    <form className="habit-editor goal-editor" onSubmit={event => {
      event.preventDefault()
      submit(new FormData(event.currentTarget))
    }}>
      <p>Los campos vacíos quedan sin registrar.</p>
      <fieldset className="fields finance-mapping" disabled={busy}>{children}</fieldset>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button type="submit" className="primary" disabled={busy}>{title}</button>
      </div>
    </form>
  )
}

function GoalFields({ preferences }: { preferences: Preferences }) {
  return <><Metric label="Objetivo de sueño en minutos" name="sleep" min={1} max={1440} initial={preferences.sleepGoalMinutes} />
    <Metric label="Objetivo de pasos" name="steps" min={1} max={200000} initial={preferences.stepsGoal} />
    <Metric label="Objetivo de agua en mililitros" name="water" min={1} max={30000} initial={preferences.waterGoalMl} /></>
}

function SleepHistory({ first, day, data }: { first: string; day: string; data: HealthWindow }) {
  const nights = new Map(data.days.filter(item => item.sleepMinutes !== null).map(item => [item.day, item.sleepMinutes!]))
  if (!nights.size) return <p>Sin registros de sueño en este periodo.</p>
  const average = Math.round([...nights.values()].reduce((sum, value) => sum + value, 0) / nights.size)
  const maximum = Math.max(60, data.preferences?.sleepGoalMinutes ?? 0, ...nights.values())
  const dates: string[] = []
  for (let cursor = first; cursor <= day; cursor = adjacentDay(cursor, 1)) dates.push(cursor)
  return (
    <figure className="sleep-history">
      <figcaption>Sueño · {dateLabel(first)} a {dateLabel(day)} <small>Media en {nights.size} {nights.size === 1 ? 'noche' : 'noches'}: {duration(average)}</small></figcaption>
      <ul aria-label="Historial de sueño">
        {dates.map(date => {
          const minutes = nights.get(date)
          return <li key={date} title={`${dateLabel(date)} · ${minutes === undefined ? 'Sin registro' : duration(minutes)}`}>
            <span className="sleep-column" aria-hidden="true">{minutes === undefined ? null : <span style={{ height: Math.max(4, minutes / maximum * 100) + '%' }} />}</span>
            <small>{date.slice(8)}</small>
            <span className="sleep-visually-hidden">{dateLabel(date)}: {minutes === undefined ? 'Sin registro' : duration(minutes)}</span>
          </li>
        })}
      </ul>
    </figure>
  )
}
