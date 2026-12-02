import { useState } from 'react'
import { ChevronLeft, ChevronRight, Dumbbell, Plus } from 'lucide-react'
import { adjacentDay, maxDay, minDay } from '../agenda/time'
import { weekStarting } from '../habits/stats'
import { deleteWorkout, readWorkouts, saveWorkout } from './storage'
import type { Exercise, Workout } from './storage'
import { AlphaImport } from './AlphaImport'
import { useWindowRecords } from './useWindowRecords'

const date = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', dateStyle: 'medium' })
const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 })
const showDate = (day: string) => date.format(new Date(day + 'T00:00Z'))
const labels = { planned: 'Previsto', completed: 'Realizado', rest: 'Descanso' }

export function Workouts({ today, full = false }: { today: string; full?: boolean }) {
  const [picked, setPicked] = useState('')
  const week = picked || weekStarting(today)
  const end = adjacentDay(week, 6)
  const records = useWindowRecords(week < minDay ? minDay : week, end > maxDay ? maxDay : end, readWorkouts)
  const [editor, setEditor] = useState<Workout | 'new'>()
  const [deleting, setDeleting] = useState<Workout>()
  const locked = records.busy || !!editor || !!deleting
  const completed = records.rows?.filter(row => row.status === 'completed')
  const rows = full ? records.rows : records.rows?.filter(row => row.day === today)
  const dateDefault = today >= week && today <= end ? today : week < minDay ? minDay : week

  function navigate(next: string) {
    records.clear()
    setPicked(next === weekStarting(today) ? '' : next)
  }

  return (
    <section className="card widget workouts" aria-label="Entrenamiento">
      <div className="agenda-heading">
        <h2><Dumbbell size={16} aria-hidden="true" /> Entrenamiento</h2>
        {full ? <button type="button" className="secondary add-event" disabled={locked || !records.rows} onClick={() => { records.clear(); setEditor('new') }}><Plus size={16} aria-hidden="true" /> Nueva sesión</button>
          : <a className="finance-link" href="#salud">Abrir Salud</a>}
      </div>
      {full && <div className="habit-week">
        <button type="button" className="icon-button" aria-label="Semana anterior de entrenamiento" disabled={locked || week <= weekStarting(minDay)} onClick={() => navigate(adjacentDay(week, -7))}><ChevronLeft size={16} /></button>
        <span>{showDate(week)} – {showDate(end)}</span>
        <button type="button" className="icon-button" aria-label="Semana siguiente de entrenamiento" disabled={locked || end >= maxDay} onClick={() => navigate(adjacentDay(week, 7))}><ChevronRight size={16} /></button>
      </div>}
      {records.message && <p className="notice" role="status">{records.message}</p>}
      {records.error && <p className="alert" role="alert">{records.error} {!records.rows && <button className="secondary" onClick={records.retry}>Reintentar</button>}</p>}
      {completed && completed.length > 0 && <p>{completed.length} {completed.length === 1 ? 'sesión realizada' : 'sesiones realizadas'} esta semana{completed.some(row => row.minutes !== null) && ` · ${completed.reduce((sum, row) => sum + (row.minutes ?? 0), 0)} min registrados`}</p>}
      {rows?.length === 0 && <p>{full ? 'No hay registros en esta semana.' : 'Sin entrenamiento registrado para hoy.'}</p>}
      {editor && (
        <WorkoutEditor
          row={editor === 'new' ? undefined : editor}
          defaultDay={dateDefault}
          busy={records.busy}
          cancel={() => { records.clear(); setEditor(undefined) }}
          save={make => void records.mutate(async () => saveWorkout(make(), editor !== 'new'), 'Sesión guardada.', () => setEditor(undefined))}
        />
      )}
      {!!rows?.length && <ul className="wellbeing-list">
        {rows.map(row => <li key={row.id}>
          <div className="agenda-heading">
            <div><strong>{row.title}</strong><small>{showDate(row.day)} · {labels[row.status]}{row.minutes === null ? '' : ` · ${row.minutes} min`}{row.source === 'alpha-progression' ? ' · Alpha Progression' : ''}</small></div>
            {full && <div className="actions">
              <button type="button" className="secondary" disabled={locked} onClick={() => { records.clear(); setEditor(row) }} aria-label={`Editar ${row.title}`}>Editar</button>
              <button type="button" className="secondary event-delete" disabled={locked} onClick={() => { records.clear(); setDeleting(row) }} aria-label={`Borrar ${row.title}`}>Borrar…</button>
            </div>}
          </div>
          {full && row.exercises.length > 0 && <ul className="wellbeing-exercises">
            {row.exercises.map((exercise, index) => <li key={index}>{exercise.name}{[
              exercise.sets === null ? '' : `${exercise.sets} series`,
              exercise.reps === null ? '' : `${exercise.reps} repeticiones`,
              exercise.grams === null ? '' : `${decimal.format(exercise.grams / 1000)} kg`,
            ].filter(Boolean).map(part => ` · ${part}`).join('')}</li>)}
          </ul>}
        </li>)}
      </ul>}
      {full && <AlphaImport today={today} blocked={locked} onImported={records.retry} />}
      {deleting && <section className="habit-editor" aria-label="Confirmar borrado de sesión">
        <p>¿Borrar «{deleting.title}»?</p>
        <div className="actions">
          <button type="button" className="secondary" autoFocus disabled={records.busy} onClick={() => setDeleting(undefined)}>Cancelar</button>
          <button type="button" className="secondary event-delete" disabled={records.busy} onClick={() =>
            void records.mutate(() => deleteWorkout(deleting.id), 'Sesión borrada.', () => setDeleting(undefined))
          }>Confirmar borrado de sesión</button>
        </div>
      </section>}
    </section>
  )
}

type ExerciseDraft = { id: string; exercise: Exercise }
const emptyExercise = (): ExerciseDraft => ({ id: crypto.randomUUID(), exercise: { name: '', sets: null, reps: null, grams: null } })

function WorkoutEditor({ row, defaultDay, busy, cancel, save }: {
  row?: Workout; defaultDay: string; busy: boolean; cancel: () => void; save: (build: () => Workout) => void
}) {
  const [status, setStatus] = useState<Workout['status']>(row?.status ?? 'completed')
  const [drafts, setDrafts] = useState<ExerciseDraft[]>(() => row?.exercises.map(exercise => ({ id: crypto.randomUUID(), exercise })) ?? [])
  return (
    <form className="habit-editor goal-editor" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const get = (name: string) => String(fields.get(name) ?? '').trim()
      const integer = (name: string) => get(name) ? Number(get(name)) : null
      save(() => {
        if (!get('title')) throw new Error('Introduce un nombre para la sesión.')
        return {
          id: row?.id ?? crypto.randomUUID(), day: get('day'), title: get('title'), status,
          minutes: status === 'rest' ? null : integer('minutes'),
          exercises: status === 'rest' ? [] : drafts.map(({ id }) => {
            const kg = get(id + '-weight').replace(',', '.')
            if (kg && !/^\d{1,4}(?:\.\d{1,3})?$/.test(kg)) throw new Error('Introduce el peso con hasta tres decimales.')
            const name = get(id + '-name')
            if (!name) throw new Error('Introduce el nombre de cada ejercicio.')
            return { name, sets: integer(id + '-sets'), reps: integer(id + '-reps'), grams: kg ? Math.round(Number(kg) * 1000) : null }
          }),
        }
      })
    }}>
      <fieldset className="fields" disabled={busy}>
        <label>Nombre de la sesión<input name="title" autoFocus required maxLength={120} defaultValue={row?.title} /></label>
        <div className="event-dates">
          <label>Fecha de la sesión<input name="day" type="date" min={minDay} max={maxDay} required defaultValue={row?.day ?? defaultDay} /></label>
          <label>Estado de la sesión<select value={status} onChange={event => setStatus(event.target.value as Workout['status'])}>
            {Object.entries(labels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select></label>
        </div>
        {status !== 'rest' && <>
          <label>Duración en minutos<input name="minutes" type="number" step={1} min={1} max={1440} defaultValue={row?.minutes ?? ''} /></label>
          {drafts.map(({ id, exercise }, index) => <div className="workout-exercise" key={id}>
            <label>Ejercicio {index + 1}<input name={id + '-name'} required maxLength={100} defaultValue={exercise.name} /></label>
            <div className="workout-exercise-fields">
              <label>Series {index + 1}<input name={id + '-sets'} type="number" min={1} max={200} step={1} defaultValue={exercise.sets ?? ''} /></label>
              <label>Repeticiones {index + 1}<input name={id + '-reps'} type="number" min={1} max={1000} step={1} defaultValue={exercise.reps ?? ''} /></label>
              <label>Peso {index + 1} en kg<input name={id + '-weight'} inputMode="decimal" maxLength={8} defaultValue={exercise.grams === null ? '' : String(exercise.grams / 1000)} /></label>
            </div>
            <button type="button" className="secondary" onClick={() => setDrafts(items => items.filter(item => item.id !== id))}>Quitar ejercicio {index + 1}</button>
          </div>)}
          <button type="button" className="secondary" disabled={drafts.length >= 25} onClick={() => setDrafts(items => [...items, emptyExercise()])}>Añadir ejercicio</button>
        </>}
        {status === 'rest' && row?.exercises.length ? <p>Al guardar como descanso se quitarán los ejercicios de la sesión.</p> : null}
      </fieldset>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button type="submit" className="primary" disabled={busy}>Guardar sesión</button>
      </div>
    </form>
  )
}
