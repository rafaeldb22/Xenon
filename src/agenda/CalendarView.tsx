import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Link2 } from 'lucide-react'
import { weekStarting } from '../habits/stats'
import { useOganessonCalendar } from '../oganesson/connection'
import type { OganessonConnection, RemoteCalendarEvent } from '../oganesson/connection'
import { Agenda } from './Agenda'
import { listEvents } from './storage'
import type { AgendaEvent } from './storage'
import { adjacentDay, formatHour, localInput, maxDay, minDay } from './time'

type Mode = 'year' | 'month' | 'week'
type CellEvent = { key: string; title: string; start: number; end: number; tone: string; remote?: boolean }
const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortMonth = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'full', timeZone: 'UTC' })
const shortDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const date = (day: string) => new Date(day + 'T00:00Z')
const monthStart = (year: number, month: number) => new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10)
const monthOf = (day: string) => day.slice(0, 7)
const localDay = (ms: number) => localInput(ms).slice(0, 10)
const timeOf = (ms: number) => Number(localInput(ms).slice(11, 13)) * 60 + Number(localInput(ms).slice(14, 16))
const between = (day: string) => day >= minDay && day <= maxDay
const daysFrom = (start: string, count: number) => Array.from({ length: count }, (_, index) => adjacentDay(start, index))

export function CalendarView({ today, now, connection }: { today: string; now: number; connection: OganessonConnection }) {
  const [picked, setPicked] = useState('')
  const day = picked || today
  const [mode, setMode] = useState<Mode>('month')
  const [direction, setDirection] = useState(1)
  const [revision, setRevision] = useState(0)
  const [request, setRequest] = useState<{ day: string; hour: number }>()
  const month = monthOf(day)
  const year = Number(day.slice(0, 4))
  const monthNumber = Number(day.slice(5, 7))
  const gridStart = mode === 'month' ? weekStarting(month + '-01') : mode === 'week' ? weekStarting(day) : day
  const gridDays = useMemo(() => daysFrom(gridStart, mode === 'month' ? 42 : mode === 'week' ? 7 : 1), [gridStart, mode])
  const first = gridDays[0] < minDay ? minDay : gridDays[0]
  const last = gridDays.at(-1)! > maxDay ? maxDay : gridDays.at(-1)!
  const range = first + ':' + last
  const [local, setLocal] = useState<{ range: string; events: AgendaEvent[] }>()
  const [failure, setFailure] = useState('')
  const feed = useOganessonCalendar(mode === 'year' ? undefined : connection.account, first, connection.revision, last)

  useEffect(() => {
    if (mode === 'year') return
    let active = true
    listEvents(first, last).then(
      events => { if (active) { setLocal({ range, events }); setFailure('') } },
      () => { if (active) setFailure(range) },
    )
    return () => { active = false }
  }, [mode, first, last, range, revision])

  const distributed = useMemo(() => {
    const events = [
      ...(local?.range === range ? local.events : []).filter(event => !event.cancelled).map(mapLocal),
      ...(feed.events ?? []).map(mapRemote),
    ]
    const clusters = new Map<string, CellEvent[]>()
    for (const event of events) {
      if (!Number.isFinite(event.start) || !Number.isFinite(event.end)) continue
      const start = localDay(event.start)
      const end = localDay(Math.max(event.start, event.end - 1))
      for (const day of gridDays) {
        if (day < start || day > end) continue
        const current = clusters.get(day) ?? []
        current.push(event)
        clusters.set(day, current)
      }
    }
    for (const items of clusters.values()) items.sort((a, b) => a.start - b.start)
    return clusters
  }, [local, range, feed.events, gridDays])

  function select(next: string) {
    if (!between(next)) return
    setRequest(undefined)
    setPicked(next === today ? '' : next)
  }

  function go(step: number) {
    setDirection(step)
    const next = mode === 'year' ? monthStart(year + step, 1)
      : mode === 'month' ? monthStart(year, monthNumber + step) : adjacentDay(day, step * 7)
    select(next)
  }

  const period = mode === 'year' ? String(year)
    : mode === 'month' ? monthName.format(date(day))
    : shortDate.format(date(gridStart)) + ' – ' + shortDate.format(date(gridDays[6]))
  const periodKey = mode === 'year' ? String(year) : gridStart
  const canGoBack = mode === 'year' ? year > 1970 : gridStart > minDay
  const canGoForward = mode === 'year' ? year < 9998 : gridDays.at(-1)! < maxDay

  return (
    <section className="calendar-view" aria-label="Vistas del calendario">
      <div className="calendar-toolbar card">
        <div className="calendar-period">
          <button type="button" className="icon-button" aria-label="Periodo anterior" disabled={!canGoBack} onClick={() => go(-1)}><ChevronLeft size={17} /></button>
          <strong aria-live="polite">{period}</strong>
          <button type="button" className="icon-button" aria-label="Periodo siguiente" disabled={!canGoForward} onClick={() => go(1)}><ChevronRight size={17} /></button>
          <button type="button" className="secondary" onClick={() => select(today)}>Ir a hoy</button>
        </div>
        <div className="calendar-modes" role="group" aria-label="Vista del calendario">
          {([['year', 'Año'], ['month', 'Mes'], ['week', 'Semana']] as const).map(([id, label]) =>
            <button type="button" key={id} aria-pressed={mode === id} onClick={() => { setDirection(1); setMode(id) }}>{label}</button>)}
        </div>
        {connection.account
          ? <span className="calendar-link"><Link2 size={15} />{connection.state === 'ready' && (mode === 'year' || !!feed.events) && !feed.error ? 'Oganesson conectado' : 'Oganesson · sin sincronizar'}</span>
          : <a className="calendar-link" href="#configuracion"><Link2 size={15} aria-hidden="true" /> Vincular Oganesson</a>}
      </div>
      {(failure === range || feed.error) && <p className="alert" role="alert">
        {failure === range ? 'No se pudieron cargar los eventos locales.' : 'No se pudo consultar Oganesson para este periodo.'}
        <button type="button" className="secondary" onClick={() => { setRevision(value => value + 1); feed.refresh() }}>Reintentar calendario</button>
      </p>}
      <div className="calendar-layout" data-mode={mode}>
        <div key={mode + ':' + periodKey} className="calendar-board card" data-direction={direction}>
          {mode === 'year' ? <div className="calendar-year" aria-label="Calendario anual">
            {Array.from({ length: 12 }, (_, index) => {
              const first = monthStart(year, index + 1)
              const start = weekStarting(first)
              return <button type="button" key={first} className="calendar-mini" aria-label={monthName.format(date(first))} onClick={() => {
                select(first); setMode('month')
              }}>
                <strong>{shortMonth.format(date(first))}</strong>
                <span aria-hidden="true">{weekNames.map(name => <b key={name}>{name.slice(0, 1)}</b>)}{daysFrom(start, 42).map(day =>
                  <i key={day} data-today={day === today}>{monthOf(day) === monthOf(first) ? Number(day.slice(8)) : ''}</i>)}</span>
              </button>
            })}
          </div> : mode === 'month' ? <div className="calendar-month" aria-label="Calendario mensual">
            {weekNames.map(name => <div className="calendar-weekname" key={name}>{name}</div>)}
            {gridDays.map(cell => {
              const events = distributed.get(cell) ?? []
              return <button type="button" key={cell} className="calendar-cell" data-muted={monthOf(cell) !== month} data-today={cell === today}
                aria-label={fullDate.format(date(cell))} aria-pressed={cell === day} disabled={!between(cell)} onClick={() => select(cell)}>
                <span className="calendar-day-number">{Number(cell.slice(8))}</span>
                {events.slice(0, 3).map(event => <span className="calendar-chip" data-tone={event.tone} key={event.key} title={event.title}>
                  {event.title}
                </span>)}
                {events.length > 3 && <span className="calendar-more">+{events.length - 3}</span>}
              </button>
            })}
          </div> : <TimeGrid days={gridDays} selected={day} today={today} now={now} events={distributed}
            select={select} create={(day, hour) => { select(day); setRequest({ day, hour }) }} />}
        </div>
        {mode !== 'year' && <aside className="calendar-detail" aria-label="Detalle del día">
          <p className="calendar-selected-date">{fullDate.format(date(day))}</p>
          <Agenda today={today} now={now} full connection={connection} selectedDay={day} onDayChange={select}
            onEventsChanged={() => setRevision(value => value + 1)} request={request} />
        </aside>}
      </div>
    </section>
  )
}

function mapLocal(event: AgendaEvent): CellEvent {
  return { key: 'local:' + event.id, title: event.title, start: event.startMs, end: event.endMs, tone: event.color }
}

function mapRemote(event: RemoteCalendarEvent): CellEvent {
  return { key: 'remote:' + event.id, title: event.title, start: Date.parse(event.start_at), end: Date.parse(event.end_at), tone: 'remote', remote: true }
}

function TimeGrid({ days, selected, today, now, events, select, create }: {
  days: string[]; selected: string; today: string; now: number; events: Map<string, CellEvent[]>
  select: (day: string) => void; create: (day: string, hour: number) => void
}) {
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = 7 * 42 }, [])
  const hours = Array.from({ length: 24 }, (_, hour) => hour)
  return (
    <div className="calendar-time-scroll" ref={scroll}>
      <div className="calendar-time" aria-label="Horario semanal">
        <div className="calendar-time-header"><span />
          {days.map((day, index) => <button key={day} type="button" disabled={!between(day)} aria-pressed={selected === day} onClick={() => select(day)}>{weekNames[index]} <strong>{Number(day.slice(8))}</strong></button>)}
        </div>
        <div className="calendar-time-body">
          <div className="calendar-hour-labels">{hours.map(hour => <span key={hour}>{String(hour).padStart(2, '0')}:00</span>)}</div>
          {days.map(day => <div key={day} className="calendar-hour-column">
            {hours.map(hour => <button type="button" key={hour} disabled={!between(day)} className="calendar-hour-slot"
              tabIndex={hour === 9 ? 0 : -1} aria-label={`Nuevo evento el ${shortDate.format(date(day))} a las ${hour}:00`} onClick={() => create(day, hour)} />)}
            {(events.get(day) ?? []).map((event, index) => {
              const start = localDay(event.start) === day ? timeOf(event.start) : 0
              const end = localDay(event.end) === day ? timeOf(event.end) : 1440
              const duration = Math.max(19, end - start)
              return <button type="button" key={event.key} data-tone={event.tone} className="calendar-time-event" title={event.title}
                style={{ top: start / 14.4 + '%', height: Math.min(1440 - start, duration) / 14.4 + '%', '--lane': Math.min(index, 2) } as React.CSSProperties}
                onClick={() => select(day)}><span>{formatHour(event.start)}</span><strong>{event.title}</strong></button>
            })}
            {day === today && <span className="calendar-now" aria-hidden="true" style={{ top: timeOf(now) / 14.4 + '%' }} />}
          </div>)}
        </div>
      </div>
    </div>
  )
}
