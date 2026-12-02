import { labels } from './storage'
import type { Movement } from './storage'

function escapeCell(value: string) {
  // Neutralize text that spreadsheet software could interpret as a formula.
  const text = /^[\s]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value) ? "'" + value : value
  return '"' + text.replaceAll('"', '""') + '"'
}

export function exportMonthCsv(month: string, movements: Movement[]) {
  const rows = [
    ['Fecha', 'Concepto', 'Importe', 'Tipo', 'Categoría', 'Cuenta', 'Observaciones'],
    ...movements.map(item => [
      item.day, item.title, (item.cents / 100).toFixed(2).replace('.', ','),
      labels[item.kind], item.category, item.account, item.notes,
    ]),
  ]
  const output = '\uFEFF' + rows.map(row => row.map(escapeCell).join(';')).join('\r\n') + '\r\n'
  const url = URL.createObjectURL(new Blob([output], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.download = `xenon-finanzas-${month}.csv`
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
