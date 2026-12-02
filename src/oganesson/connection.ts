import { createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { desktop } from '../settings'
import { dayBounds } from '../agenda/time'

const endpoint = 'https://otjmapexdxndreozjhfn.supabase.co'
const publicKey = 'sb_publishable_WpQZsE_uPBQibO3_09BNUA_8tEIYlnz'
export const bridgeEnabled = import.meta.env.VITE_OGANESSON_REALTIME === 'on' || (desktop && import.meta.env.VITE_OGANESSON_REALTIME !== 'off')

const eventsSchema = z.array(z.strictObject({
  id: z.uuid(),
  title: z.string().max(240),
  start_at: z.iso.datetime({ offset: true }),
  end_at: z.iso.datetime({ offset: true }),
}))

export type SessionState = 'offline' | 'connecting' | 'ready' | 'failed'
const createConnection = () => createClient(endpoint, publicKey, {
  auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
})
export type RemoteCalendarEvent = z.infer<typeof eventsSchema>[number]

type Account = { id: string; client: ReturnType<typeof createConnection> }

export function useOganessonAccount() {
  const [account, setAccount] = useState<Account>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feed, setFeed] = useState<{ account: Account; state: SessionState }>()
  const [revision, revise] = useState(0)

  useEffect(() => {
    if (!account) return
    const { client, id } = account
    let active = true
    let channel: ReturnType<typeof client.channel> | undefined
    const { data } = client.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT' && active) setAccount(previous => previous === account ? undefined : previous)
    })
    void client.realtime.setAuth().then(() => {
      if (!active) return
      channel = client.channel('xenon-calendar-v1:' + id, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, () => { if (active) revise(value => value + 1) })
        .subscribe(status => {
          if (!active) return
          setFeed({ account, state: status === 'SUBSCRIBED' ? 'ready' : 'failed' })
          if (status === 'SUBSCRIBED') revise(value => value + 1)
        })
    }).catch(() => { if (active) setFeed({ account, state: 'failed' }) })

    return () => {
      active = false
      data.subscription.unsubscribe()
      void client.auth.stopAutoRefresh()
      if (channel) void client.removeChannel(channel)
      client.realtime.disconnect()
    }
  }, [account])

  async function connect(email: string, password: string) {
    if (!bridgeEnabled || busy || account) return
    setBusy(true)
    setError('')
    let client: ReturnType<typeof createConnection> | undefined
    try {
      client = createConnection()
      const { data, error: loginError } = await client.auth.signInWithPassword({ email, password })
      if (loginError || !data.session) throw new Error()
      setAccount({ id: data.session.user.id, client })
    } catch {
      void client?.auth.stopAutoRefresh()
      setError('No se pudo iniciar sesión en Oganesson. Revisa la conexión y tus datos.')
    } finally {
      setBusy(false)
    }
  }

  async function disconnect() {
    if (!account || busy) return
    setAccount(undefined)
    setBusy(true)
    setError('')
    try {
      await account.client.auth.signOut({ scope: 'local' })
    } finally {
      setBusy(false)
    }
  }

  const state = !account ? 'offline' : feed?.account === account ? feed.state : 'connecting'
  return { account, state, revision, busy, error, connect, disconnect }
}

export function useOganessonCalendar(account: Account | undefined, day: string, version: number, last = day) {
  const [result, setResult] = useState<{ account: Account; key: string; events: z.infer<typeof eventsSchema> }>()
  const [failed, setFailed] = useState<{ account: Account; key: string }>()
  const key = day + ':' + last
  const [refreshes, refresh] = useState(0)

  useEffect(() => {
    if (!account) return
    const currentAccount = account
    const controller = new AbortController()
    const startMs = dayBounds(day).startMs
    const endMs = dayBounds(last).endMs

    async function load() {
      try {
        const { data, error } = await currentAccount.client.rpc('xenon_calendar_v1', {
          p_start: new Date(startMs).toISOString(),
          p_end: new Date(endMs).toISOString(),
        }).abortSignal(controller.signal)
        if (error) throw error
        const events = eventsSchema.parse(data)
        if (!controller.signal.aborted) {
          setResult({ account: currentAccount, key, events })
          setFailed(undefined)
        }
      } catch {
        if (!controller.signal.aborted) setFailed({ account: currentAccount, key })
      }
    }

    void load()
    return () => controller.abort()
  }, [account, day, last, key, version, refreshes])

  return {
    events: result && result.account === account && result.key === key ? result.events : undefined,
    error: !!(failed && failed.account === account && failed.key === key),
    refresh: () => refresh(value => value + 1),
  }
}

export type OganessonConnection = ReturnType<typeof useOganessonAccount>
