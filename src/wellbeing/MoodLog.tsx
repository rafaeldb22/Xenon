import { useState } from 'react'
import { Frown, Meh, Smile, SmilePlus, Annoyed } from 'lucide-react'
import { adjacentDay, minDay } from '../agenda/time'
import { weekStarting } from '../habits/stats'
import { deleteMood, readMoods, saveMood } from './storage'
import type { Mood } from './storage'
import { useWindowRecords } from './useWindowRecords'

const levels = [
  { title: 'Muy bajo', icon: Frown },
  { title: 'Bajo', icon: Annoyed },
  { title: 'Neutral', icon: Meh },
  { title: 'Bueno', icon: Smile },
  { title: 'Muy bueno', icon: SmilePlus },
]
const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const date = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', dateStyle: 'medium' })
const showDate = (day: string) => date.format(new Date(day + 'T00:00Z'))
const average = (rows: Mood[]) => rows.length ? number.format(rows.reduce((sum, row) => sum + row.level, 0) / rows.length) + ' / 5' : 'Sin registros'

export function MoodLog({ today, full = false }: { today: string; full?: boolean }) {
  const [picked, setPicked] = useState('')
  const day = picked || today
  const first = adjacentDay(day, -34)
  const records = useWindowRecords(first < minDay ? minDay : first, day, readMoods)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const current = records.rows?.find(item => item.day === day)
  const byDay = new Map(records.rows?.map(item => [item.day, item]))
  const locked = !records.rows || records.busy || editing || deleting
  const week = records.rows?.filter(row => row.day >= weekStarting(day))
  const month = records.rows?.filter(row => row.day >= day.slice(0, 7) + '-01')

  return (
    <section className="card widget mood" aria-label="Ánimo">
      <div className="agenda-heading">
        <h2><Smile size={16} aria-hidden="true" /> Ánimo</h2>
        {full ? <label className="priority-history">Fecha del ánimo<input type="date" min={minDay} max={today} value={day} disabled={records.busy || editing || deleting} onChange={event => {
          const value = event.target.value
          if (value >= minDay && value <= today && event.target.validity.valid) {
            records.clear()
            setPicked(value === today ? '' : value)
          }
        }} /></label> : <a className="finance-link" href="#salud">Abrir Salud</a>}
      </div>
      {records.message && <p className="notice" role="status">{records.message}</p>}
      {records.error && <p className="alert" role="alert">{records.error} {!records.rows && <button className="secondary" onClick={records.retry}>Reintentar</button>}</p>}
      {records.rows && <>
        <p>{current ? <strong>{levels[current.level - 1].title} · {current.level}/5</strong> : 'Sin registro de ánimo para este día.'}</p>
        {full && current && (current.context || current.note) && <div className="mood-text">
          {current.context && <p><strong>{current.context}</strong></p>}
          {current.note && <p>{current.note}</p>}
        </div>}
        {full && <div className="agenda-heading">
          <button type="button" className="primary" disabled={locked} onClick={() => { records.clear(); setEditing(true) }}>{current ? 'Editar ánimo' : 'Registrar ánimo'}</button>
          {current && <button type="button" className="secondary event-delete" disabled={locked} onClick={() => { records.clear(); setDeleting(true) }}>Borrar registro de ánimo…</button>}
        </div>}
        {editing && <MoodEditor day={day} row={current} busy={records.busy}
          cancel={() => { records.clear(); setEditing(false) }}
          save={mood => void records.mutate(() => saveMood(mood), 'Ánimo guardado.', () => setEditing(false))} />}
        {deleting && <section className="habit-editor" aria-label="Confirmar borrado de ánimo">
          <p>¿Borrar el ánimo del {showDate(day)}?</p>
          <div className="actions">
            <button type="button" className="secondary" autoFocus disabled={records.busy} onClick={() => setDeleting(false)}>Cancelar</button>
            <button type="button" className="secondary event-delete" disabled={records.busy} onClick={() =>
              void records.mutate(() => deleteMood(day), 'Registro de ánimo borrado.', () => setDeleting(false))
            }>Confirmar borrado de ánimo</button>
          </div>
        </section>}
        {records.rows.length > 0 && <>
          <dl className="finance-summary">
            <div><dt>Media semanal</dt><dd>{average(week ?? [])}</dd></div>
            <div><dt>Media mensual</dt><dd>{average(month ?? [])}</dd></div>
          </dl>
          <ul className="mood-calendar" aria-label="Ánimo de las últimas cinco semanas">
            {Array.from({ length: 35 }, (_, index) => {
              const date = adjacentDay(first, index)
              const mood = byDay.get(date)
              const label = `${showDate(date)} · ${mood ? levels[mood.level - 1].title : 'Sin registro'}`
              return <li key={date} title={label} data-level={mood?.level ?? 'empty'}><span className="sleep-visually-hidden">{label}</span></li>
            })}
          </ul>
        </>}
      </>}
    </section>
  )
}

function MoodEditor({ day, row, busy, save, cancel }: {
  day: string; row?: Mood; busy: boolean; save: (mood: Mood) => void; cancel: () => void
}) {
  const [level, setLevel] = useState(row?.level ?? 0)
  return (
    <form className="habit-editor goal-editor" onSubmit={event => {
      event.preventDefault()
      if (!level) return
      const fields = new FormData(event.currentTarget)
      save({ day, level, context: String(fields.get('context') ?? ''), note: String(fields.get('note') ?? '') })
    }}>
      <fieldset className="fields" disabled={busy}>
        <legend>¿Cómo te has sentido?</legend>
        <div className="mood-levels">
          {levels.map(({ title, icon: Icon }, index) => (
            <label key={title} data-level={index + 1}>
              <input type="radio" name="level" checked={level === index + 1} onChange={() => setLevel(index + 1)} />
              <Icon size={20} aria-hidden="true" />{title}
            </label>
          ))}
        </div>
        <label>Contexto del ánimo<input name="context" maxLength={120} defaultValue={row?.context} /></label>
        <label>Nota de ánimo<textarea name="note" rows={3} maxLength={2000} defaultValue={row?.note} /></label>
      </fieldset>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button type="submit" className="primary" disabled={busy || !level}>Guardar ánimo</button>
      </div>
    </form>
  )
}
