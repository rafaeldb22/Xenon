import { useState } from 'react'
import { adjacentDay, maxDay, minDay } from '../agenda/time'
import { weekStarting } from '../habits/stats'
import { alphaFields, alphaPlans, buildAlphaGroups, matchingWeekday, readAlphaCsv, scheduleAlpha } from './alphaCsv'
import type { AlphaMapping } from './alphaCsv'
import { importWorkoutPlan } from './storage'

const weekDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
type Source = Awaited<ReturnType<typeof readAlphaCsv>>
type Preview = ReturnType<typeof buildAlphaGroups>

export function AlphaImport({ today, onImported, blocked }: { today: string; onImported: () => void; blocked: boolean }) {
  const [source, setSource] = useState<Source>()
  const [mapping, setMapping] = useState<AlphaMapping>()
  const [plan, setPlan] = useState('')
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg')
  const [preview, setPreview] = useState<Preview>()
  const [assignments, setAssignments] = useState<number[]>([])
  const [monday, setMonday] = useState(() => {
    const day = weekStarting(today)
    return day < today ? adjacentDay(day, 7) : day
  })
  const [weeks, setWeeks] = useState('1')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const plans = source && mapping ? alphaPlans(source, mapping) : []

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setMessage('')
    try { await action() }
    catch (reason) { setError(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'No se pudo importar el plan.') }
    finally { setBusy(false) }
  }

  return (
    <details className="exchange alpha-import">
      <summary>Importar plan de Alpha Progression</summary>
      <p>Selecciona el CSV de planes exportado desde Alpha. Revisa las sesiones y elige sus días antes de copiarlas a tu semana.</p>
      <label className="exchange-file">CSV de Alpha Progression
        <input type="file" accept=".csv,text/csv,.tsv" disabled={busy || blocked} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          setPreview(undefined); setSource(undefined); setMapping(undefined); setPlan('')
          void run(async () => { const data = await readAlphaCsv(file); setSource(data); setMapping(data.mapping) })
        }} />
      </label>
      {source && mapping && (
        <fieldset className="fields finance-mapping" disabled={busy || blocked}>
          {(Object.keys(alphaFields) as (keyof AlphaMapping)[]).map(field => <label key={field}>Columna de {alphaFields[field].toLocaleLowerCase('es-ES')}
            <select value={mapping[field]} onChange={event => {
              setPreview(undefined); setPlan(''); setMapping({ ...mapping, [field]: Number(event.target.value) })
            }}>
              <option value={-1}>Sin asociar</option>
              {source.headers.map((header, index) => <option value={index} key={index}>{header || `Columna ${index + 1}`}</option>)}
            </select>
          </label>)}
          {plans.length > 1 && <label>Plan que se importará<select value={plan} onChange={event => { setPlan(event.target.value); setPreview(undefined) }}>
            <option value="">Selecciona un plan</option>
            {plans.map(name => <option key={name}>{name}</option>)}
          </select></label>}
          <label>Unidad de peso del archivo<select value={unit} onChange={event => {
            setUnit(event.target.value === 'lb' ? 'lb' : 'kg'); setPreview(undefined)
          }}><option value="kg">kg</option><option value="lb">lb</option></select></label>
          <button type="button" className="secondary" onClick={() => void run(async () => {
            const result = buildAlphaGroups(source, mapping, plan, unit)
            setAssignments(result.groups.map(group => matchingWeekday(group.label)))
            setPreview(result)
          })}>Previsualizar rutina</button>
        </fieldset>
      )}
      {preview && <form className="habit-editor goal-editor" onSubmit={event => {
        event.preventDefault()
        void run(async () => {
          const sessions = await scheduleAlpha(preview.groups, assignments, monday, Number(weeks))
          const added = await importWorkoutPlan(sessions)
          setMessage(`${added} sesiones añadidas · ${sessions.length - added} ya estaban en el plan.`)
          onImported()
        })
      }}>
        <fieldset className="fields" disabled={busy || blocked}>
          {preview.groups.map(({ label, exercises }, index) => <div className="workout-exercise" key={label}>
            <label>Día para {label}<select value={assignments[index]} onChange={event => setAssignments(items => items.map((value, i) => i === index ? Number(event.target.value) : value))}>
              <option value={-1}>Sin asignar</option>
              {weekDays.map((name, day) => <option value={day} key={name}>{name}</option>)}
            </select></label>
            <small>{exercises.map(item => item.name).join(' · ')}</small>
          </div>)}
          {preview.errors.length > 0 && <details className="goal-history"><summary>{preview.errors.length} filas que se omitirán</summary>
            <ul>{preview.errors.slice(0, 25).map(error => <li key={error}>{error}</li>)}</ul>
          </details>}
          <div className="event-dates">
            <label>Lunes de la primera semana<input required type="date" min={minDay} max={maxDay} value={monday} onChange={event => setMonday(event.target.value)} /></label>
            <label>Semanas que se copiarán<input required type="number" step={1} min={1} max={12} value={weeks} onChange={event => setWeeks(event.target.value)} /></label>
          </div>
          <button className="primary" type="submit" disabled={assignments.some(day => day < 0)}>Importar sesiones previstas</button>
        </fieldset>
      </form>}
      {error && <p className="alert" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </details>
  )
}
