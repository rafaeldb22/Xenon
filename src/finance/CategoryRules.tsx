import { useEffect, useState } from 'react'
import { normalizeRule, readRules, saveRule } from './storage'
import type { CategoryRule } from './storage'

export function CategoryRules() {
  const [list, setList] = useState<CategoryRule[]>()
  const [pattern, setPattern] = useState('')
  const [category, setCategory] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [revision, retry] = useState(0)

  useEffect(() => {
    let active = true
    readRules().then(rules => { if (active) setList(rules) }).catch(() => {
      if (active) setError('No se pudieron leer las reglas.')
    })
    return () => { active = false }
  }, [revision])

  async function change(input: string, value: string | null) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      if (!normalizeRule(input) || (value !== null && !value.trim())) throw new Error('Introduce un texto y una categoría.')
      await saveRule(input, value)
      setPattern('')
      setCategory('')
      setDeleting('')
      setStatus(value === null ? 'Regla quitada.' : 'Regla guardada.')
      try {
        setList(await readRules())
      } catch {
        setList(undefined)
        setError('El cambio se guardó, pero no se pudo volver a cargar la lista.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar la regla.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="exchange finance-import">
      <summary>Reglas de categorización</summary>
      <p>Durante la vista previa del CSV, Xenon aplica la coincidencia más larga al concepto si el archivo omite la categoría.</p>
      {list && <ul className="finance-category-limits">
        {list.map(rule => <li key={rule.pattern}>
          <div className="agenda-heading"><span>{rule.pattern} → <strong>{rule.category}</strong></span>
            <div className="actions">
              <button type="button" className="secondary" disabled={busy || !!deleting} aria-label={`Editar regla ${rule.pattern}`} onClick={() => {
                setPattern(rule.pattern); setCategory(rule.category); setStatus(''); setError('')
              }}>Editar</button>
              <button type="button" className="secondary" disabled={busy || !!deleting} aria-label={`Quitar regla ${rule.pattern}`} onClick={() => {
                setDeleting(rule.pattern); setStatus(''); setError('')
              }}>Quitar…</button>
            </div>
          </div>
          {deleting === rule.pattern && <div>
            <p>¿Quitar la regla «{rule.pattern}»?</p>
            <div className="actions">
              <button type="button" className="secondary" disabled={busy} onClick={() => setDeleting('')}>Cancelar</button>
              <button type="button" className="secondary event-delete" disabled={busy} onClick={() => void change(rule.pattern, null)}>Confirmar quitar regla</button>
            </div>
          </div>}
        </li>)}
      </ul>}
      <form className="habit-editor goal-editor" onSubmit={event => { event.preventDefault(); void change(pattern, category) }}>
        <fieldset className="fields finance-mapping" disabled={busy || !!deleting || !list}>
          <label>Si el concepto contiene<input value={pattern} required maxLength={120} onChange={event => setPattern(event.target.value)} /></label>
          <label>Categoría que se aplicará<input value={category} required maxLength={60} onChange={event => setCategory(event.target.value)} /></label>
        </fieldset>
        <button className="primary" disabled={busy || !!deleting || !list}>Guardar regla</button>
      </form>
      {error && <p className="alert" role="alert">{error} {!list && <button className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button>}</p>}
      {status && <p className="notice" role="status">{status}</p>}
    </details>
  )
}
