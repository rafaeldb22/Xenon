import { expect, test } from '@playwright/test'

const endpoint = 'https://otjmapexdxndreozjhfn.supabase.co'
const user = { id: '84ecefe6-77c7-41e7-a679-ff56d11015aa', email: 'demo@example.invalid', aud: 'authenticated' }
const jwtPart = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const token = [jwtPart({ alg: 'HS256' }), jwtPart({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 }), 'signature'].join('.')

test('vincula una cuenta de prueba y refresca por aviso privado sin guardar su sesión', async ({ page }) => {
  let title = 'Evento de prueba'
  let notify: (() => void) | undefined
  await page.route(endpoint + '/**', async route => {
    const url = new URL(route.request().url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      await route.fulfill({ headers, json: { user, access_token: token, refresh_token: 'prueba', token_type: 'bearer', expires_in: 3600 } })
    } else if (url.pathname === '/rest/v1/rpc/xenon_calendar_v1') {
      expect(route.request().headers().authorization).toBe('Bearer ' + token)
      await route.fulfill({ headers, json: [{ id: user.id, title, start_at: '2026-12-02T08:00:00+00:00', end_at: '2026-12-02T09:00:00+00:00' }] })
    } else if (url.pathname === '/auth/v1/logout') {
      await route.fulfill({ status: 204, headers })
    } else {
      await route.abort()
    }
  })
  await page.routeWebSocket('wss://otjmapexdxndreozjhfn.supabase.co/**', ws => {
    ws.onMessage(message => {
      if (typeof message !== 'string') return
      const packet = JSON.parse(message)
      if (Array.isArray(packet)) {
        const [joinRef, ref, topic, event, payload] = packet
        if (event === 'phx_join') {
          expect(topic).toBe('realtime:xenon-calendar-v1:' + user.id)
          expect(payload.config.private).toBe(true)
          notify = () => ws.send(JSON.stringify([joinRef, null, topic, 'broadcast', { event: 'changed', payload: {} }]))
        }
        if (event === 'phx_join' || event === 'heartbeat' || event === 'phx_leave') {
          ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]))
        }
      } else {
        const { join_ref, ref, topic, event, payload } = packet
        if (event === 'phx_join') {
          expect(topic).toBe('realtime:xenon-calendar-v1:' + user.id)
          expect(payload.config.private).toBe(true)
          notify = () => ws.send(JSON.stringify({ join_ref, ref: null, topic, event: 'broadcast', payload: { event: 'changed', payload: {} } }))
        }
        if (event === 'phx_join' || event === 'heartbeat' || event === 'phx_leave') {
          ws.send(JSON.stringify({ join_ref, ref, topic, event: 'phx_reply', payload: { status: 'ok', response: {} } }))
        }
      }
    })
  })

  await page.clock.setFixedTime(new Date('2026-12-02T08:30:00Z'))
  await page.goto('/#configuracion')
  await page.getByRole('button', { name: 'Omitir' }).click()
  await page.getByLabel('Correo de Oganesson').fill(user.email)
  await page.getByLabel('Contraseña de Oganesson').fill('contraseña-ficticia')
  await page.getByRole('button', { name: 'Vincular cuenta' }).click()
  await expect(page.getByRole('button', { name: 'Desvincular cuenta' })).toBeVisible()
  await page.getByRole('link', { name: 'Calendario', exact: true }).click()
  const calendar = page.getByRole('region', { name: 'Eventos de Oganesson' })
  await expect(calendar.getByText('Evento de prueba', { exact: true })).toBeVisible()
  await expect(calendar.getByText('Actualización en directo')).toBeVisible()
  title = 'Evento actualizado en directo'
  notify?.()
  await expect(calendar.getByText('Evento actualizado en directo', { exact: true })).toBeVisible()
  await expect(page.locator('.calendar-month').getByText('Evento actualizado en directo', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('refresh_token')
  await page.getByRole('link', { name: 'Configuración' }).click()
  await page.getByRole('button', { name: 'Desvincular cuenta' }).click()
  await expect(page.getByRole('button', { name: 'Vincular cuenta' })).toBeEnabled()
  await page.getByRole('link', { name: 'Calendario', exact: true }).click()
  await expect(calendar).toHaveCount(0)
})
