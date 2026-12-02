import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { adjacentDay, formatHour, localInput, madridInstant, maxDay, minDay } from './time'
import { colors, deleteEvent, listEvents, saveEvent } from './storage'
import type { AgendaEvent } from './storage'
import { LinkedCalendar } from '../oganesson/AccountCard'
import type { OganessonConnection } from '../oganesson/connection'
import { AgendaExchange } from './AgendaExchange'

type Editor = { kind: 'new'; hour?: number } | { kind: 'edit' | 'delete'; event: AgendaEvent }
const shortDate = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short' })

function showTime(ms: number, day: string) {
  return (localInput(ms).startsWith(day + 'T') ? '' : shortDate.format(ms) + ' · ') + formatHour(ms)
}

function eventStatus(event: AgendaEvent, now: number) {
  if (event.cancelled) return 'Cancelado'
  if (now >= event.endMs) return 'Finalizado'
  if (now >= event.startMs) return 'En curso'
  const minutes = Math.ceil((event.startMs - now) / 60_000)
  return minutes <= 60 ? `Empieza en ${minutes} min` : 'Próximo'
}

export function Agenda({ today, now, full = false, connection, selectedDay, onDayChange, onEventsChanged, request }: {
  today: string; now: number; full?: boolean; connection: OganessonConnection
  selectedDay?: string; onDayChange?: (day: string) => void; onEventsChanged?: () => void
  request?: { day: string; hour: number }
}) {
  const [selected, setSelected] = useState('')
  const day = selectedDay ?? (selected || today)
  const requestDay = request?.day
  const [result, setResult] = useState<{ day: string; events: AgendaEvent[] }>()
  const [revision, refresh] = useState(0)
  const [errorDay, setErrorDay] = useState('')
  const [editor, setEditor] = useState<Editor>()
  const [status, setStatus] = useState('')
  const [animatedId, setAnimatedId] = useState('')
  const addButton = useRef<HTMLButtonElement>(null)
  const events = result?.day === day ? result.events : undefined

  useEffect(() => {
    let active = true
    listEvents(day).then(
      items => { if (active) { setResult({ day, events: items }); setErrorDay('') } },
      () => { if (active) setErrorDay(day) },
    )
    return () => { active = false }
  }, [day, revision])

  useEffect(() => {
    if (request && requestDay === day) setEditor({ kind: 'new', hour: request.hour })
  }, [request, requestDay, day])

  function navigate(value: string) {
    if (value >= minDay && value <= maxDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      if (onDayChange) onDayChange(value)
      else setSelected(value === today ? '' : value)
      setStatus('')
    }
  }

  return (
    <section className={full ? 'card widget agenda-full' : 'card widget agenda'} aria-label={full ? 'Agenda local' : 'Agenda de hoy'}>
      <div className="agenda-heading">
        <h2><CalendarDays size={16} aria-hidden="true" />{full ? 'Agenda local' : 'Agenda de hoy'}</h2>
        <button ref={addButton} type="button" className="secondary add-event" onClick={() => setEditor({ kind: 'new' })}><Plus size={16} aria-hidden="true" /> Nuevo evento</button>
      </div>
      {full && (
        <div className="agenda-controls">
          <button type="button" className="icon-button" aria-label="Día anterior" disabled={day <= minDay} onClick={() => navigate(adjacentDay(day, -1))}><ChevronLeft size={17} /></button>
          <input type="date" aria-label="Fecha de la agenda" value={day} min={minDay} max={maxDay} onChange={event => navigate(event.target.value)} />
          <button type="button" className="icon-button" aria-label="Día siguiente" disabled={day >= maxDay} onClick={() => navigate(adjacentDay(day, 1))}><ChevronRight size={17} /></button>
          <button type="button" className="secondary" onClick={() => navigate(today)}>Hoy</button>
        </div>
      )}
      {status && <p className="notice" role="status">{status}</p>}
      {errorDay === day ? (
        <p role="alert">No se pudo cargar la agenda. <button className="secondary" onClick={() => { setErrorDay(''); refresh(value => value + 1) }}>Reintentar</button></p>
      ) : !events ? (
        <p role="status">Cargando agenda…</p>
      ) : events.length === 0 ? (
        <p>Todavía no hay eventos registrados.</p>
      ) : (
        <ul className="event-list">
          {events.map(event => (
            <li className={event.id === animatedId ? 'event-item motion-new' : 'event-item'} key={event.id} data-color={event.color}>
              <button type="button" className="event-summary" aria-label={`Editar ${event.title}`} onClick={() => setEditor({ kind: 'edit', event })}>
                <span className="event-time">{showTime(event.startMs, day)} – {showTime(event.endMs, day)}</span>
                <strong>{event.title}</strong>
                <span className="event-meta">{eventStatus(event, now)}{event.category && ` · ${event.category}`}</span>
                {full && <span className="event-meta">{Math.round((event.endMs - event.startMs) / 60_000)} min{event.location && ` · ${event.location}`}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {connection.account && <LinkedCalendar connection={{ ...connection, account: connection.account }} day={day} />}
      {full && <AgendaExchange key={day} day={day} events={events ?? []} onImport={() => { refresh(value => value + 1); onEventsChanged?.() }} />}
      {editor && <EventDialog editor={editor} day={day} change={setEditor} close={() => setEditor(undefined)} done={(message, addedId) => {
        setEditor(undefined)
        setStatus(message)
        onEventsChanged?.()
        setAnimatedId(addedId ?? '')
        refresh(value => value + 1)
        if (editor.kind === 'delete') requestAnimationFrame(() => addButton.current?.focus())
      }} />}
    </section>
  )
}

function EventDialog({ editor, day, change, close, done }: {
  editor: Editor; day: string; change: (value: Editor) => void; close: () => void; done: (message: string, addedId?: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const hour = editor.kind === 'new' ? (editor.hour ?? 9) : 9
  const defaultStart = day + 'T' + String(hour).padStart(2, '0') + ':00'
  const defaultEnd = day + 'T' + (hour === 23 ? '23:59' : String(hour + 1).padStart(2, '0') + ':00')
  const original = editor.kind === 'new' ? undefined : editor.event
  const deleting = editor.kind === 'delete'
  const min = minDay + 'T00:00'
  const max = maxDay + 'T23:59'
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function submit(data: FormData) {
    setError('')
    let value: AgendaEvent | undefined
    if (!deleting) {
      const field = (name: string) => String(data.get(name) ?? '').trim()
      try {
        value = {
          id: original?.id ?? crypto.randomUUID(),
          title: field('title'),
          startMs: madridInstant(field('start')),
          endMs: madridInstant(field('end')),
          category: field('category'),
          color: field('color') as AgendaEvent['color'],
          location: field('location'),
          description: field('description'),
          cancelled: data.has('cancelled'),
        }
        if (!value.title) throw new Error('Introduce un título.')
        if (value.endMs <= value.startMs) throw new Error('La hora de fin debe ser posterior al inicio.')
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Revisa la fecha y la hora.')
        return
      }
    }
    setSaving(true)
    try {
      if (value) await saveEvent(value, Boolean(original))
      else if (original) await deleteEvent(original.id)
      done(deleting ? 'Evento borrado.' : original ? 'Evento actualizado.' : 'Evento creado.', original ? undefined : value?.id)
    } catch {
      setError(deleting ? 'No se pudo borrar el evento.' : 'No se pudo guardar el evento.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} className="setup event-dialog" aria-labelledby="event-title" onCancel={event => { event.preventDefault(); if (!saving) close() }}>
      <form key={editor.kind} onSubmit={event => { event.preventDefault(); void submit(new FormData(event.currentTarget)) }}>
        <h1 id="event-title">{deleting ? 'Borrar evento' : original ? 'Editar evento' : 'Nuevo evento'}</h1>
        {deleting ? <p>¿Borrar «{original?.title}» de tu agenda?</p> : (
          <fieldset className="fields event-fields" disabled={saving}>
            <label>Título<input name="title" autoFocus required maxLength={120} defaultValue={original?.title} /></label>
            <div className="event-dates">
              <label>Inicio<input name="start" type="datetime-local" required min={min} max={max} defaultValue={original ? localInput(original.startMs) : defaultStart} /></label>
              <label>Fin<input name="end" type="datetime-local" required min={min} max={max} defaultValue={original ? localInput(original.endMs) : defaultEnd} /></label>
            </div>
            <small>Hora de Madrid</small>
            <div className="event-dates">
              <label>Categoría<input name="category" maxLength={60} defaultValue={original?.category} /></label>
              <label>Color<select name="color" defaultValue={original?.color ?? 'violet'}>{Object.entries(colors).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            </div>
            <label>Ubicación<input name="location" maxLength={200} defaultValue={original?.location} /></label>
            <label>Descripción<textarea name="description" rows={2} maxLength={2000} defaultValue={original?.description} /></label>
            {original && <label className="event-cancelled"><input name="cancelled" type="checkbox" defaultChecked={original.cancelled} /> Evento cancelado</label>}
          </fieldset>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="actions event-actions">
          {original && !deleting && <button type="button" className="secondary event-delete" disabled={saving} onClick={() => { setError(''); change({ kind: 'delete', event: original }) }}>Borrar…</button>}
          <button type="button" className="secondary" autoFocus={deleting} disabled={saving} onClick={deleting && original ? () => { setError(''); change({ kind: 'edit', event: original }) } : close}>{deleting ? 'Volver' : 'Cerrar'}</button>
          <button className={deleting ? 'secondary event-delete' : 'primary'} disabled={saving}>{deleting ? 'Borrar evento' : 'Guardar evento'}</button>
        </div>
      </form>
    </dialog>
  )
}
