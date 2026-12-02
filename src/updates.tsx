import { invoke } from '@tauri-apps/api/core'
import { useEffect, useRef, useState } from 'react'
import xenon from '../package.json' with { type: 'json' }
import { desktop } from './settings'

const releases = 'https://github.com/rafaeldb22/Xenon/releases'
const { version } = xenon
const latestRelease = 'https://api.github.com/repos/rafaeldb22/Xenon/releases/latest'
const skippedKey = 'xenon.updates.skipped'
const stableTag = /^v(?:0|[1-9]\d{0,6})\.(?:0|[1-9]\d{0,6})\.(?:0|[1-9]\d{0,6})$/

type Release = { tag: string; notes: string; action: 'install' | 'download' | 'release' }

function isNewer(tag: string) {
  const installed = version.split('.').map(Number)
  const parts = tag.slice(1).split('.').map(Number)
  const firstDifference = parts.findIndex((part, index) => part !== installed[index])
  return firstDifference !== -1 && parts[firstDifference] > installed[firstDifference]
}

function skippedVersion() {
  try { return localStorage.getItem(skippedKey) } catch { return null }
}

async function findUpdate(): Promise<Release | null> {
  const response = await fetch(latestRelease, {
    cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('GitHub no está disponible.')
  const data = await response.json()
  const tag = data.tag_name
  if (data.draft || data.prerelease || typeof tag !== 'string' || !stableTag.test(tag) || !isNewer(tag)) return null
  const assets = Array.isArray(data.assets) ? data.assets as { name?: string; state?: string }[] : []
  const hasAsset = (name: string) => assets.some(asset => asset?.name === name && asset.state === 'uploaded')
  const canInstall = desktop && hasAsset('latest.json')
    && await invoke<boolean>('signed_update_configured').catch(() => false)
  return {
    tag,
    notes: typeof data.body === 'string' ? data.body.trim().slice(0, 1500) : '',
    action: canInstall ? 'install' : hasAsset('Xenon.exe') ? 'download' : 'release',
  }
}

export function useXenonUpdates(ready: boolean) {
  const [release, setRelease] = useState<Release | null>(null)
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState('')
  const started = useRef(false)
  const active = useRef(false)

  async function check(manual: boolean) {
    if (active.current) return
    active.current = true
    setChecking(true)
    if (manual) setStatus('')
    try {
      const update = await findUpdate()
      if (update && (manual || update.tag !== skippedVersion())) setRelease(update)
      else if (manual) setStatus('Ya tienes la última versión de Xenon.')
    } catch {
      if (manual) setStatus('No se pudo consultar GitHub. Inténtalo de nuevo en unos minutos.')
    } finally {
      setChecking(false)
      active.current = false
    }
  }

  useEffect(() => {
    if (!ready || !desktop || started.current) return
    started.current = true
    void check(false)
  }, [ready])

  return { release, checking, status, check, close: () => setRelease(null) }
}

export function UpdateSettings({ updates }: { updates: ReturnType<typeof useXenonUpdates> }) {
  return <section className="card settings-card" aria-labelledby="updates-heading">
    <h2 id="updates-heading">Actualizaciones</h2>
    <p>Versión instalada {version}</p>
    <button className="secondary" type="button" disabled={updates.checking} onClick={() => void updates.check(true)}>
      {updates.checking ? 'Buscando…' : 'Buscar actualizaciones'}
    </button>
    {updates.status && <p role="status">{updates.status}</p>}
  </section>
}

const actions = { install: 'Descargar e instalar', download: 'Descargar Xenon.exe', release: 'Abrir versión en GitHub' }

export function UpdatePrompt({ release, close }: { release: Release; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => dialog.current?.showModal(), [])

  async function accept() {
    setBusy(true)
    setError('')
    try {
      if (release.action === 'install') {
        await invoke('install_signed_update', { tag: release.tag })
      } else if (desktop) {
        await invoke('open_xenon_release', { tag: release.tag, download: release.action === 'download' })
      } else {
        const path = release.action === 'download' ? `download/${release.tag}/Xenon.exe` : `tag/${release.tag}`
        window.open(`${releases}/${path}`, '_blank', 'noopener,noreferrer')
      }
      close()
    } catch (reason) {
      setError(typeof reason === 'string' ? reason : 'No se pudo abrir la versión de GitHub.')
    } finally {
      setBusy(false)
    }
  }

  function skip() {
    try { localStorage.setItem(skippedKey, release.tag) } catch { /* Storage can be unavailable. */ }
    close()
  }

  return <dialog ref={dialog} className="update-dialog" aria-labelledby="update-heading" onCancel={event => {
    event.preventDefault()
    if (!busy) close()
  }}>
    <h2 id="update-heading">Xenon {release.tag.slice(1)} disponible</h2>
    {release.action === 'download' && <p>GitHub abrirá la descarga de la versión portátil. Cuando termine, podrás abrir el ejecutable nuevo.</p>}
    {release.action === 'install' && <p>Xenon descargará la actualización y se cerrará cuando se abra el instalador.</p>}
    {release.notes && <details><summary>Notas de la versión</summary><p className="update-notes">{release.notes}</p></details>}
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="update-actions">
      <button type="button" className="secondary" disabled={busy} autoFocus onClick={close}>Ahora no</button>
      <button type="button" className="secondary" disabled={busy} onClick={skip}>Omitir esta versión</button>
      <button type="button" className="primary" disabled={busy} onClick={() => void accept()}>{busy ? 'Preparando…' : actions[release.action]}</button>
    </div>
  </dialog>
}
