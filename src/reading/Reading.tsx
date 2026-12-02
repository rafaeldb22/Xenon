import { useEffect, useState } from 'react'
import { BookOpen, LibraryBig, Plus } from 'lucide-react'
import { adjacentDay, maxDay, minDay } from '../agenda/time'
import { readLibrary, recordSession, saveBook, saveGoal, undoSession } from './storage'
import type { Book, Details, Library, Session } from './storage'

const date = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', dateStyle: 'medium' })
const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const dayMs = 86_400_000
const showDate = (day: string) => date.format(new Date(day + 'T00:00Z'))
const shelfColors = ['violet', 'blue', 'green', 'amber', 'rose']
const shelfColor = (book: Book) => shelfColors[parseInt(book.id.slice(0, 2), 16) % shelfColors.length]

type Editor = { kind: 'new' | 'goal' }
  | { kind: 'book' | 'session'; book: Book }
  | { kind: 'undo'; book: Book; session: Session }

export function Reading({ today, full = false }: { today: string; full?: boolean }) {
  const [data, setData] = useState<Library>()
  const [selectedYear, setSelectedYear] = useState('')
  const [editor, setEditor] = useState<Editor>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, retry] = useState(0)
  const currentYear = today.slice(0, 4)
  const year = selectedYear || currentYear
  const activeBooks = data?.books.filter(book => !book.finishedDay) ?? []
  const finished = data?.books.filter(book => book.finishedDay?.startsWith(year + '-'))
    .sort((a, b) => b.finishedDay!.localeCompare(a.finishedDay!)) ?? []
  const pages = data?.sessions.filter(session => session.day.startsWith(year + '-'))
    .reduce((sum, session) => sum + session.pageTo - session.pageFrom, 0) ?? 0
  const years = [...new Set([currentYear, ...data?.books.flatMap(book => book.finishedDay ? [book.finishedDay.slice(0, 4)] : []) ?? [],
    ...data?.sessions.map(session => session.day.slice(0, 4)) ?? []])].sort().reverse()
  const locked = !data || busy || !!editor

  useEffect(() => {
    let active = true
    readLibrary().then(result => { if (active) setData(result) }).catch(() => {
      if (active) setError('No se pudo cargar la biblioteca.')
    })
    return () => { active = false }
  }, [revision])

  function open(next: Editor) {
    setError(''); setMessage(''); setEditor(next)
  }

  function cancel() {
    setError(''); setEditor(undefined)
  }

  async function mutate(action: () => Promise<void>, success: string) {
    setBusy(true); setError(''); setMessage('')
    try {
      await action()
      setEditor(undefined)
      setMessage(success)
      try {
        setData(await readLibrary())
      } catch {
        setData(undefined)
        setError('El cambio se guardó, pero no se pudo volver a cargar la biblioteca.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'No se pudo guardar el cambio.')
    } finally { setBusy(false) }
  }

  const sessionsFor = (book: Book) => data?.sessions.filter(session => session.bookId === book.id) ?? []
  const dayLimit = (book: Book) => sessionsFor(book).at(-1)?.day ?? book.startedDay

  return <>
    <section className="card widget reading" aria-label="Leyendo ahora">
      <div className="agenda-heading">
        <h2><BookOpen size={16} aria-hidden="true" /> Leyendo ahora</h2>
        {full ? <button type="button" className="secondary add-event" disabled={locked} onClick={() => open({ kind: 'new' })}><Plus size={16} aria-hidden="true" /> Nuevo libro</button>
          : <a className="finance-link" href="#lectura">Abrir Lectura</a>}
      </div>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="alert" role="alert">{error} {!data && <button className="secondary" onClick={() => { setError(''); retry(value => value + 1) }}>Reintentar</button>}</p>}
      {!data && !error && <p role="status">Cargando biblioteca…</p>}
      {editor && editor.kind !== 'goal' && (
        editor.kind === 'undo' ? <section className="habit-editor" aria-label="Confirmar corrección de lectura">
          <p>¿Deshacer la última sesión de «{editor.book.title}» y volver a la página {editor.session.pageFrom}?</p>
          <div className="actions">
            <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
            <button type="button" className="secondary event-delete" disabled={busy} onClick={() =>
              void mutate(() => undoSession(editor.book.id, editor.session.id), 'Sesión deshecha.')
            }>Confirmar deshacer sesión</button>
          </div>
        </section> : editor.kind === 'session' ? (
          <ReadingForm title="Guardar avance" busy={busy} cancel={cancel} submit={fields => {
            const day = value(fields, 'day')
            const page = Number(value(fields, 'page'))
            const minutes = value(fields, 'minutes')
            void mutate(() => recordSession(editor.book.id, day, page, minutes ? Number(minutes) : null, editor.book.currentPage),
              page === editor.book.totalPages ? 'Libro terminado.' : 'Avance registrado.')
          }}>
            <p>{editor.book.title} · Página actual: {editor.book.currentPage}</p>
            <div className="event-dates">
              <label>Fecha de lectura<input name="day" type="date" min={dayLimit(editor.book)} max={today} defaultValue={today} required /></label>
              <label>Página alcanzada<input autoFocus type="number" step={1} name="page" min={editor.book.currentPage + 1} max={editor.book.totalPages} required /></label>
            </div>
            <label>Minutos de lectura<input name="minutes" type="number" step={1} min={1} max={1440} /></label>
          </ReadingForm>
        ) : <BookEditor book={editor.kind === 'book' ? editor.book : undefined} today={today} busy={busy} cancel={cancel}
          save={make => void mutate(async () => saveBook(make(), editor.kind === 'book'), 'Libro guardado.')} />
      )}
      {data && !activeBooks.length && <p>Todavía no hay lecturas en curso.</p>}
      {activeBooks.length > 0 && <ul className="wellbeing-list reading-list">
        {activeBooks.map(book => <BookRow key={book.id} book={book} today={today} sessions={sessionsFor(book)} full={full} locked={locked} open={open} />)}
      </ul>}
    </section>
    <section className="card widget books" aria-label="Libros del año">
      <div className="agenda-heading">
        <h2><LibraryBig size={16} aria-hidden="true" /> Libros del año</h2>
        {full && years.length > 1 && <label className="priority-history">Año de lectura<select disabled={locked} value={year} onChange={event => setSelectedYear(event.target.value)}>{years.map(year => <option key={year}>{year}</option>)}</select></label>}
      </div>
      {data && <>
        {finished.length === 0 && <p>Todavía no hay libros terminados registrados en {year}.</p>}
        <dl className="finance-summary">
          {(finished.length > 0 || data.annualGoal !== null) && <div><dt>Libros terminados</dt><dd>{finished.length}{data.annualGoal !== null && ` / ${data.annualGoal}`}</dd></div>}
          {pages > 0 && <div><dt>Páginas leídas en sesiones de {year}</dt><dd>{pages}</dd></div>}
          {finished.length > 0 && <div><dt>Último libro terminado</dt><dd>{finished[0].title}</dd></div>}
        </dl>
        {data.annualGoal !== null && <progress className="finance-budget-bar" aria-label="Objetivo anual de lectura" max={data.annualGoal} value={Math.min(finished.length, data.annualGoal)} />}
        {(finished.length > 0 || data.annualGoal !== null) && <ul className="bookshelf" aria-label={`Estantería de ${year}`}>
          {finished.map(book => <li key={book.id} data-color={shelfColor(book)} title={book.title}>{book.title}</li>)}
          {Array.from({ length: Math.min(20, Math.max(0, (data.annualGoal ?? 0) - finished.length)) }, (_, index) =>
            <li className="bookshelf-empty" aria-hidden="true" key={index} />)}
        </ul>}
        {full && <button type="button" className="secondary" disabled={locked} onClick={() => open({ kind: 'goal' })}>Configurar objetivo anual</button>}
        {editor?.kind === 'goal' && <ReadingForm title="Guardar objetivo de lectura" busy={busy} cancel={cancel} submit={fields => {
          const goal = value(fields, 'goal')
          void mutate(() => saveGoal(goal ? Number(goal) : null), 'Objetivo de lectura guardado.')
        }}>
          <label>Libros al año<input name="goal" type="number" min={1} max={1000} defaultValue={data.annualGoal ?? ''} autoFocus /></label>
          {data.annualGoal !== null && <small>Deja el campo en blanco para quitar el objetivo.</small>}
        </ReadingForm>}
        {full && finished.length > 0 && <ul className="wellbeing-list reading-list">
          {finished.map(book => <BookRow key={book.id} book={book} today={today} sessions={sessionsFor(book)} full locked={locked} open={open} />)}
        </ul>}
      </>}
    </section>
  </>
}

function BookRow({ book, sessions, today, full, locked, open }: {
  book: Book; sessions: Session[]; today: string; full: boolean; locked: boolean; open: (mode: Editor) => void
}) {
  const remaining = book.totalPages - book.currentPage
  const first = sessions[0]?.day
  const last = sessions.at(-1)
  const elapsed = first && last ? (Date.parse(last.day) - Date.parse(first)) / dayMs + 1 : 0
  const pace = elapsed > 1 ? book.currentPage / elapsed : null
  const estimate = !book.finishedDay && pace ? adjacentDay(today, Math.ceil(remaining / pace)) : null
  return (
    <li>
      <div className="agenda-heading">
        <div><strong>{book.title}</strong>{book.author && <small>{book.author}</small>}</div>
        {full && <button type="button" className="secondary" disabled={locked} aria-label={`Editar ${book.title}`} onClick={() => open({ kind: 'book', book })}>Editar</button>}
      </div>
      {book.finishedDay ? <small>Terminado el {showDate(book.finishedDay)}{book.rating !== null && ` · ${book.rating}/5`}</small> : <>
        <small>Página {book.currentPage} de {book.totalPages} · {Math.round(book.currentPage / book.totalPages * 100)}% · {remaining} {remaining === 1 ? 'página pendiente' : 'páginas pendientes'}</small>
        <progress className="finance-budget-bar" aria-label={`Progreso de ${book.title}`} max={book.totalPages} value={book.currentPage} />
        {pace && estimate ? <small>{decimal.format(pace)} páginas/día · Fin estimado: {showDate(estimate)}</small> : null}
        <button type="button" className="secondary" disabled={locked || book.startedDay > today || (last?.day ?? today) > today} aria-label={`Registrar avance de ${book.title}`} onClick={() => open({ kind: 'session', book })}>Registrar avance</button>
      </>}
      {full && !!book.notes && <p className="mood-text">{book.notes}</p>}
      {full && sessions.length > 0 && <details className="goal-history">
        <summary>Sesiones de {book.title}</summary>
        <ul>{[...sessions].reverse().map(session => <li key={session.id}><time dateTime={session.day}>{showDate(session.day)}</time>
          <span>{session.pageTo - session.pageFrom} páginas{session.minutes !== null && ` · ${session.minutes} min`}</span></li>)}</ul>
        {last && <button type="button" className="secondary" disabled={locked} aria-label={`Deshacer última sesión de ${book.title}`} onClick={() => open({ kind: 'undo', book, session: last })}>Deshacer última sesión</button>}
      </details>}
    </li>
  )
}

const value = (fields: FormData, name: string) => String(fields.get(name) ?? '').trim()

function BookEditor({ book, today, busy, save, cancel }: {
  book?: Book; today: string; busy: boolean; save: (build: () => Details) => void; cancel: () => void
}) {
  return (
    <ReadingForm title="Guardar libro" busy={busy} cancel={cancel} submit={fields => save(() => {
      if (!value(fields, 'title')) throw new Error('Introduce un título.')
      const rating = value(fields, 'rating')
      return {
        id: book?.id ?? crypto.randomUUID(), title: value(fields, 'title'), author: value(fields, 'author'),
        totalPages: book?.finishedDay ? book.totalPages : Number(value(fields, 'pages')),
        startedDay: value(fields, 'day'), notes: value(fields, 'notes'), rating: rating ? Number(rating) : null,
      }
    })}>
      <label>Título del libro<input name="title" autoFocus maxLength={160} required defaultValue={book?.title} /></label>
      <label>Autor<input name="author" maxLength={120} defaultValue={book?.author} /></label>
      <div className="event-dates">
        <label>Número de páginas<input name="pages" type="number" min={book?.finishedDay ? book.totalPages : (book?.currentPage ?? 0) + 1} max={100000} readOnly={!!book?.finishedDay} defaultValue={book?.totalPages} required /></label>
        <label>Fecha de inicio de lectura<input name="day" type="date" min={minDay} max={maxDay < today ? maxDay : today} defaultValue={book?.startedDay ?? today} required /></label>
      </div>
      <label>Valoración<select name="rating" defaultValue={book?.rating ?? ''}><option value="">Sin valoración</option>
        {[1, 2, 3, 4, 5].map(level => <option key={level} value={level}>{level} / 5</option>)}</select></label>
      <label>Notas del libro<textarea rows={3} name="notes" maxLength={4000} defaultValue={book?.notes} /></label>
    </ReadingForm>
  )
}

function ReadingForm({ children, busy, title, submit, cancel }: {
  children: React.ReactNode; busy: boolean; title: string; submit: (fields: FormData) => void; cancel: () => void
}) {
  return <form className="habit-editor goal-editor" onSubmit={event => { event.preventDefault(); submit(new FormData(event.currentTarget)) }}>
    <fieldset className="fields" disabled={busy}>{children}</fieldset>
    <div className="actions">
      <button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
      <button className="primary" type="submit" disabled={busy}>{title}</button>
    </div>
  </form>
}
