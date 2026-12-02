import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, NotebookPen } from 'lucide-react'
import { adjacentDay, minDay } from '../agenda/time'
import { bodyLimit, deleteJournal, listJournal, pageSize, readJournal, saveJournal, titleLimit } from './storage'
import type { JournalEntry, JournalSummary } from './storage'
import './journal.css'

const longDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'full', timeZone: 'UTC' })
const shortDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' })
const displayDay = (day: string, format: Intl.DateTimeFormat) => format.format(new Date(day + 'T00:00Z'))

export function JournalShortcut() {
  return <section className="card widget journal" aria-label="Diario">
    <h2><NotebookPen size={16} aria-hidden="true" />Diario</h2>
    <a className="finance-link" href="#diario">Abrir diario</a>
  </section>
}

type Props = {
  day: string
  today: string
  select: (day: string) => void
  draft?: JournalEntry
  changeDraft: (entry: JournalEntry | undefined) => void
}

export function Journal({ day, today, select, draft, changeDraft }: Props) {
  const [snapshot, setSnapshot] = useState<{ day: string; entry: JournalEntry | null }>()
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const [archiveRevision, setArchiveRevision] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const confirmDialog = useRef<HTMLDialogElement>(null)
  const saved = snapshot?.day === day ? snapshot.entry : undefined
  const value = draft ?? saved ?? { day, title: '', body: '' }
  const changed = !!draft && (draft.title !== (saved?.title ?? '') || draft.body !== (saved?.body ?? ''))

  function edit(field: 'title' | 'body', text: string) {
    const updated = { ...value, [field]: text }
    changeDraft(updated.title === (saved?.title ?? '') && updated.body === (saved?.body ?? '') ? undefined : updated)
  }

  useEffect(() => {
    let active = true
    readJournal(day).then(
      entry => { if (active) setSnapshot({ day, entry }) },
      () => { if (active) setLoadError('No se pudo leer la entrada.') },
    )
    return () => { active = false }
  }, [day, retry])

  useEffect(() => { if (confirming) confirmDialog.current?.showModal() }, [confirming])

  function choose(next: string) {
    if (!next || next === day || next < minDay || next > today) return
    setLoadError('')
    setNotice('')
    select(next)
  }

  async function apply(remove: boolean) {
    setBusy(true)
    setNotice('')
    setLoadError('')
    setConfirming(false)
    try {
      let entry: JournalEntry | null = null
      if (remove) await deleteJournal(day)
      else entry = await saveJournal(value)
      setSnapshot({ day, entry })
      changeDraft(undefined)
      setArchiveRevision(revision => revision + 1)
      setNotice(remove ? 'Entrada borrada.' : 'Entrada guardada.')
    } catch (reason) {
      setLoadError(typeof reason === 'string' ? reason : reason instanceof Error ? reason.message : 'No se pudo actualizar la entrada.')
    } finally { setBusy(false) }
  }

  return <>
    <header className="page-heading"><h1>Diario</h1></header>
    <div className="journal-layout">
      <div className="journal-grid">
        <section className="card journal-paper" aria-label="Entrada del día">
          <div className="journal-toolbar">
            <label className="journal-date"><CalendarDays size={16} aria-hidden="true" />
              <input aria-label="Fecha de la entrada" type="date" min={minDay} max={today} value={day}
                disabled={busy} onChange={event => choose(event.target.value)} />
            </label>
            <div className="journal-nav">
              <button type="button" className="icon-button" aria-label="Día anterior" disabled={busy || day <= minDay} onClick={() => choose(adjacentDay(day, -1))}><ChevronLeft size={17} /></button>
              <button type="button" className="icon-button" aria-label="Día siguiente" disabled={busy || day >= today} onClick={() => choose(adjacentDay(day, 1))}><ChevronRight size={17} /></button>
              <button type="button" className="secondary" disabled={busy || day === today} onClick={() => choose(today)}>Volver a hoy</button>
            </div>
          </div>
          <h2 className="journal-heading"><time dateTime={day}>{displayDay(day, longDate)}</time></h2>
          {loadError && <p className="alert" role="alert">{loadError}</p>}
          {saved === undefined && (loadError
            ? <button className="secondary" onClick={() => { setLoadError(''); setRetry(count => count + 1) }}>Reintentar</button>
            : <p role="status">Abriendo entrada…</p>)}
          {saved !== undefined && <form onSubmit={event => { event.preventDefault(); void apply(false) }}>
            <fieldset className="fields journal-fields" disabled={busy}>
              <label>Título <span>Opcional</span>
                <input maxLength={titleLimit} value={value.title} onChange={event => edit('title', event.target.value)} />
              </label>
              <label>Entrada
                <textarea rows={9} required maxLength={bodyLimit} placeholder="¿Qué quieres recordar de este día?"
                  value={value.body} onChange={event => edit('body', event.target.value)} />
              </label>
            </fieldset>
            <div className="journal-actions">
              {saved && <button type="button" className="secondary event-delete" disabled={busy} onClick={() => setConfirming(true)}>Borrar entrada…</button>}
              <div>
                {changed && <small className="journal-unsaved">Cambios sin guardar</small>}
                <button className="primary" disabled={busy || !changed || !value.body.trim()}>Guardar entrada</button>
              </div>
            </div>
          </form>}
          {notice && <p className="notice" role="status">{notice}</p>}
        </section>
        <JournalArchive day={day} busy={busy} revision={archiveRevision} select={choose} />
      </div>
    </div>
    {confirming && <dialog ref={confirmDialog} className="journal-confirm" aria-labelledby="journal-confirm-title"
      onCancel={event => { event.preventDefault(); setConfirming(false) }}>
      <h2 id="journal-confirm-title">¿Borrar la entrada?</h2>
      <p>Se borrará la entrada del <time dateTime={day}>{displayDay(day, shortDate)}</time>.</p>
      <div className="actions">
        <button type="button" className="secondary" autoFocus onClick={() => setConfirming(false)}>Cancelar</button>
        <button type="button" className="secondary event-delete" onClick={() => void apply(true)}>Borrar entrada</button>
      </div>
    </dialog>}
  </>
}

function JournalArchive({ day, busy, revision, select }: { day: string; busy: boolean; revision: number; select: (day: string) => void }) {
  const [cursors, setCursors] = useState<string[]>([])
  const [items, setItems] = useState<JournalSummary[]>()
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const before = cursors.at(-1)

  useEffect(() => {
    let active = true
    listJournal(before).then(
      rows => { if (active) setItems(rows) },
      () => { if (active) setError(true) },
    )
    return () => { active = false }
  }, [before, revision, retry])

  return <section className="card journal-archive" aria-labelledby="journal-archive-title">
    <h2 id="journal-archive-title">Historial</h2>
    {error ? <><p role="alert">No se pudo cargar el historial.</p>
      <button className="secondary" onClick={() => { setError(false); setRetry(count => count + 1) }}>Reintentar</button></>
      : !items ? <p role="status">Cargando historial…</p>
      : !items.length ? <p>{before ? 'No hay más entradas en esta página.' : 'Todavía no hay entradas.'}</p>
      : <ul>{items.slice(0, pageSize).map(item => <li key={item.day}>
        <button type="button" aria-current={day === item.day ? 'date' : undefined} disabled={busy} onClick={() => select(item.day)}>
          <strong>{item.title || 'Entrada sin título'}</strong>
          <time dateTime={item.day}>{displayDay(item.day, shortDate)}</time>
        </button>
      </li>)}</ul>}
    {(before || (items && items.length > pageSize)) && <div className="journal-pagination">
      {before && <button type="button" className="secondary" onClick={() => {
        setItems(undefined); setError(false); setCursors(stack => stack.slice(0, -1))
      }}>Más recientes</button>}
      {items && items.length > pageSize && <button type="button" className="secondary" onClick={() => {
        setCursors(stack => [...stack, items[pageSize - 1].day]); setItems(undefined)
      }}>Más antiguas</button>}
    </div>}
  </section>
}
