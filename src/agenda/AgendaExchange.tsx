import { useState } from 'react'
import { ArrowDownToLine, FileUp, Link2 } from 'lucide-react'
import { exchangeSchema, maxEvents, readPackage } from './exchange'
import type { ExchangePackage } from './exchange'
import { importEvents } from './storage'
import type { AgendaEvent } from './storage'
import { localInput } from './time'

function EventSelection({ events, selection, select, disabled }: {
  events: AgendaEvent[]; selection: string[]; select: (ids: string[]) => void; disabled?: boolean
}) {
  return (
    <ul className="exchange-list">
      {events.map(event => (
        <li key={event.id}>
          <label>
            <input type="checkbox" disabled={disabled} checked={selection.includes(event.id)} onChange={change =>
              select(change.target.checked ? [...selection, event.id] : selection.filter(id => id !== event.id))
            } />
            <span><strong>{event.title}</strong><small>{localInput(event.startMs).replace('T', ' · ')}</small></span>
          </label>
        </li>
      ))}
    </ul>
  )
}

export function AgendaExchange({ events, day, onImport }: {
  events: AgendaEvent[]; day: string; onImport: () => void
}) {
  const [outgoing, setOutgoing] = useState<string[]>([])
  const [incoming, setIncoming] = useState<ExchangePackage>()
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const chosen = events.filter(event => outgoing.includes(event.id))

  async function preview(file: File) {
    setIncoming(undefined)
    setSelected([])
    setError('')
    setStatus('')
    setBusy(true)
    try {
      const packet = await readPackage(file)
      setIncoming(packet)
      setSelected(packet.events.map(event => event.id))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo leer el archivo.')
    } finally {
      setBusy(false)
    }
  }

  async function confirmImport(packet: ExchangePackage) {
    setBusy(true)
    setError('')
    setStatus('')
    const toImport = packet.events.filter(event => selected.includes(event.id))
    try {
      const added = await importEvents(packet.source, toImport)
      setStatus(`Importados: ${added}. Ya existentes: ${toImport.length - added}.`)
      setIncoming(undefined)
      onImport()
    } catch {
      setError('No se pudo guardar el paquete en la agenda.')
    } finally {
      setBusy(false)
    }
  }

  function download() {
    const packet = exchangeSchema.parse({ format: 'xenon-exchange', version: 1, kind: 'agenda', source: 'xenon', events: chosen })
    const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `xenon-agenda-${day}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <details className="exchange">
      <summary><Link2 size={16} aria-hidden="true" /> Intercambio con Oganesson TakeNotes</summary>
      <p>Intercambia eventos mediante un archivo local en formato Xenon v1. Oganesson necesita admitir ese formato para usarlo.</p>
      <div className="exchange-grid">
        <section aria-label="Exportar eventos">
          <h3>Exportar eventos</h3>
          {events.length > 0 ? <EventSelection events={events} selection={outgoing} select={setOutgoing} /> : <p>El día seleccionado está vacío.</p>}
          {chosen.length > maxEvents && <p role="alert">Selecciona hasta {maxEvents} eventos.</p>}
          <button type="button" className="secondary exchange-action" disabled={!chosen.length || chosen.length > maxEvents} onClick={download}><ArrowDownToLine size={16} /> Descargar JSON</button>
        </section>
        <section aria-label="Importar eventos">
          <h3>Importar eventos</h3>
          <label className="exchange-file"><FileUp size={16} aria-hidden="true" /> Archivo de intercambio
            <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void preview(file)
            }} />
          </label>
          {incoming && (
            <>
              <p>Origen declarado: {incoming.source === 'xenon' ? 'Xenon' : 'Oganesson TakeNotes'}. Revisa la selección antes de importar.</p>
              <EventSelection events={incoming.events} selection={selected} select={setSelected} disabled={busy} />
              <button type="button" className="primary" disabled={busy || !selected.length} onClick={() => void confirmImport(incoming)}>Importar selección ({selected.length})</button>
            </>
          )}
          {error && <p className="alert" role="alert">{error}</p>}
          {status && <p className="notice" role="status">{status}</p>}
        </section>
      </div>
    </details>
  )
}
