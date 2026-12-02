import { expect, test } from '@playwright/test'

test('configura Xenon y conserva sus preferencias al recargar', async ({ page }) => {
  await page.goto('/')
  const setup = page.getByRole('dialog')
  await setup.getByLabel('Nombre').fill('Perfil de prueba')
  await setup.getByLabel('Tema').selectOption('warm')
  await setup.getByRole('button', { name: 'Empezar' }).click()
  await expect(page.getByText('Hola, Perfil de prueba.')).toBeVisible()
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'warm')
  await page.getByRole('button', { name: 'Ocultar Xenon AI' }).click()
  await expect(page.getByRole('complementary', { name: 'Xenon AI' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Plegar navegación' }).click()
  await expect(page.getByRole('button', { name: 'Expandir navegación' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Hola, Perfil de prueba.')).toBeVisible()
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'warm')
  await expect(page.getByRole('complementary', { name: 'Xenon AI' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Expandir navegación' })).toBeVisible()
})

test('permite omitir el perfil, buscar con el teclado y aplicar todos los temas', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Omitir' }).click()
  await expect(page.getByText('Todavía no hay eventos registrados.')).toBeVisible()
  await page.keyboard.press('Control+k')
  const search = page.getByRole('textbox', { name: 'Filtrar secciones' })
  await search.fill('configuracion')
  await search.press('Enter')
  await expect(page.getByRole('heading', { name: 'Configuración' })).toBeVisible()
  for (const theme of ['light', 'warm', 'system', 'custom', 'dark']) {
    await page.getByLabel('Tema').selectOption(theme)
    if (theme === 'custom') await page.getByLabel('Color de acento').fill('#39a289')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.locator('.app')).toHaveAttribute('data-theme', theme)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    if (theme === 'custom') await expect(page.locator('.app')).toHaveCSS('--custom-accent', '#39a289')
  }
  await page.getByLabel('Tema').selectOption('system')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('.app')).toHaveCSS('color-scheme', 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('.app')).toHaveCSS('color-scheme', 'dark')
})

for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 800], [768, 1024], [390, 844]]) {
  test(`Inicio cabe en ${width} × ${height}`, async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.getByRole('button', { name: 'Omitir' }).click()
    await expect(page.getByRole('heading', { name: 'Tu vida, en orden.' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(errors).toEqual([])
    await page.screenshot({ path: testInfo.outputPath('inicio.png'), fullPage: true })
  })
}
