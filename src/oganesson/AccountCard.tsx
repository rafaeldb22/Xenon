import { Link2 } from 'lucide-react'
import { formatHour, localInput } from '../agenda/time'
import { bridgeEnabled, useOganessonCalendar } from './connection'
import type { OganessonConnection } from './connection'

export function AccountCard({ connection }: { connection: OganessonConnection }) {
  return (
    <section className="card widget storage" aria-label="Cuenta de Oganesson TakeNotes">
      <h2><Link2 size={16} aria-hidden="true" /> Oganesson TakeNotes</h2>
      {!bridgeEnabled ? <p>La vinculación en directo está pendiente de activación en Oganesson. Puedes intercambiar archivos desde Calendario.</p>
        : connection.account ? (
          <><p>Sesión iniciada en Oganesson. El calendario indica si el puente de sincronización está disponible.</p><button className="secondary" disabled={connection.busy} onClick={() => void connection.disconnect()}>Desvincular cuenta</button></>
        ) : (
          <form onSubmit={event => {
            event.preventDefault()
            const form = event.currentTarget
            const values = new FormData(form)
            form.reset()
            void connection.connect(String(values.get('email')).trim(), String(values.get('password')))
          }}>
            <p>Permite a Xenon leer los títulos y horarios de tus eventos de Oganesson. La sesión termina al cerrar Xenon.</p>
            <div className="fields">
              <label>Correo de Oganesson<input type="email" name="email" required autoComplete="username" /></label>
              <label>Contraseña de Oganesson<input type="password" name="password" required autoComplete="current-password" /></label>
            </div>
            <button type="submit" className="primary" disabled={connection.busy}>Vincular cuenta</button>
          </form>
        )}
      {connection.error && <p className="alert" role="alert">{connection.error}</p>}
    </section>
  )
}

export function LinkedCalendar({ connection, day }: { connection: OganessonConnection & { account: NonNullable<OganessonConnection['account']> }; day: string }) {
  const { events, error, refresh } = useOganessonCalendar(connection.account, day, connection.revision)
  return (
    <section className="linked-calendar" aria-label="Eventos de Oganesson">
      <div className="agenda-heading">
        <h3>Oganesson TakeNotes</h3>
        <button type="button" className="secondary" onClick={refresh}>Actualizar</button>
      </div>
      {error ? <p role="alert">No se pudo consultar la agenda de Oganesson.</p>
        : connection.state === 'ready' ? <p role="status">Actualización en directo</p>
        : connection.state === 'failed' ? <p role="status">Conexión en directo interrumpida.</p>
        : <p role="status">Conectando agenda…</p>}
      {events && events.length === 0 && !error && <p>Oganesson no tiene eventos para este día.</p>}
      {!!events?.length && <ul className="event-list">
        {events.map(event => <li className="event-item" key={event.id}><div className="event-summary">
          <span className="event-time">
            {localInput(Date.parse(event.start_at)).startsWith(day + 'T') ? formatHour(Date.parse(event.start_at)) : 'Continúa de otro día'}
            {' – '}{formatHour(Date.parse(event.end_at))}
          </span>
          <strong>{event.title}</strong>
        </div></li>)}
      </ul>}
    </section>
  )
}
