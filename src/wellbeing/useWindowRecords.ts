import { useEffect, useState } from 'react'

export function useWindowRecords<T>(first: string, last: string, read: (first: string, last: string) => Promise<T[]>) {
  const [snapshot, setSnapshot] = useState<{ first: string; last: string; rows: T[] }>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, retry] = useState(0)

  useEffect(() => {
    let active = true
    read(first, last).then(
      rows => { if (active) setSnapshot({ first, last, rows }) },
      () => { if (active) setError('No se pudo cargar el registro.') },
    )
    return () => { active = false }
  }, [first, last, revision, read])

  function clear() { setError(''); setMessage('') }

  async function mutate(action: () => Promise<void>, success: string, done: () => void) {
    setBusy(true)
    clear()
    try {
      await action()
      done()
      setMessage(success)
      try {
        setSnapshot({ first, last, rows: await read(first, last) })
      } catch {
        setSnapshot(undefined)
        setError('El cambio se guardó, pero no se pudo volver a cargar el registro.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'No se pudo guardar el cambio.')
    } finally { setBusy(false) }
  }

  return {
    rows: snapshot?.first === first && snapshot.last === last ? snapshot.rows : undefined,
    error, message, busy, clear, mutate, retry: () => { clear(); retry(value => value + 1) },
  }
}
