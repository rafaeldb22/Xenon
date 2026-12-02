import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { minDay } from '../agenda/time'
import { readPriorities, savePriorities } from './storage'
import type { Priority, PriorityList } from './storage'

export function Priorities({ today }: { today: string }) {
  const [history, setHistory] = useState('')
  const day = history || today
  return (
    <section className="card widget priorities" aria-label="Las 3 de hoy">
      <div className="agenda-heading">
        <h2><CircleCheck size={16} aria-hidden="true" /> Las 3 de hoy</h2>
        <label className="priority-history">Historial
          <input type="date" min={minDay} max={today} value={day} onChange={event => {
            const value = event.target.value
            if (value >= minDay && value <= today && event.target.validity.valid) setHistory(value === today ? '' : value)
          }} />
        </label>
      </div>
      <DailyPriorities key={day} day={day} readonly={day !== today} />
      {day !== today && <button className="secondary" type="button" onClick={() => setHistory('')}>Volver a hoy</button>}
    </section>
  )
}

function DailyPriorities({ day, readonly }: { day: string; readonly: boolean }) {
  const [saved, setSaved] = useState<PriorityList>()
  const [draft, setDraft] = useState<PriorityList>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [revision, retry] = useState(0)

  useEffect(() => {
    let active = true
    readPriorities(day).then(
      values => { if (active) { setSaved(values); setDraft(values) } },
      () => { if (active) setError('No se pudieron cargar las prioridades.') },
    )
    return () => { active = false }
  }, [day, revision])

  if (!draft || !saved) return error ? (
    <p role="alert">{error} <button type="button" className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button></p>
  ) : <p role="status">Cargando prioridades…</p>

  const filled = saved.filter(item => item.title)
  const completed = filled.filter(item => item.completed).length

  function update(index: number, patch: Partial<Priority>) {
    setDraft(values => {
      if (!values) return values
      const next: PriorityList = [...values]
      const item = { ...values[index], ...patch }
      if (!item.title.trim()) item.completed = false
      next[index] = item
      return next
    })
    setMessage('')
  }

  async function submit(values: PriorityList) {
    setBusy(true)
    setError('')
    try {
      const priorities = await savePriorities(day, values)
      setSaved(priorities)
      setDraft(priorities)
      setMessage('Prioridades guardadas.')
    } catch {
      setError('No se pudieron guardar las prioridades.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {filled.length > 0 && <div className="priority-progress"><progress value={completed} max={filled.length} aria-label="Progreso de las prioridades" /><span>{completed} de {filled.length} completadas</span></div>}
      {readonly ? (
        filled.length ? <ol className="priority-past">{filled.map((item, index) => <li key={index}>{item.title} <small>{item.completed ? 'Completada' : 'Pendiente'}</small></li>)}</ol> : <p>Ese día no tiene prioridades registradas.</p>
      ) : (
        <form className="priority-form" onSubmit={event => { event.preventDefault(); void submit(draft) }}>
          <fieldset disabled={busy}>
            {draft.map((item, index) => (
              <div className="priority-row" key={index}>
                <input type="checkbox" checked={item.completed} disabled={!item.title.trim()} aria-label={`Completar prioridad ${index + 1}`} onChange={event => update(index, { completed: event.target.checked })} />
                <input type="text" maxLength={120} value={item.title} aria-label={`Prioridad ${index + 1}`} placeholder={`Prioridad ${index + 1}`} onChange={event => update(index, { title: event.target.value })} />
              </div>
            ))}
          </fieldset>
          <button type="submit" className="secondary" disabled={busy || JSON.stringify(saved) === JSON.stringify(draft)}>Guardar prioridades</button>
        </form>
      )}
      {error && <p className="alert" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </>
  )
}
