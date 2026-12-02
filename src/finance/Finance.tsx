import { useEffect, useState } from 'react'
import { Pencil, Plus, Wallet } from 'lucide-react'
import { maxDay, minDay } from '../agenda/time'
import { deleteMovement, labels, parseCents, readMonth, readRecurring, saveMovement, setBudget, validMonth } from './storage'
import type { FinanceMonth, Movement, RecurringExpense } from './storage'
import { RecurringExpenses } from './RecurringExpenses'
import { dueInMonth } from './recurring'
import { CategoryRules } from './CategoryRules'
import { CategoryBudgets } from './CategoryBudgets'
import { FinanceTrend } from './FinanceTrend'
import { exportMonthCsv } from './export'
import { BankImport } from './BankImport'

const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const dayFormat = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' })
const money = (cents: number) => euro.format(cents / 100)
const dateLabel = (day: string) => dayFormat.format(new Date(day + 'T00:00Z'))

function FinanceSummary({ data, month, today }: { data: FinanceMonth; month: string; today: string }) {
  const sums = { expense: 0, income: 0, refund: 0, transfer: 0 }
  const categories = new Map<string, number>()
  for (const movement of data.movements) {
    sums[movement.kind] += movement.cents
    if (movement.kind === 'expense' || movement.kind === 'refund') {
      const key = movement.category || 'Sin categoría'
      categories.set(key, (categories.get(key) ?? 0) + movement.cents * (movement.kind === 'refund' ? -1 : 1))
    }
  }
  const spent = sums.expense - sums.refund
  const remaining = data.budget === null ? null : data.budget - spent
  const monthEnd = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)
  const daysLeft = today.startsWith(month + '-') ? new Date(monthEnd).getUTCDate() - Number(today.slice(8)) : null
  return (
    <>
      {!data.movements.length && <p>Todavía no hay movimientos registrados.</p>}
      <dl className="finance-summary">
        {data.movements.length > 0 && (
          <>
            <div><dt>Ingresos</dt><dd>{money(sums.income)}</dd></div>
            <div><dt>Gasto neto</dt><dd>{money(spent)}</dd></div>
            <div><dt>Balance del mes</dt><dd>{money(sums.income - spent)}</dd></div>
          </>
        )}
        {data.budget !== null && <div><dt>Presupuesto</dt><dd>{money(data.budget)}</dd></div>}
        {remaining !== null && <div><dt>{remaining < 0 ? 'Presupuesto superado por' : 'Presupuesto restante'}</dt><dd className={remaining < 0 ? 'finance-over' : ''}>{money(Math.abs(remaining))}</dd></div>}
        {daysLeft !== null && remaining !== null && <div><dt>Días restantes del mes</dt><dd>{daysLeft}</dd></div>}
        {!!daysLeft && remaining !== null && remaining > 0 && <div><dt>Disponible por día restante</dt><dd>{money(Math.floor(remaining / daysLeft))}</dd></div>}
      </dl>
      {data.budget !== null && data.budget > 0 && <progress className="finance-budget-bar" aria-label="Uso del presupuesto" max={data.budget} value={Math.max(0, Math.min(spent, data.budget))} />}
      {categories.size > 0 && <details className="goal-history finance-categories"><summary>Gasto neto por categoría</summary>
        <ul>{[...categories.entries()].sort((a, b) => b[1] - a[1]).map(([category, cents]) => <li key={category}><span>{category}</span><strong>{money(cents)}</strong></li>)}</ul>
      </details>}
    </>
  )
}

export function Finance({ today, full = false }: { today: string; full?: boolean }) {
  const [recurring, setRecurring] = useState<RecurringExpense[]>()
  const [recurringError, setRecurringError] = useState(false)
  const [recurringRevision, retryRecurring] = useState(0)
  const [picked, setPicked] = useState('')
  const month = picked || today.slice(0, 7)
  const [result, setResult] = useState<{ month: string; data: FinanceMonth }>()
  const data = result?.month === month ? result.data : undefined
  const [editor, setEditor] = useState<'new' | Movement | { draft: Movement }>()
  const [deleting, setDeleting] = useState<Movement>()
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [kind, setKind] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [revision, retry] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    readMonth(month).then(
      data => { if (active) setResult({ month, data }) },
      () => { if (active) setError('No se pudo cargar el mes.') },
    )
    return () => { active = false }
  }, [month, revision])

  useEffect(() => {
    let active = true
    readRecurring().then(items => { if (active) { setRecurring(items); setRecurringError(false) } }).catch(() => {
      if (active) setRecurringError(true)
    })
    return () => { active = false }
  }, [recurringRevision])

  async function mutate(action: () => Promise<void>, finish: () => void, success: string) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      finish()
      setMessage(success)
      try {
        setResult({ month, data: await readMonth(month) })
        retry(value => value + 1)
      } catch {
        setResult(undefined)
        setError('El cambio se guardó, pero no se pudo volver a cargar el mes.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar el cambio.')
    } finally {
      setBusy(false)
    }
  }

  const filtered = data?.movements.filter(item =>
    (!kind || item.kind === kind) &&
    [item.title, item.category, item.account].some(field => field.toLocaleLowerCase('es-ES').includes(filter.trim().toLocaleLowerCase('es-ES')))
  )
  const selectedDay = today.startsWith(month + '-') ? today : month + '-01'
  const locked = busy || !!editor || !!deleting || budgetOpen

  return (
    <section className="card widget finance" aria-label={full ? 'Movimientos y presupuesto' : 'Finanzas del mes'}>
      <div className="agenda-heading">
        <h2><Wallet size={16} aria-hidden="true" />{full ? 'Movimientos y presupuesto' : 'Finanzas del mes'}</h2>
        {full ? <label className="priority-history">Mes de finanzas<input type="month" min="1970-01" max="9998-12" value={month} disabled={locked} onChange={event => {
          const value = event.target.value
          if (validMonth(value)) {
            setPicked(value === today.slice(0, 7) ? '' : value)
            setError('')
            setMessage('')
          }
        }} /></label> : <a className="finance-link" href="#finanzas">Abrir finanzas</a>}
      </div>
      {error && <p className="alert" role="alert">{error} {!data && <button className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button>}</p>}
      {message && <p className="notice" role="status">{message}</p>}
      {!data && !error && <p role="status">Cargando finanzas…</p>}
      {data && <FinanceSummary data={data} month={month} today={today} />}
      {data && <FinanceTrend data={data} month={month} today={today} recurring={recurring} />}
      {full && data && (
        <>
          <div className="agenda-heading finance-actions">
            <button type="button" className="primary add-event" disabled={locked} onClick={() => { setError(''); setMessage(''); setEditor('new') }}><Plus size={16} aria-hidden="true" /> Nuevo movimiento</button>
            <button type="button" className="secondary" disabled={locked} onClick={() => { setError(''); setMessage(''); setBudgetOpen(true) }}>{data.budget === null ? 'Fijar presupuesto' : 'Editar presupuesto'}</button>
            {data.movements.length > 0 && <button className="secondary" type="button" disabled={locked} onClick={() => exportMonthCsv(month, data.movements)}>Exportar CSV del mes</button>}
          </div>
          {budgetOpen && (
            <form className="habit-editor goal-editor" onSubmit={event => {
              event.preventDefault()
              const value = String(new FormData(event.currentTarget).get('budget') ?? '').trim()
              void mutate(async () => setBudget(month, value ? parseCents(value) : null), () => setBudgetOpen(false), 'Presupuesto actualizado.')
            }}>
              <fieldset disabled={busy} className="fields">
                <label>Presupuesto mensual en euros <input name="budget" autoFocus inputMode="decimal" maxLength={14} defaultValue={data.budget === null ? '' : String(data.budget / 100)} /></label>
                {data.budget !== null && <small>Deja el importe en blanco para quitar el presupuesto de este mes.</small>}
              </fieldset>
              <div className="actions">
                <button type="button" className="secondary" disabled={busy} onClick={() => { setBudgetOpen(false); setError('') }}>Cancelar</button>
                <button className="primary" disabled={busy}>Guardar presupuesto</button>
              </div>
            </form>
          )}
          {editor && (
            <MovementForm existing={editor === 'new' ? undefined : 'draft' in editor ? editor.draft : editor} day={selectedDay} recurring={recurring ?? []} busy={busy} cancel={() => { setEditor(undefined); setError('') }} save={build => {
              void mutate(async () => saveMovement(build(), editor !== 'new' && !('draft' in editor)), () => setEditor(undefined), 'Movimiento guardado.')
            }} />
          )}
          {data.movements.length > 0 && (
            <>
              <div className="finance-filters fields">
                <label>Buscar movimientos<input type="search" value={filter} onChange={event => setFilter(event.target.value)} /></label>
                <label>Filtrar por tipo<select value={kind} onChange={event => setKind(event.target.value)}><option value="">Todos</option>
                  {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select></label>
              </div>
              {filtered?.length ? <ul className="finance-movements">
                {filtered.map(item => (
                  <li key={item.id}>
                    <div className="finance-movement-title"><strong>{item.title}</strong><small>{[dateLabel(item.day), labels[item.kind], item.category, item.account].filter(Boolean).join(' · ')}</small>
                      {item.notes && <small>{item.notes}</small>}
                    </div>
                    <strong>{item.kind === 'expense' ? '−' : item.kind === 'transfer' ? '' : '+'}{money(item.cents)}</strong>
                    <button className="icon-button" disabled={locked} aria-label={`Editar ${item.title}`} onClick={() => { setError(''); setMessage(''); setEditor(item) }}><Pencil size={15} /></button>
                    <button className="secondary" disabled={locked} onClick={() => { setError(''); setMessage(''); setDeleting(item) }} aria-label={`Borrar ${item.title}`}>Borrar…</button>
                  </li>
                ))}
              </ul> : <p>No hay movimientos que coincidan con el filtro.</p>}
            </>
          )}
          {recurringError && <p role="alert">No se pudieron cargar los gastos recurrentes. <button className="secondary" onClick={() => retryRecurring(value => value + 1)}>Reintentar</button></p>}
          {recurring && <RecurringExpenses key={'recurring-' + month} month={month} day={selectedDay} recurring={recurring} movements={data.movements}
            onChange={() => retryRecurring(value => value + 1)} blocked={locked} onRecord={draft => {
              setError(''); setMessage(''); setEditor({ draft })
            }} />}
          <CategoryBudgets key={'category-' + month} month={month} data={data} onChange={() => retry(value => value + 1)} />
          <CategoryRules />
          <BankImport revision={revision} onChange={() => retry(value => value + 1)} />
          {deleting && (
            <section className="habit-editor" aria-label="Confirmar borrado de movimiento">
              <p>¿Borrar «{deleting.title}»?</p>
              <div className="actions">
                <button autoFocus className="secondary" disabled={busy} onClick={() => setDeleting(undefined)}>Cancelar borrado</button>
                <button className="secondary event-delete" disabled={busy} onClick={() => void mutate(() => deleteMovement(deleting.id), () => setDeleting(undefined), 'Movimiento borrado.')}>Confirmar borrado</button>
              </div>
            </section>
          )}
        </>
      )}
    </section>
  )
}

function MovementForm({ existing, day, recurring, busy, save, cancel }: {
  existing?: Movement; day: string; recurring: RecurringExpense[]; busy: boolean; save: (movement: () => Movement) => void; cancel: () => void
}) {
  const [movementDay, setMovementDay] = useState(existing?.day ?? day)
  const [movementKind, setMovementKind] = useState(existing?.kind ?? 'expense')
  const [link, setLink] = useState(existing?.recurringId ?? '')
  const available = recurring.filter(item => (item.active && dueInMonth(item, movementDay.slice(0, 7))) || item.id === existing?.recurringId)
  const selected = available.some(item => item.id === link) || (link && link === existing?.recurringId) ? link : ''
  return (
    <form className="habit-editor goal-editor" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const get = (name: string) => String(fields.get(name) ?? '').trim()
      save(() => {
        if (!get('title')) throw new Error('Introduce un concepto.')
        const cents = parseCents(get('amount'))
        if (!cents) throw new Error('El importe debe ser mayor que cero.')
        return {
          id: existing?.id ?? crypto.randomUUID(), title: get('title'), day: get('day'), kind: get('kind') as Movement['kind'], cents,
          category: get('category'), account: get('account'), notes: get('notes'), recurringId: movementKind === 'expense' ? selected || null : null,
        }
      })
    }}>
      <fieldset className="fields" disabled={busy}>
        <label>Concepto<input name="title" autoFocus required maxLength={120} defaultValue={existing?.title} /></label>
        <div className="event-dates">
          <label>Importe en euros<input name="amount" required inputMode="decimal" maxLength={14} defaultValue={existing ? String(existing.cents / 100) : ''} /></label>
          <label>Tipo de movimiento<select name="kind" value={movementKind} onChange={event => setMovementKind(event.target.value as Movement['kind'])}>
            {Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        </div>
        <div className="event-dates">
          <label>Fecha del movimiento<input name="day" type="date" min={minDay} max={maxDay} required value={movementDay} onChange={event => setMovementDay(event.target.value)} /></label>
          <label>Categoría del movimiento<input name="category" maxLength={60} defaultValue={existing?.category} /></label>
        </div>
        {movementKind === 'expense' && (available.length > 0 || existing?.recurringId) && <label>Vincular a gasto recurrente
          <select value={selected} onChange={event => setLink(event.target.value)}>
            <option value="">Sin vincular</option>
            {available.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            {existing?.recurringId && !available.some(item => item.id === existing.recurringId) && <option value={existing.recurringId}>Vínculo existente</option>}
          </select>
        </label>}
        <label>Cuenta<input name="account" maxLength={60} defaultValue={existing?.account} /></label>
        <label>Observaciones<textarea name="notes" rows={2} maxLength={1000} defaultValue={existing?.notes} /></label>
      </fieldset>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
        <button className="primary" disabled={busy}>Guardar movimiento</button>
      </div>
    </form>
  )
}
