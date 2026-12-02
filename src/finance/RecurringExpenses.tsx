import { useState } from 'react'
import { maxDay, minDay } from '../agenda/time'
import { dueInMonth } from './recurring'
import { parseCents, saveRecurring } from './storage'
import type { Movement, RecurringExpense } from './storage'

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' })
const formatDay = (day: string) => date.format(new Date(day + 'T00:00Z'))

export function RecurringExpenses({ recurring, movements, month, day, onChange, onRecord, blocked }: {
  recurring: RecurringExpense[]; movements: Movement[]; month: string; day: string
  onChange: () => void; onRecord: (movement: Movement) => void; blocked: boolean
}) {
  const [editor, setEditor] = useState<RecurringExpense | 'new'>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const existing = editor === 'new' ? undefined : editor

  async function save(item: () => RecurringExpense, editing: boolean) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await saveRecurring(item(), editing)
      setEditor(undefined)
      setMessage('Gasto recurrente guardado.')
      onChange()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'No se pudo guardar el gasto recurrente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="exchange finance-import">
      <summary>Gastos recurrentes</summary>
      <p>Los pagos previstos se usan para la estimación. Vincula cada cobro con su gasto recurrente para contarlo una sola vez.</p>
      <button type="button" className="secondary" disabled={busy || !!editor || blocked} onClick={() => { setError(''); setMessage(''); setEditor('new') }}>Nuevo gasto recurrente</button>
      {editor && (
        <form className="habit-editor goal-editor" onSubmit={event => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          const get = (name: string) => String(fields.get(name) ?? '').trim()
          void save(() => {
            if (!get('title')) throw new Error('Introduce un concepto.')
            const cents = parseCents(get('amount'))
            if (!cents) throw new Error('El importe debe ser mayor que cero.')
            return {
              id: existing?.id ?? crypto.randomUUID(), title: get('title'), category: get('category'), account: get('account'),
              cents, firstDay: get('firstDay'), frequency: get('frequency') === 'yearly' ? 'yearly' : 'monthly', active: existing?.active ?? true,
            }
          }, !!existing)
        }}>
          <fieldset className="fields" disabled={busy || blocked}>
            <label>Concepto recurrente<input autoFocus name="title" required maxLength={120} defaultValue={existing?.title} /></label>
            <div className="event-dates">
              <label>Importe recurrente en euros<input name="amount" required inputMode="decimal" maxLength={14} defaultValue={existing ? String(existing.cents / 100) : ''} /></label>
              <label>Frecuencia del cobro<select name="frequency" defaultValue={existing?.frequency ?? 'monthly'}><option value="monthly">Mensual</option><option value="yearly">Anual</option></select></label>
            </div>
            <div className="event-dates">
              <label>Fecha del primer cobro<input name="firstDay" required type="date" min={minDay} max={maxDay} defaultValue={existing?.firstDay ?? day} /></label>
              <label>Categoría del gasto recurrente<input name="category" maxLength={60} defaultValue={existing?.category} /></label>
            </div>
            <label>Cuenta del gasto recurrente<input name="account" maxLength={60} defaultValue={existing?.account} /></label>
          </fieldset>
          <div className="actions">
            <button type="button" className="secondary" disabled={busy} onClick={() => { setError(''); setEditor(undefined) }}>Cancelar</button>
            <button className="primary" disabled={busy || blocked}>Guardar gasto recurrente</button>
          </div>
        </form>
      )}
      <ul className="finance-category-limits">
        {recurring.map(item => {
          const linked = movements.find(movement => movement.recurringId === item.id)
          const due = dueInMonth(item, month)
          return <li key={item.id}>
            <div className="agenda-heading"><strong>{item.title}</strong><span>{eur.format(item.cents / 100)} · {item.frequency === 'monthly' ? 'Mensual' : 'Anual'}</span></div>
            <small>{linked ? `Registrado el ${formatDay(linked.day)}` : !item.active ? 'En pausa' : due ? `Previsto el ${formatDay(due)} · Pendiente` : 'Sin cobro previsto este mes'}</small>
            <div className="agenda-heading">
              <button type="button" className="secondary" disabled={busy || !!editor || blocked} onClick={() => { setError(''); setMessage(''); setEditor(item) }}>Editar recurrente {item.title}</button>
              <button type="button" className="secondary" disabled={busy || !!editor || blocked} onClick={() => void save(() => ({ ...item, active: !item.active }), true)}>{item.active ? 'Pausar' : 'Reanudar'} {item.title}</button>
              {item.active && due && !linked && <button type="button" className="secondary" disabled={busy || !!editor || blocked} onClick={() => onRecord({
                id: crypto.randomUUID(), title: item.title, day: due, cents: item.cents, category: item.category,
                account: item.account, kind: 'expense', notes: '', recurringId: item.id,
              })}>Registrar cobro de {item.title}</button>}
            </div>
          </li>
        })}
      </ul>
      {error && <p className="alert" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </details>
  )
}
