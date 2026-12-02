import { useState } from 'react'
import { parseCents, setCategoryBudget } from './storage'
import type { FinanceMonth } from './storage'

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const money = (value: number) => eur.format(value / 100)

export function CategoryBudgets({ data, month, onChange }: { data: FinanceMonth; month: string; onChange: () => void }) {
  const [category, setCategory] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const existing = data.categoryBudgets.find(item => item.category === category.trim())
  const known = [...new Set([...data.movements.map(item => item.category), ...data.categoryBudgets.map(item => item.category)].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es-ES'))
  const spent = new Map<string, number>()
  for (const item of data.movements) {
    if (item.kind !== 'expense' && item.kind !== 'refund') continue
    spent.set(item.category, (spent.get(item.category) ?? 0) + (item.kind === 'expense' ? item.cents : -item.cents))
  }

  return (
    <details className="exchange finance-import">
      <summary>Presupuestos por categoría</summary>
      {data.categoryBudgets.length > 0 && <ul className="finance-category-limits">
        {[...data.categoryBudgets].sort((a, b) => a.category.localeCompare(b.category, 'es-ES')).map(item => {
          const used = spent.get(item.category) ?? 0
          const remaining = item.cents - used
          return <li key={item.category}>
            <div className="agenda-heading"><strong>{item.category}</strong>
              <button type="button" className="secondary" disabled={busy} onClick={() => {
                setCategory(item.category); setAmount(String(item.cents / 100)); setMessage(''); setError('')
              }}>Editar límite de {item.category}</button></div>
            <span>{money(used)} / {money(item.cents)}</span>
            {item.cents > 0 && <progress className="finance-budget-bar" aria-label={`Uso del presupuesto de ${item.category}`} max={item.cents} value={Math.max(0, Math.min(used, item.cents))} />}
            <small className={remaining < 0 ? 'finance-over' : ''}>{remaining < 0 ? `Límite superado por ${money(-remaining)}` : `Restante: ${money(remaining)}`}</small>
          </li>
        })}
      </ul>}
      <form className="habit-editor goal-editor" onSubmit={async event => {
        event.preventDefault()
        setBusy(true)
        setError('')
        setMessage('')
        try {
          if (!category.trim()) throw new Error('Introduce una categoría.')
          if (!amount.trim() && !existing) throw new Error('Introduce un límite mensual.')
          await setCategoryBudget(month, category, amount.trim() ? parseCents(amount) : null)
          setCategory('')
          setAmount('')
          setMessage('Límite de categoría actualizado.')
          onChange()
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'No se pudo guardar el límite.')
        } finally {
          setBusy(false)
        }
      }}>
        <fieldset className="fields finance-mapping" disabled={busy}>
          <label>Categoría del presupuesto<input required list="finance-categories" maxLength={60} value={category} onChange={event => setCategory(event.target.value)} />
            <datalist id="finance-categories">{known.map(name => <option key={name} value={name} />)}</datalist>
          </label>
          <label>Límite en euros<input inputMode="decimal" maxLength={14} value={amount} onChange={event => setAmount(event.target.value)} /></label>
        </fieldset>
        {existing && <p>Deja el importe en blanco para quitar este límite.</p>}
        <button className="primary" disabled={busy}>Guardar límite de categoría</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </details>
  )
}
