import { expect, test } from '@playwright/test'

test('calcula el presupuesto en céntimos y separa ingresos, devoluciones y transferencias', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-02T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  await finance.getByRole('button', { name: 'Fijar presupuesto' }).click()
  await finance.getByLabel('Presupuesto mensual en euros').fill('0,15')
  await finance.getByRole('button', { name: 'Guardar presupuesto' }).click()
  for (const [title, amount, kind] of [
    ['Compra de prueba', '0,30', 'expense'],
    ['Devolución de prueba', '0,10', 'refund'],
    ['Ingreso de prueba', '1,00', 'income'],
    ['Transferencia de prueba', '25,00', 'transfer'],
  ]) {
    await finance.getByRole('button', { name: 'Nuevo movimiento' }).click()
    await finance.getByRole('textbox', { name: 'Concepto', exact: true }).fill(title)
    await finance.getByLabel('Importe en euros').fill(amount)
    await finance.getByLabel('Tipo de movimiento').selectOption(kind)
    await finance.getByRole('button', { name: 'Guardar movimiento' }).click()
  }
  await expect(finance.locator('dl div').filter({ hasText: 'Gasto neto' })).toContainText(/0,20\s*€/)
  await expect(finance.locator('dl div').filter({ hasText: 'Balance del mes' })).toContainText(/0,80\s*€/)
  await expect(finance.locator('dl div').filter({ hasText: 'Presupuesto superado por' })).toContainText(/0,05\s*€/)
  await finance.getByLabel('Filtrar por tipo').selectOption('transfer')
  await expect(finance.getByRole('button', { name: 'Editar Transferencia de prueba' })).toBeVisible()
  await expect(finance.getByRole('button', { name: 'Editar Compra de prueba' })).toHaveCount(0)

  await page.reload()
  await finance.getByRole('button', { name: 'Editar Compra de prueba' }).click()
  await finance.getByLabel('Importe en euros').fill('0,20')
  await finance.getByRole('button', { name: 'Guardar movimiento' }).click()
  await expect(finance.locator('dl div').filter({ hasText: 'Presupuesto restante' })).toContainText(/0,05\s*€/)
  await finance.getByRole('button', { name: 'Borrar Compra de prueba' }).click()
  await finance.getByRole('button', { name: 'Cancelar borrado' }).click()
  await expect(finance.getByRole('button', { name: 'Editar Compra de prueba' })).toBeVisible()
  await finance.getByRole('button', { name: 'Borrar Compra de prueba' }).click()
  await finance.getByRole('button', { name: 'Confirmar borrado' }).click()
  await expect(finance.getByRole('button', { name: 'Editar Compra de prueba' })).toHaveCount(0)

  await finance.getByLabel('Mes de finanzas').fill('2026-08')
  await expect(finance.getByText('Todavía no hay movimientos registrados.')).toBeVisible()
  await page.getByRole('link', { name: 'Inicio', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Finanzas del mes' }).locator('dl div').filter({ hasText: 'Gasto neto' })).toContainText(/-0,10\s*€/)
})

test('previsualiza movimientos CSV, detecta duplicados y deshace el lote conservando ediciones', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-02T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  await finance.getByText('Importar extracto CSV', { exact: true }).click()
  const file = finance.getByLabel('Archivo CSV del banco')
  const upload = () => file.setInputFiles({
    name: 'extracto.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Fecha;Concepto;Importe;Cuenta\r\n02/07/2026;"Compra; café";-2,50;Prueba\r\n2026-07-02;Ingreso de prueba;5,00;Prueba\r\n31/02/2026;Fecha imposible;2,00;Prueba\r\n'),
  })
  await upload()
  await finance.getByRole('button', { name: 'Previsualizar CSV' }).click()
  await expect(finance.getByText('2 válidos · 0 ya importados · 1 con error')).toBeVisible()
  await expect(finance.getByRole('button', { name: 'Editar Compra; café' })).toHaveCount(0)
  await finance.getByRole('button', { name: 'Importar movimientos (2)' }).click()
  await expect(finance.getByText('Movimientos importados: 2.')).toBeVisible()
  await expect(finance.getByRole('button', { name: 'Editar Compra; café' })).toBeVisible()

  await upload()
  await finance.getByRole('button', { name: 'Previsualizar CSV' }).click()
  await expect(finance.getByText('2 válidos · 2 ya importados · 1 con error')).toBeVisible()
  await expect(finance.getByRole('button', { name: 'Importar movimientos (0)' })).toBeDisabled()
  await finance.getByRole('button', { name: 'Editar Compra; café' }).click()
  await finance.getByRole('textbox', { name: 'Concepto', exact: true }).fill('Compra ajustada')
  await finance.getByRole('button', { name: 'Guardar movimiento' }).click()

  await page.reload()
  await finance.getByText('Importar extracto CSV', { exact: true }).click()
  await finance.getByRole('button', { name: 'Deshacer el último lote (1)' }).click()
  await finance.getByRole('button', { name: 'Confirmar deshacer lote' }).click()
  await expect(finance.getByText('Lote deshecho.')).toBeVisible()
  await expect(finance.getByRole('button', { name: 'Editar Ingreso de prueba' })).toHaveCount(0)
  await expect(finance.getByRole('button', { name: 'Editar Compra ajustada' })).toBeVisible()
})

test('distingue la estimación del gasto observado y exporta el mes sin fórmulas activas', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-10T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  await finance.getByRole('button', { name: 'Nuevo movimiento' }).click()
  await finance.getByRole('textbox', { name: 'Concepto', exact: true }).fill('=1+2')
  await finance.getByLabel('Importe en euros').fill('10,00')
  await finance.getByRole('button', { name: 'Guardar movimiento' }).click()
  await expect(finance.getByText('Cierre estimado al ritmo actual:', { exact: false })).toContainText(/31,00\s*€/)
  const [exported] = await Promise.all([
    page.waitForEvent('download'),
    finance.getByRole('button', { name: 'Exportar CSV del mes' }).click(),
  ])
  expect(exported.suggestedFilename()).toBe('xenon-finanzas-2026-07.csv')
  const chunks: Buffer[] = []
  for await (const chunk of await exported.createReadStream()) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString('utf8')).toContain('"\'=1+2";"10,00";"Gasto"')
})

test('evalúa el límite de una categoría y lo separa por mes', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-10T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  await finance.getByText('Presupuestos por categoría', { exact: true }).click()
  await finance.getByRole('combobox', { name: 'Categoría del presupuesto' }).fill('Estudios')
  await finance.getByLabel('Límite en euros').fill('5,00')
  await finance.getByRole('button', { name: 'Guardar límite de categoría' }).click()
  await expect(finance.getByRole('progressbar', { name: 'Uso del presupuesto de Estudios' })).toHaveAttribute('value', '0')
  await finance.getByRole('button', { name: 'Nuevo movimiento' }).click()
  await finance.getByRole('textbox', { name: 'Concepto', exact: true }).fill('Cuaderno')
  await finance.getByLabel('Importe en euros').fill('6,15')
  await finance.getByLabel('Categoría del movimiento').fill('Estudios')
  await finance.getByRole('button', { name: 'Guardar movimiento' }).click()
  await expect(finance.getByText('Límite superado por', { exact: false })).toContainText(/1,15\s*€/)
  await finance.getByLabel('Mes de finanzas').fill('2026-08')
  await expect(finance.getByRole('progressbar', { name: 'Uso del presupuesto de Estudios' })).toHaveCount(0)
  await finance.getByLabel('Mes de finanzas').fill('2026-07')
  await finance.getByText('Presupuestos por categoría', { exact: true }).click()
  await expect(finance.getByRole('progressbar', { name: 'Uso del presupuesto de Estudios' })).toHaveAttribute('value', '500')
})

test('aplica una regla persistente y permite ajustar la categoría antes de importar', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-10T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  await finance.getByText('Reglas de categorización', { exact: true }).click()
  for (const [pattern, category] of [['café', 'Comida'], ['CAFÉ ESTACIÓN', 'Transporte']]) {
    await finance.getByRole('textbox', { name: 'Si el concepto contiene' }).fill(pattern)
    await finance.getByRole('textbox', { name: 'Categoría que se aplicará' }).fill(category)
    await finance.getByRole('button', { name: 'Guardar regla' }).click()
    await expect(finance.getByText('Regla guardada.')).toBeVisible()
  }
  await page.reload()
  await finance.getByText('Importar extracto CSV', { exact: true }).click()
  await finance.getByLabel('Archivo CSV del banco').setInputFiles({
    name: 'tres-filas.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Fecha;Concepto;Importe;Categoría\n2026-07-10;Cafe estacion;-3,25;\n2026-07-10;Cafe local;-2,50;\n2026-07-10;Cafe externo;-1,20;Ocio\n'),
  })
  await finance.getByRole('button', { name: 'Previsualizar CSV' }).click()
  await expect(finance.getByLabel('Categoría de Cafe estacion')).toHaveValue('Transporte')
  await expect(finance.getByLabel('Categoría de Cafe local')).toHaveValue('Comida')
  await expect(finance.getByLabel('Categoría de Cafe externo')).toHaveValue('Ocio')
  await finance.getByLabel('Categoría de Cafe local').fill('Reunión')
  await finance.getByRole('button', { name: 'Importar movimientos (3)' }).click()
  await expect(finance.getByText('Movimientos importados: 3.')).toBeVisible()
  await expect(finance.locator('.finance-movements li').filter({ hasText: 'Cafe local' })).toContainText('Reunión')
})

test('programa cobros recurrentes y evita contarlos dos veces al registrarlos', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-10T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  await finance.getByText('Gastos recurrentes', { exact: true }).click()
  await finance.getByRole('button', { name: 'Nuevo gasto recurrente' }).click()
  await finance.getByLabel('Concepto recurrente').fill('Suscripción mensual')
  await finance.getByLabel('Importe recurrente en euros').fill('10,00')
  await finance.getByLabel('Fecha del primer cobro').fill('2026-07-31')
  await finance.getByRole('button', { name: 'Guardar gasto recurrente' }).click()
  await expect(finance.getByText('Recurrentes pendientes:', { exact: false })).toContainText(/10,00\s*€/)
  await expect(finance.getByText('Cierre estimado al ritmo actual:', { exact: false })).toContainText(/10,00\s*€/)
  await expect(finance.getByRole('button', { name: 'Editar Suscripción mensual', exact: true })).toHaveCount(0)

  await finance.getByRole('button', { name: 'Registrar cobro de Suscripción mensual' }).click()
  await expect(finance.getByLabel('Vincular a gasto recurrente')).not.toHaveValue('')
  await finance.getByLabel('Fecha del movimiento').fill('2026-07-10')
  await finance.getByRole('button', { name: 'Guardar movimiento' }).click()
  await expect(finance.getByText('Recurrentes pendientes:', { exact: false })).toHaveCount(0)
  await expect(finance.getByText('Cierre estimado al ritmo actual:', { exact: false })).toContainText(/10,00\s*€/)
  await expect(finance.getByRole('button', { name: 'Registrar cobro de Suscripción mensual' })).toHaveCount(0)
  await finance.getByRole('button', { name: 'Pausar Suscripción mensual' }).click()
  await expect(finance.getByRole('button', { name: 'Reanudar Suscripción mensual' })).toBeVisible()
  await expect(finance.getByText('Cierre estimado al ritmo actual:', { exact: false })).toContainText(/10,00\s*€/)
  await finance.getByRole('button', { name: 'Reanudar Suscripción mensual' }).click()
  await expect(finance.getByRole('button', { name: 'Pausar Suscripción mensual' })).toBeVisible()
  await page.reload()
  await finance.getByLabel('Mes de finanzas').fill('2027-02')
  await finance.getByText('Gastos recurrentes', { exact: true }).click()
  await expect(finance.getByText(/Previsto el 28 feb 2027/)).toBeVisible()
  await finance.getByRole('button', { name: 'Pausar Suscripción mensual' }).click()
  await expect(finance.getByText('En pausa', { exact: true })).toBeVisible()
})

test('recuerda el orden de las columnas CSV sin guardar datos del extracto', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-10T08:30:00Z'))
  await page.goto('/#finanzas')
  await page.getByRole('button', { name: 'Omitir' }).click()
  const finance = page.getByRole('region', { name: 'Movimientos y presupuesto' })
  const upload = async () => {
    await finance.getByText('Importar extracto CSV', { exact: true }).click()
    await finance.getByLabel('Archivo CSV del banco').setInputFiles({
      name: 'formato-propio.csv', mimeType: 'text/csv',
      buffer: Buffer.from('A;B;C\n2026-07-10;Cargo de prueba;-2,13\n'),
    })
  }
  await upload()
  await finance.getByRole('combobox', { name: 'Fecha', exact: true }).selectOption('0')
  await finance.getByRole('combobox', { name: 'Concepto', exact: true }).selectOption('1')
  await finance.getByRole('combobox', { name: 'Importe', exact: true }).selectOption('2')
  await finance.getByRole('button', { name: 'Recordar columnas' }).click()
  await expect(finance.getByText('Columnas guardadas para próximos extractos de este formato.')).toBeVisible()
  await page.reload()
  await upload()
  await expect(finance.getByText('Se recuperaron las columnas guardadas para este formato.')).toBeVisible()
  await finance.getByRole('button', { name: 'Previsualizar CSV' }).click()
  await expect(finance.getByText('1 válidos · 0 ya importados · 0 con error')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Cargo de prueba')
})
