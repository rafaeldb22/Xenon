import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Flame, Pencil, Plus } from 'lucide-react'
import { adjacentDay, minDay } from '../agenda/time'
import { habitStats, weekStarting } from './stats'
import { readHabits, saveHabit, setHabitEntry } from './storage'
import type { Habit, HabitHistory } from './storage'

const weekDay = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'short' })
const dayLabel = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', dateStyle: 'medium' })
const format = (day: string) => dayLabel.format(new Date(day + 'T00:00Z'))

type Editor = { habit?: Habit; name: string; startDay: string }

export function Habits({ today }: { today: string }) {
  const [history, setHistory] = useState<HabitHistory>()
  const [week, setWeek] = useState('')
  const [editor, setEditor] = useState<Editor>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [revision, retry] = useState(0)
  const thisWeek = weekStarting(today)
  const firstDay = week || thisWeek
  const days = Array.from({ length: 7 }, (_, index) => adjacentDay(firstDay, index))
  const stats = useMemo(() => history && habitStats(history, today), [history, today])

  useEffect(() => {
    let active = true
    readHabits().then(
      result => { if (active) setHistory(result) },
      () => { if (active) setError('No se pudieron cargar los hábitos.') },
    )
    return () => { active = false }
  }, [revision])

  async function submit(draft: Editor) {
    const name = draft.name.trim()
    if (!name) {
      setError('Introduce el nombre del hábito.')
      return
    }
    const habit = { id: draft.habit?.id ?? crypto.randomUUID(), name, startDay: draft.startDay }
    setSaving(true)
    setError('')
    try {
      await saveHabit(habit, Boolean(draft.habit))
      setHistory(current => current && ({
        ...current,
        habits: draft.habit ? current.habits.map(item => item.id === habit.id ? habit : item) : [...current.habits, habit],
      }))
      setEditor(undefined)
    } catch {
      setError('No se pudo guardar el hábito.')
    } finally {
      setSaving(false)
    }
  }

  async function toggle(habit: Habit, day: string, completed: boolean) {
    setSaving(true)
    setError('')
    try {
      const previous = history
      if (!previous) return
      const entries = previous.entries.filter(entry => entry.habitId !== habit.id || entry.day !== day)
      if (completed) entries.push({ habitId: habit.id, day })
      setHistory({ ...previous, entries })
      await setHabitEntry(habit.id, day, completed)
    } catch {
      setHistory(history)
      setError('No se pudo guardar el registro del hábito.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card widget habits" aria-label="Hábitos y constancia">
      <div className="agenda-heading">
        <h2><Flame size={16} aria-hidden="true" /> Hábitos y constancia</h2>
        <button type="button" className="secondary add-event" disabled={!history || saving || !!editor} onClick={() => {
          setError('')
          setEditor({ name: '', startDay: today })
        }}><Plus size={16} aria-hidden="true" /> Nuevo hábito</button>
      </div>
      {error && <p className="alert" role="alert">{error}{!history && <button className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button>}</p>}
      {!history && !error && <p role="status">Cargando hábitos…</p>}
      {editor && (
        <form className="habit-editor" onSubmit={event => { event.preventDefault(); void submit(editor) }}>
          <fieldset className="fields" disabled={saving}>
            <label>Nombre del hábito<input required maxLength={80} autoFocus value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} /></label>
            {!editor.habit && <label>Fecha de inicio<input type="date" required min={minDay} max={today} value={editor.startDay} onChange={event => setEditor({ ...editor, startDay: event.target.value })} /></label>}
          </fieldset>
          <div className="actions">
            <button type="button" className="secondary" disabled={saving} onClick={() => { setError(''); setEditor(undefined) }}>Cancelar</button>
            <button className="primary" disabled={saving}>Guardar hábito</button>
          </div>
        </form>
      )}
      {history && !history.habits.length && <p>Todavía no hay hábitos registrados.</p>}
      {history && stats && history.habits.length > 0 && (
        <>
          <div className="habit-overview">
            <div className="habit-heat" role="img" aria-label="Cumplimiento de las últimas 20 semanas">
              {stats.heat.map(({ day, completed, eligible, level }) => (
                <span key={day} data-level={eligible ? level : 'inactive'} title={eligible ? `${format(day)} · ${completed} de ${eligible} hábitos` : format(day)} />
              ))}
            </div>
            <div className="habit-figures">
              {stats.monthly !== null && <div><strong>{stats.monthly}%</strong><small>Cumplimiento mensual</small></div>}
              <div><strong>{stats.best} {stats.best === 1 ? 'día' : 'días'}</strong><small>Mejor racha</small></div>
            </div>
          </div>
          <div className="habit-week">
            <button type="button" className="icon-button" aria-label="Semana anterior" disabled={firstDay <= weekStarting(minDay)} onClick={() => setWeek(adjacentDay(firstDay, -7))}><ChevronLeft size={16} /></button>
            <span>{format(firstDay)} – {format(days[6])}</span>
            <button type="button" className="icon-button" aria-label="Semana siguiente" disabled={firstDay >= thisWeek} onClick={() => {
              const next = adjacentDay(firstDay, 7)
              setWeek(next === thisWeek ? '' : next)
            }}><ChevronRight size={16} /></button>
          </div>
          <ul className="habit-list">
            {history.habits.map(habit => {
              const streak = stats.streaks.get(habit.id) ?? 0
              return (
                <li key={habit.id}>
                  <div className="habit-name"><strong>{habit.name}</strong><small>{streak} {streak === 1 ? 'día seguido' : 'días seguidos'}</small></div>
                  <div className="habit-days" role="group" aria-label={`Semana de ${habit.name}`}>
                    {days.map(day => <label key={day} title={format(day)}>
                      <span>{weekDay.format(new Date(day + 'T00:00Z'))}</span>
                      <input type="checkbox" disabled={saving || day < habit.startDay || day > today} checked={stats.byHabit.get(habit.id)?.has(day) ?? false} aria-label={`${habit.name}, ${format(day)}`} onChange={event => void toggle(habit, day, event.target.checked)} />
                    </label>)}
                  </div>
                  <button type="button" className="icon-button" disabled={saving || !!editor} aria-label={`Editar ${habit.name}`} onClick={() => {
                    setError('')
                    setEditor({ habit, name: habit.name, startDay: habit.startDay })
                  }}><Pencil size={15} /></button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
