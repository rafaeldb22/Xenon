import { expect, test } from '@playwright/test'
import xenon from '../package.json' with { type: 'json' }

const endpoint = 'https://api.github.com/repos/rafaeldb22/Xenon/releases/latest'

test('consulta GitHub y pide confirmación antes de abrir la descarga', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: {
    tag_name: 'v0.10.0', body: 'Cambios de prueba',
    assets: [{ name: 'Xenon.exe', state: 'uploaded', browser_download_url: 'https://example.com/otro.exe' }],
  } }))
  const handles = 'https://github.com/rafaeldb22/Xenon/releases/download/v0.10.0/Xenon.exe'
  await page.context().route(handles, route => route.fulfill({ body: 'Descarga de prueba' }))
  await page.goto('/#configuracion')
  await page.getByRole('button', { name: 'Omitir', exact: true }).click()
  const check = page.getByRole('button', { name: 'Buscar actualizaciones' })
  await check.click()
  const prompt = page.getByRole('dialog', { name: 'Xenon 0.10.0 disponible' })
  await prompt.getByText('Notas de la versión', { exact: true }).click()
  await expect(prompt.getByText('Cambios de prueba')).toBeVisible()
  await prompt.getByRole('button', { name: 'Omitir esta versión' }).click()
  await expect(prompt).not.toBeVisible()
  expect(page.context().pages()).toHaveLength(1)
  await check.click()
  await expect(prompt).toBeVisible()
  const [popup] = await Promise.all([
    page.context().waitForEvent('page'),
    prompt.getByRole('button', { name: 'Descargar Xenon.exe' }).click(),
  ])
  await expect(popup).toHaveURL(handles)
  await expect(prompt).not.toBeVisible()
})

test('informa si la versión instalada está al día o GitHub falla', async ({ page }) => {
  let unavailable = false
  await page.route(endpoint, route => unavailable
    ? route.fulfill({ status: 503 })
    : route.fulfill({ json: { tag_name: `v${xenon.version}` } }))
  await page.goto('/#configuracion')
  await page.getByRole('button', { name: 'Omitir', exact: true }).click()
  const check = page.getByRole('button', { name: 'Buscar actualizaciones' })
  await check.click()
  await expect(page.getByText('Ya tienes la última versión de Xenon.')).toBeVisible()
  unavailable = true
  await check.click()
  await expect(page.getByText('No se pudo consultar GitHub. Inténtalo de nuevo en unos minutos.')).toBeVisible()
})
