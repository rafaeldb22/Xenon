import { useEffect, useRef, useState } from 'react'
import { Activity, CalendarDays, ChevronRight, House, NotebookPen, PanelLeftClose, PanelLeftOpen, PanelRight, Search, Settings2, Sparkles, Sun, Wallet, X } from 'lucide-react'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/fraunces/600.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { calendarDetails, useClock } from './calendar'
import { CalendarView } from './agenda/CalendarView'
import { Agenda } from './agenda/Agenda'
import { useOganessonAccount } from './oganesson/connection'
import { AccountCard } from './oganesson/AccountCard'
import { MoodLog } from './wellbeing/MoodLog'
import { Workouts } from './wellbeing/Workouts'
import { Health } from './health/Health'
import { Finance } from './finance/Finance'
import { Goals } from './goals/Goals'
import { Habits } from './habits/Habits'
import { Priorities } from './priorities/Priorities'
import { Journal } from './journal/Journal'
import type { JournalEntry } from './journal/storage'
import { TitleBar } from './TitleBar'
import { UpdatePrompt, UpdateSettings, useXenonUpdates } from './updates'
import { BrandMark } from './BrandMark'
import { Dashboard } from './Dashboard'
import { defaults, desktop, readSettings, saveSettings, themes } from './settings'
import type { Settings } from './settings'

const sections = [
  { id: 'inicio', title: 'Inicio', icon: House, group: 'General' },
  { id: 'hoy', title: 'Hoy', icon: Sun, group: 'General' },
  { id: 'calendario', title: 'Calendario', icon: CalendarDays, group: 'General' },
  { id: 'finanzas', title: 'Finanzas', icon: Wallet, group: 'Vida personal' },
  { id: 'salud', title: 'Salud', icon: Activity, group: 'Vida personal' },
  { id: 'diario', title: 'Diario', icon: NotebookPen, group: 'Vida personal' },
  { id: 'configuracion', title: 'Configuración', icon: Settings2, group: 'Sistema' },
] as const

type Page = typeof sections[number]['id']
const currentPage = (): Page => sections.find(({ id }) => location.hash === '#' + id)?.id ?? 'inicio'

function SettingsFields({ value, change }: { value: Settings; change: (value: Settings) => void }) {
  return (
    <div className="fields">
      <label>Nombre <span>Opcional</span>
        <input value={value.name} maxLength={80} autoComplete="off" onChange={event => change({ ...value, name: event.target.value })} />
      </label>
      <label>Tema
        <select value={value.theme} onChange={event => change({ ...value, theme: event.target.value as Settings['theme'] })}>
          {themes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {value.theme === 'custom' && (
        <label>Color de acento
          <input type="color" value={value.accent} onChange={event => change({ ...value, accent: event.target.value })} />
        </label>
      )}
    </div>
  )
}

function Palette({ close }: { close: () => void }) {
  const [query, setQuery] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const normalized = (text: string) => text.toLocaleLowerCase('es-ES').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const results = sections.filter(({ title }) => normalized(title).includes(normalized(query.trim())))
  return (
    <dialog ref={dialog} className="palette" aria-label="Buscar secciones" onCancel={close}>
      <form className="palette-search" onSubmit={event => {
        event.preventDefault()
        if (results[0]) {
          location.hash = results[0].id
          close()
        }
      }}>
        <Search size={18} />
        <input autoFocus aria-label="Filtrar secciones" placeholder="Ir a una sección…" value={query} onChange={event => setQuery(event.target.value)} />
        <button type="button" className="icon-button" aria-label="Cerrar búsqueda" onClick={close}><X size={17} /></button>
      </form>
      <div className="palette-results">
        {results.length === 0 && <p>No hay secciones que coincidan.</p>}
        {results.map(({ id, title, icon: Icon }) => (
          <a key={id} href={'#' + id} onClick={close}><Icon size={16} />{title}<ChevronRight size={14} /></a>
        ))}
      </div>
    </dialog>
  )
}

function App() {
  const oganesson = useOganessonAccount()
  const now = useClock()
  const date = calendarDetails(now)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [draft, setDraft] = useState(defaults)
  const [page, setPage] = useState(currentPage)
  const [palette, setPalette] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [selectedJournalDay, setSelectedJournalDay] = useState<string>()
  const [journalDrafts, setJournalDrafts] = useState<Record<string, JournalEntry>>({})
  const journalDay = selectedJournalDay ?? date.local
  const hasJournalDrafts = Object.keys(journalDrafts).length > 0
  const setup = settings?.setupDone === false
  const updates = useXenonUpdates(settings?.setupDone === true)

  useEffect(() => {
    readSettings().then(value => {
      setSettings(value)
      setDraft(value)
    }).catch(() => setError('No se pudo leer la configuración local.'))
  }, [])

  useEffect(() => {
    if (!hasJournalDrafts) return
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [hasJournalDrafts])

  useEffect(() => {
    const navigate = () => {
      setPage(currentPage())
      setStatus('')
    }
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && settings?.setupDone && !updates.release) {
        event.preventDefault()
        setPalette(open => !open)
      }
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('keydown', shortcut)
    }
  }, [settings?.setupDone, updates.release])

  async function persist(value: Settings, message = '') {
    setSaving(true)
    setError('')
    setStatus('')
    try {
      const updated = await saveSettings(value)
      setSettings(updated)
      setDraft(previous => ({ ...previous, sidebarCollapsed: updated.sidebarCollapsed, assistantVisible: updated.assistantVisible, setupDone: updated.setupDone }))
      setStatus(message)
    } catch {
      setError('No se pudo guardar la configuración local.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="app" data-theme={settings?.theme ?? defaults.theme} style={settings?.theme === 'custom' ? { '--custom-accent': settings.accent } as React.CSSProperties : undefined}>
      <TitleBar actions={
        <button type="button" className="icon-button assistant-toggle" disabled={!settings || saving} aria-label={settings?.assistantVisible ? 'Ocultar Xenon AI' : 'Mostrar Xenon AI'} aria-pressed={settings?.assistantVisible ?? false} onClick={() => settings && void persist({ ...settings, assistantVisible: !settings.assistantVisible })}><PanelRight size={18} /></button>
      }>
        <button type="button" className="search" aria-label="Buscar en Xenon" disabled={!settings || setup} onClick={() => setPalette(true)}>
          <Search size={15} aria-hidden="true" /> <span>Buscar en Xenon…</span><kbd>Ctrl K</kbd>
        </button>
      </TitleBar>
      <div className={`shell ${settings?.sidebarCollapsed ? 'collapsed' : ''}`.trim()}>
        <aside className="sidebar" aria-label="Barra lateral">
          <nav aria-label="Navegación principal">
            {['General', 'Vida personal', 'Sistema'].map(group => (
              <div className="nav-group" key={group}>
                <p>{group}</p>
                {sections.filter(section => section.group === group).map(({ id, icon: Icon, title }) => (
                  <a key={id} aria-label={title} aria-current={page === id ? 'page' : undefined} href={'#' + id} title={title}>
                    <Icon size={16} aria-hidden="true" /><span>{title}</span>
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <div className="sidebar-footer">
            <div className="year">
              <div>Progreso del año</div>
              <progress max={date.total} value={date.day} aria-label="Progreso del año" />
              <small>{date.percent}% · {date.remaining} días restantes</small>
            </div>
            <button type="button" className="icon-button" disabled={!settings || saving} aria-label={settings?.sidebarCollapsed ? 'Expandir navegación' : 'Plegar navegación'} onClick={() => settings && void persist({ ...settings, sidebarCollapsed: !settings.sidebarCollapsed })}>
              {settings?.sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
          </div>
        </aside>

        <div className="workspace">


          <div className="workspace-body">
            <main id="contenido" key={page}>
              {error && <p className="alert" role="alert">{error}</p>}
              {status && <p className="notice" role="status">{status}</p>}
              {!settings && !error && <p role="status">Abriendo Xenon…</p>}
              {settings && (page === 'inicio' || page === 'hoy') && <Dashboard name={settings.name} date={date.label} week={date.week} today={page === 'hoy'} agenda={<Agenda connection={oganesson} today={date.local} now={now.getTime()} />} priorities={<Priorities today={date.local} />} habits={<Habits today={date.local} />} goals={<Goals today={date.local} />} finance={<Finance today={date.local} />} health={<Health today={date.local} />} workouts={<Workouts today={date.local} />} mood={<MoodLog today={date.local} />} />}
              {settings && page === 'calendario' && (
                <><header className="page-heading"><p className="date">{date.label} · Semana {date.week}</p><h1>Calendario</h1></header>
                  <CalendarView connection={oganesson} today={date.local} now={now.getTime()} /></>
              )}
              {settings && page === 'finanzas' && (
                <><header className="page-heading"><h1>Finanzas</h1></header><Finance today={date.local} full /></>
              )}
              {settings && page === 'salud' && (
                <><header className="page-heading"><h1>Salud</h1></header><div className="dashboard wellbeing-page"><Health today={date.local} full /><Workouts today={date.local} full /><MoodLog today={date.local} full /></div></>
              )}
              {settings && page === 'diario' && (
                <Journal day={journalDay} today={date.local} select={setSelectedJournalDay} draft={journalDrafts[journalDay]}
                  changeDraft={entry => setJournalDrafts(previous => {
                    if (entry) return { ...previous, [entry.day]: entry }
                    const next = { ...previous }
                    delete next[journalDay]
                    return next
                  })} />
              )}
              {settings && page === 'configuracion' && (
                <><header className="page-heading"><h1>Configuración</h1></header>
                  <form className="card settings-card" onSubmit={event => { event.preventDefault(); void persist(draft, 'Configuración guardada.') }}>
                    <h2>Perfil y apariencia</h2>
                    <SettingsFields value={draft} change={setDraft} />
                    <button className="primary" disabled={saving}>Guardar cambios</button>
                  </form>
                  <AccountCard connection={oganesson} />
                  <UpdateSettings updates={updates} />
                  <section className="card widget storage"><h2>Almacenamiento</h2><p>{desktop ? 'Base de datos SQLite en este dispositivo.' : 'Vista previa web. Las preferencias se guardan en este navegador.'}</p></section></>
              )}
            </main>
            {settings && (
              <aside className="assistant" aria-label="Xenon AI" hidden={!settings.assistantVisible} aria-hidden={!settings.assistantVisible} inert={!settings.assistantVisible}>
                <h2><Sparkles size={16} /> Xenon AI</h2>
                <div className="assistant-status"><span /> Sin proveedor configurado</div>
                <p>El asistente estará disponible cuando se habilite un proveedor de IA.</p>
              </aside>
            )}
          </div>
        </div>
      </div>
      {setup && (
        <Setup draft={draft} change={setDraft} saving={saving} error={error} finish={value => void persist({ ...value, setupDone: true })} />
      )}
      {palette && <Palette close={() => setPalette(false)} />}
      {updates.release && !palette && <UpdatePrompt release={updates.release} close={updates.close} />}
    </div>
  )
}

function Setup({ draft, change, saving, error, finish }: {
  draft: Settings; change: (value: Settings) => void; saving: boolean; error: string; finish: (value: Settings) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog ref={dialog} className="setup" aria-labelledby="setup-title" onCancel={event => event.preventDefault()}>
      <form onSubmit={event => { event.preventDefault(); finish(draft) }}>
        <BrandMark />
        <h1 id="setup-title">Te damos la bienvenida a Xenon</h1>
        <p>Elige cómo quieres que se vea tu espacio. Puedes cambiarlo más adelante.</p>
        <SettingsFields value={draft} change={change} />
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="secondary" disabled={saving} onClick={() => { change(defaults); finish(defaults) }}>Omitir</button>
          <button className="primary" disabled={saving}>Empezar</button>
        </div>
      </form>
    </dialog>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
