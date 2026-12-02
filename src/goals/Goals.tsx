import { useEffect, useState } from 'react'
import { History, Pencil, Plus, Target } from 'lucide-react'
import { maxDay, minDay } from '../agenda/time'
import { kinds, readGoals, recordProgress, saveGoal, setMilestone, usesIncrement } from './storage'
import type { Goal, GoalHistory } from './storage'

const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' })
const formatDay = (day: string) => date.format(new Date(day + 'T00:00Z'))
const quantity = (value: number, goal: Goal) => {
  if (goal.kind === 'milestones') return number.format(value / 100) + (value === 100 ? ' hito' : ' hitos')
  if (goal.kind === 'savings') return euro.format(value / 100)
  if (goal.kind === 'percentage') return number.format(value / 100) + '%'
  return number.format(value / 100) + (goal.unit ? ' ' + goal.unit : '')
}

function parseAmount(input: string) {
  const match = input.trim().match(/^(-?)(\d{1,11})(?:[,.](\d{1,2}))?$/)
  if (!match) throw new Error('Introduce un número con hasta dos decimales.')
  const amount = Number(match[2]) * 100 + Number((match[3] ?? '').padEnd(2, '0'))
  if (amount > 1_000_000_000_000) throw new Error('La cantidad supera el límite.')
  return match[1] ? -amount : amount
}

function expected(goal: Goal, today: string) {
  if (!goal.linear || today < goal.startDay) return undefined
  if (today >= goal.endDay) return goal.target
  const days = Date.parse(goal.endDay) - Date.parse(goal.startDay)
  const elapsed = Date.parse(today) - Date.parse(goal.startDay)
  return Math.round(goal.target * elapsed / days)
}

export function Goals({ today }: { today: string }) {
  const [history, setHistory] = useState<GoalHistory>()
  const [editor, setEditor] = useState<'new' | Goal>()
  const [editingValue, setEditingValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, retry] = useState(0)

  useEffect(() => {
    let active = true
    readGoals().then(
      result => { if (active) setHistory(result) },
      () => { if (active) setError('No se pudieron cargar los objetivos.') },
    )
    return () => { active = false }
  }, [revision])

  const begin = (goal: 'new' | Goal) => {
    setError('')
    setEditingValue('')
    setEditor(goal)
  }

  async function mutate(action: () => Promise<void>, finish: () => void) {
    setBusy(true)
    setError('')
    try {
      await action()
      finish()
      try {
        setHistory(await readGoals())
      } catch {
        setHistory(undefined)
        setError('El cambio se guardó, pero no se pudo volver a cargar la lista.')
      }
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : 'No se pudo guardar el cambio.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card widget goals" aria-label="Objetivos del año">
      <div className="agenda-heading">
        <h2><Target size={16} aria-hidden="true" /> Objetivos del año</h2>
        <button type="button" className="secondary add-event" disabled={!history || busy || !!editor} onClick={() => begin('new')}><Plus size={16} aria-hidden="true" /> Nuevo objetivo</button>
      </div>
      {error && <p className="alert" role="alert">{error} {!history && <button className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button>}</p>}
      {!history && !error && <p role="status">Cargando objetivos…</p>}
      {editor && (
        <GoalForm goal={editor === 'new' ? undefined : editor} today={today} busy={busy} cancel={() => { setEditor(undefined); setError('') }} save={goal =>
          void mutate(async () => saveGoal(goal(), editor !== 'new'), () => setEditor(undefined))
        } />
      )}
      {history && !history.goals.length && <p>Todavía no hay objetivos registrados.</p>}
      {history && history.goals.length > 0 && (
        <ul className="goal-list">
          {[...history.goals].sort((a, b) => a.endDay.localeCompare(b.endDay)).map(goal => {
            const entries = history.entries.filter(entry => entry.goalId === goal.id)
            const current = entries.at(-1)?.value ?? 0
            const projected = expected(goal, today)
            const status = current >= goal.target ? 'Completado'
              : today < goal.startDay ? 'Aún no empieza'
              : today > goal.endDay ? 'Plazo vencido'
              : projected === undefined ? 'En curso'
              : projected === current ? 'Al ritmo previsto'
              : current > projected ? `${quantity(current - projected, goal)} por delante`
              : `Faltan ${quantity(projected - current, goal)} para el ritmo previsto`
            const name = goal.title
            return (
              <li key={goal.id} className="goal-item">
                <div className="agenda-heading">
                  <div><h3>{name}</h3><small>{[goal.category, kinds[goal.kind], 'Hasta el ' + formatDay(goal.endDay)].filter(Boolean).join(' · ')}</small></div>
                  <button type="button" className="icon-button" disabled={busy || !!editor} aria-label={`Editar ${name}`} onClick={() => begin(goal)}><Pencil size={15} /></button>
                </div>
                <div className="goal-caption">
                  <strong>{goal.kind === 'binary' ? status : `${quantity(current, goal)} / ${quantity(goal.target, goal)}`}</strong>
                  {goal.kind !== 'binary' && <span>{status}</span>}
                </div>
                <div className="goal-meter">
                  <progress max={goal.target} value={Math.min(current, goal.target)} aria-label={`Progreso de ${name}`} />
                  {projected !== undefined && <span className="goal-marker" style={{ left: `${projected / goal.target * 100}%` }} title={`Previsto: ${quantity(projected, goal)}`} />}
                </div>
                {projected !== undefined && <small>Previsto hoy: {quantity(projected, goal)}</small>}
                {today >= goal.startDay && (
                  goal.kind === 'milestones' ? (
                    <ul className="goal-milestones">
                      {goal.milestones.map((milestone, index) => <li key={index}><label>
                        <input type="checkbox" checked={milestone.done} disabled={busy || !!editor} onChange={event => {
                          const done = event.target.checked
                          void mutate(() => setMilestone(goal.id, index, today, done), () => {})
                        }} />
                        {milestone.title}
                      </label></li>)}
                    </ul>
                  ) : goal.kind === 'binary' ? (
                    <button className="secondary" type="button" disabled={busy || !!editor} onClick={() =>
                      void mutate(() => recordProgress(goal.id, today, current ? 0 : 100), () => {})
                    }>{current ? 'Marcar como pendiente' : 'Marcar como completado'}</button>
                  ) : editingValue === goal.id ? (
                    <form className="goal-progress-form" onSubmit={event => {
                      event.preventDefault()
                      const data = new FormData(event.currentTarget)
                      void mutate(async () => {
                        const amount = parseAmount(String(data.get('amount') ?? ''))
                        const increment = usesIncrement(goal.kind)
                        const result = increment ? current + amount : amount
                        if (result < 0 || result > (goal.kind === 'percentage' ? 10_000 : 1_000_000_000_000)) {
                          throw new Error(goal.kind === 'percentage' ? 'El porcentaje debe estar entre 0 y 100.' : 'La cantidad resultante queda fuera del intervalo permitido.')
                        }
                        await recordProgress(goal.id, today, amount)
                      }, () => setEditingValue(''))
                    }}>
                      <label>{usesIncrement(goal.kind) ? 'Cantidad a añadir o restar' : 'Nuevo valor'}
                        <input autoFocus required inputMode="decimal" name="amount" disabled={busy} maxLength={15} />
                      </label>
                      <button className="primary" type="submit" disabled={busy}>Registrar</button>
                      <button className="secondary" type="button" disabled={busy} onClick={() => { setEditingValue(''); setError('') }}>Cancelar</button>
                    </form>
                  ) : <button className="secondary" type="button" disabled={busy || !!editor} onClick={() => { setError(''); setEditingValue(goal.id) }}>Registrar progreso</button>
                )}
                {entries.length > 0 && (
                  <details className="goal-history">
                    <summary><History size={13} aria-hidden="true" /> Historial de progreso</summary>
                    <ul>{[...entries].reverse().map(entry => <li key={entry.id}><time dateTime={entry.day}>{formatDay(entry.day)}</time><strong>{goal.kind === 'binary' ? (entry.value ? 'Completado' : 'Pendiente') : quantity(entry.value, goal)}</strong></li>)}</ul>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function GoalForm({ goal, today, busy, save, cancel }: {
  goal?: Goal; today: string; busy: boolean; save: (goal: () => Goal) => void; cancel: () => void
}) {
  const [kind, setKind] = useState<Goal['kind']>(goal?.kind ?? 'numeric')
  const fixed = kind === 'binary' || kind === 'percentage' || kind === 'milestones'
  const year = today.slice(0, 4)
  return (
    <form className="habit-editor goal-editor" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const get = (name: string) => String(fields.get(name) ?? '').trim()
      save(() => {
        const milestones = kind !== 'milestones' ? [] : goal?.milestones ?? get('milestones')
          .split(/\r?\n/).map(title => title.trim()).filter(Boolean).map(title => ({ title, done: false }))
        if (kind === 'milestones' && (!milestones.length || milestones.length > 20 || milestones.some(item => item.title.length > 100))) {
          throw new Error('Introduce entre 1 y 20 hitos, con un máximo de 100 caracteres por hito.')
        }
        const target = kind === 'milestones' ? milestones.length * 100
          : kind === 'binary' ? 100 : kind === 'percentage' ? 10_000 : parseAmount(get('target'))
        const startDay = get('start')
        const endDay = get('end')
        if (!get('title')) throw new Error('Introduce un título.')
        if (target <= 0) throw new Error('La meta debe ser mayor que cero.')
        if (endDay < startDay) throw new Error('La fecha límite debe ser igual o posterior al inicio.')
        return {
          id: goal?.id ?? crypto.randomUUID(), title: get('title'), category: get('category'), kind,
          unit: fixed || kind === 'savings' ? '' : get('unit'), target, startDay, endDay,
          linear: kind !== 'binary' && kind !== 'milestones' && fields.has('linear'), milestones,
        }
      })
    }}>
      <fieldset className="fields" disabled={busy}>
        <label>Título del objetivo<input required autoFocus name="title" maxLength={120} defaultValue={goal?.title} /></label>
        <div className="event-dates">
          <label>Tipo de objetivo<select disabled={!!goal} value={kind} onChange={event => setKind(event.target.value as Goal['kind'])}>
            {Object.entries(kinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
          <label>Categoría<input name="category" maxLength={60} defaultValue={goal?.category} /></label>
        </div>
        {kind === 'milestones' && !goal && <label>Hitos, uno por línea<textarea name="milestones" rows={4} maxLength={2020} required /></label>}
        {!fixed && <div className="event-dates">
          <label>{kind === 'savings' ? 'Meta en euros' : 'Meta'}<input name="target" required inputMode="decimal" maxLength={15} defaultValue={goal ? String(goal.target / 100) : ''} /></label>
          {kind !== 'savings' && <label>Unidad<input name="unit" maxLength={30} defaultValue={goal?.unit} /></label>}
        </div>}
        <div className="event-dates">
          <label>Fecha de inicio<input type="date" name="start" min={minDay} max={maxDay} required defaultValue={goal?.startDay ?? year + '-01-01'} /></label>
          <label>Fecha límite<input type="date" name="end" min={minDay} max={maxDay} required defaultValue={goal?.endDay ?? year + '-12-31'} /></label>
        </div>
        {kind !== 'binary' && kind !== 'milestones' && <label className="goal-linear"><input name="linear" type="checkbox" defaultChecked={goal?.linear ?? false} /> Comparar con un ritmo lineal</label>}
      </fieldset>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button className="primary" disabled={busy}>Guardar objetivo</button>
      </div>
    </form>
  )
}
