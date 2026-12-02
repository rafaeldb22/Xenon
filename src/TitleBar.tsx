import { useEffect, useState } from 'react'
import { Copy, Minus, Square, X } from 'lucide-react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { BrandMark } from './BrandMark'
import { desktop } from './settings'

const windows = desktop && /\bWindows\b/i.test(navigator.userAgent)
const appWindow = windows ? getCurrentWindow() : undefined

export function TitleBar({ children, actions }: { children: React.ReactNode; actions: React.ReactNode }) {
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [maximized, setMaximized] = useState(false)
  const [focused, setFocused] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(preference.matches)
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const window = appWindow
    if (!window) return
    let active = true
    const refresh = () => { void window.isMaximized().then(value => { if (active) setMaximized(value) }).catch(() => {}) }
    refresh()
    const subscriptions = [
      window.onResized(refresh),
      window.onFocusChanged(({ payload }) => { if (active) setFocused(payload) }),
    ]
    subscriptions.forEach(subscription => { void subscription.catch(() => {}) })
    return () => {
      active = false
      subscriptions.forEach(subscription => { void subscription.then(dispose => dispose()).catch(() => {}) })
    }
  }, [])

  async function run(action: () => Promise<void>) {
    setError(false)
    try { await action() }
    catch { setError(true) }
  }

  return (
    <header className="topbar" data-window-inactive={!focused}>
      <div className="topbar-brand">
        <BrandMark />
        <button type="button" className="wave-title" aria-label="Animación del nombre Xenon" aria-pressed={!paused && !reduced}
          disabled={reduced} title={paused ? 'Reanudar animación del nombre' : 'Pausar animación del nombre'}
          data-paused={paused} onClick={() => setPaused(value => !value)}>
          {'xenon'.split('').map((letter, index) => <span key={index} aria-hidden="true">{letter}</span>)}
        </button>
      </div>
      <div className="topbar-tools">{children}</div>
      <div className="topbar-drag" data-tauri-drag-region={windows ? '' : undefined} aria-hidden="true" />
      <div className="topbar-actions">{actions}</div>
      {error && <span className="topbar-error" role="status">No se pudo cambiar la ventana.</span>}
      {appWindow && <div className="window-controls" role="group" aria-label="Controles de la ventana">
        <button type="button" aria-label="Minimizar" title="Minimizar" onClick={() => void run(() => appWindow.minimize())}><Minus size={16} aria-hidden="true" /></button>
        <button type="button" aria-label={maximized ? 'Restaurar ventana' : 'Maximizar'} title={maximized ? 'Restaurar ventana' : 'Maximizar'}
          onClick={() => void run(async () => { await appWindow.toggleMaximize(); setMaximized(await appWindow.isMaximized()) })}>
          {maximized ? <Copy size={13} aria-hidden="true" /> : <Square size={13} aria-hidden="true" />}
        </button>
        <button type="button" className="window-close" aria-label="Cerrar ventana" title="Cerrar ventana"
          onClick={() => void run(() => appWindow.close())}><X size={16} aria-hidden="true" /></button>
      </div>}
    </header>
  )
}
