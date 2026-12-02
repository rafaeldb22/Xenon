import { useEffect, useState } from 'react'
import { fields, previewBankRows, readBankFile } from './csv'
import { readMapping, saveMapping } from './csvMappings'
import type { Mapping } from './csv'
import { financeDuplicates, importFinanceRows, labels, lastFinanceImport, readRules, undoFinanceImport } from './storage'
import type { ImportBatch } from './storage'

type BankFile = Awaited<ReturnType<typeof readBankFile>>
type Preview = Awaited<ReturnType<typeof previewBankRows>>
const currency = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

export function BankImport({ onChange, revision }: { onChange: () => void; revision: number }) {
  const [source, setSource] = useState<BankFile>()
  const [mapping, setMapping] = useState<Mapping>()
  const [account, setAccount] = useState('')
  const [preview, setPreview] = useState<Preview>()
  const [duplicates, setDuplicates] = useState(new Set<string>())
  const [excluded, setExcluded] = useState(new Set<string>())
  const [last, setLast] = useState<ImportBatch | null>(null)
  const [undoing, setUndoing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const rows = preview?.rows.filter(row => !duplicates.has(row.fingerprint) && !excluded.has(row.fingerprint)) ?? []

  useEffect(() => {
    let active = true
    lastFinanceImport().then(value => { if (active) setLast(value) }).catch(() => {
      if (active) setError('No se pudo consultar el último lote.')
    })
    return () => { active = false }
  }, [revision])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try { await action() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'No se pudo completar la operación.') }
    finally { setBusy(false) }
  }

  return (
    <details className="exchange finance-import">
      <summary>Importar extracto CSV</summary>
      <p>Selecciona un archivo local y revisa los movimientos antes de guardarlos.</p>
      <label className="exchange-file">Archivo CSV del banco<input type="file" accept=".csv,text/csv,.tsv" disabled={busy} onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setSource(undefined)
        setPreview(undefined)
        void run(async () => {
          const parsed = await readBankFile(file)
          setSource(parsed)
          const remembered = await readMapping(parsed.signature, parsed.headers.length)
          setMapping(remembered ?? parsed.mapping)
          if (remembered) setMessage('Se recuperaron las columnas guardadas para este formato.')
        })
      }} /></label>
      {source && mapping && (
        <fieldset className="fields finance-mapping" disabled={busy}>
          {(Object.keys(fields) as (keyof Mapping)[]).map(field => (
            <label key={field}>{fields[field]}<select value={mapping[field]} onChange={event => {
              setPreview(undefined)
              setMapping({ ...mapping, [field]: Number(event.target.value) })
            }}>
              <option value={-1}>Sin asociar</option>
              {source.headers.map((header, index) => <option key={index} value={index}>{header || `Columna ${index + 1}`}</option>)}
            </select></label>
          ))}
          <label>Cuenta si falta en el archivo<input maxLength={60} value={account} onChange={event => { setAccount(event.target.value); setPreview(undefined) }} /></label>
          <button type="button" className="secondary" onClick={() => void run(async () => {
            await saveMapping(source.signature, mapping)
            setMessage('Columnas guardadas para próximos extractos de este formato.')
          })}>Recordar columnas</button>
          <button type="button" className="secondary" onClick={() => void run(async () => {
            const result = await previewBankRows(source, mapping, account, await readRules())
            setDuplicates(new Set(await financeDuplicates(result.rows.map(row => row.fingerprint))))
            setExcluded(new Set())
            setPreview(result)
          })}>Previsualizar CSV</button>
        </fieldset>
      )}
      {preview && (
        <>
          <p>{preview.rows.length} válidos · {duplicates.size} ya importados · {preview.errors.length} con error</p>
          {preview.errors.length > 0 && <details className="goal-history"><summary>Revisar errores del extracto</summary>
            <ul>{preview.errors.map(row => <li key={row.line}>Fila {row.line}: {row.message}</li>)}</ul>
          </details>}
          <ul className="exchange-list">
            {preview.rows.map(({ line, fingerprint, movement }) => (
              <li key={fingerprint}><label>
                <input type="checkbox" disabled={busy || duplicates.has(fingerprint)} checked={!duplicates.has(fingerprint) && !excluded.has(fingerprint)} onChange={event => {
                  const next = new Set(excluded)
                  if (event.target.checked) next.delete(fingerprint)
                  else next.add(fingerprint)
                  setExcluded(next)
                }} />
                <span><strong>{movement.title}</strong><small>Fila {line} · {movement.day} · {labels[movement.kind]} · {currency.format(movement.cents / 100)}{movement.category && (' · ' + movement.category)}{duplicates.has(fingerprint) && ' · Ya importado'}</small></span>
              </label>
              {!duplicates.has(fingerprint) && <label className="csv-row-category">
                Categoría de {movement.title}
                <input maxLength={60} disabled={busy} value={movement.category} onChange={event => {
                  setPreview({
                    ...preview,
                    rows: preview.rows.map(row => row.fingerprint === fingerprint
                      ? { ...row, movement: { ...row.movement, category: event.target.value } } : row),
                  })
                }} />
              </label>}
              </li>
            ))}
          </ul>
          <button type="button" className="primary" disabled={busy || !rows.length} onClick={() => void run(async () => {
            const result = await importFinanceRows(rows.map(({ movement, fingerprint }) => ({ movement, fingerprint })))
            setPreview(undefined)
            setMessage(`Movimientos importados: ${result.imported}.`)
            onChange()
          })}>Importar movimientos ({rows.length})</button>
        </>
      )}
      {last && !undoing && <button type="button" disabled={busy} className="secondary finance-undo" onClick={() => { setUndoing(true); setMessage(''); setError('') }}>Deshacer el último lote ({last.imported})</button>}
      {last && undoing && <div className="habit-editor">
        <p>¿Quitar {last.imported} movimientos del último lote? Los movimientos que hayas editado se conservarán.</p>
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => setUndoing(false)}>Cancelar</button>
          <button type="button" className="secondary event-delete" disabled={busy} onClick={() => void run(async () => {
            await undoFinanceImport(last.id)
            setUndoing(false)
            setPreview(undefined)
            setMessage('Lote deshecho.')
            onChange()
          })}>Confirmar deshacer lote</button>
        </div>
      </div>}
      {error && <p className="alert" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </details>
  )
}
