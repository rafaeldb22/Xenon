import { movementSchema, normalizeRule, parseCents } from './storage'
import type { CategoryRule, ImportRow, Movement } from './storage'

export const fields = {
  day: 'Fecha',
  title: 'Concepto',
  amount: 'Importe',
  kind: 'Tipo',
  category: 'Categoría',
  account: 'Cuenta',
  reference: 'Identificador externo',
  notes: 'Observaciones',
} as const
const aliases: Record<keyof typeof fields, string[]> = {
  day: ['fecha', 'fechaoperacion', 'fechavalor', 'date', 'bookingdate'],
  title: ['concepto', 'descripcion', 'description', 'movimiento', 'detalle'],
  amount: ['importe', 'cantidad', 'amount', 'importeoficial', 'importeeur'],
  kind: ['tipo', 'tipomovimiento', 'type'],
  category: ['categoria', 'category'],
  account: ['cuenta', 'account', 'iban'],
  reference: ['id', 'referencia', 'identificador', 'reference'],
  notes: ['observaciones', 'notas', 'notes'],
}
export type Mapping = Record<keyof typeof fields, number>
type Source = { signature: string; headers: string[]; rows: string[][]; mapping: Mapping }
type ReadyRow = ImportRow & { line: number }
type Preview = { rows: ReadyRow[]; errors: { line: number; message: string }[] }

const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')

function splitCsv(content: string, separator: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const addField = () => { row.push(field.trim()); field = ''; closed = false }
  const addRow = () => { addField(); if (row.some(Boolean)) rows.push(row); row = [] }
  for (let i = 0; i < content.length; i++) {
    const char = content[i]
    if (quoted) {
      if (char === '"' && content[i + 1] === '"') { field += '"'; i++ }
      else if (char === '"') { quoted = false; closed = true }
      else field += char
    } else if (char === separator) {
      addField()
      if (row.length > 100) throw new Error('El CSV supera las 100 columnas.')
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && content[i + 1] === '\n') i++
      addRow()
      if (rows.length > 2001) throw new Error('El CSV supera los 2.000 movimientos.')
    } else if (!closed && char === '"' && !field.trim()) {
      field = ''
      quoted = true
    } else if (!closed || char === ' ') {
      field += char
    } else {
      throw new Error('El CSV contiene una celda entre comillas no válida.')
    }
  }
  if (quoted) throw new Error('El CSV contiene comillas sin cerrar.')
  addRow()
  if (rows.length > 2001) throw new Error('El CSV supera los 2.000 movimientos.')
  return rows
}

export async function readBankFile(file: File): Promise<Source> {
  if (file.size > 2 * 1024 * 1024) throw new Error('El archivo supera el límite de 2 MB.')
  const bytes = await file.arrayBuffer()
  let content
  try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { content = new TextDecoder('windows-1252').decode(bytes) }

  let best: { score: number; rows: string[][] } | undefined
  for (const separator of [';', ',', '\t']) {
    let candidate
    try { candidate = splitCsv(content, separator) } catch { continue }
    const header = candidate[0]
    if (!header || header.length < 3 || candidate.length < 2) continue
    const known = header.filter(value => Object.values(aliases).some(list => list.includes(normalized(value)))).length
    const consistency = candidate.slice(1).filter(row => row.length === header.length).length / (candidate.length - 1)
    const score = known * 10 + consistency
    if (!best || score > best.score) best = { score, rows: candidate }
  }
  if (!best) throw new Error('El archivo debe ser un CSV válido con encabezados de fecha, concepto e importe.')
  const [headers, ...rows] = best.rows
  const mapping = Object.fromEntries(Object.entries(aliases).map(([field, names]) => [
    field, headers.findIndex(header => names.includes(normalized(header))),
  ])) as Mapping
  return { signature: await hash(JSON.stringify(headers.map(header => header.normalize('NFC')))), headers, rows, mapping }
}

function dayFrom(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const match = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`
  throw new Error('Formato de fecha no reconocido.')
}

function centsFrom(value: string) {
  const match = value.trim().replace(/\s|€|EUR/gi, '').replace(/^\((.*)\)$/, '-$1').match(/^([+-]?)([\d.,]+)$/)
  if (!match) throw new Error('Importe en euros no válido.')
  const digits = match[2]
  const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','))
  const decimals = last >= 0 && digits.length - last - 1 <= 2
  const before = decimals ? digits.slice(0, last) : digits
  const after = decimals ? digits.slice(last + 1) : ''
  if ((decimals && !after) || !/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(before)) {
    throw new Error('Separadores del importe no válidos.')
  }
  const cents = parseCents(decimals ? before.replace(/[.,]/g, '') + '.' + after : before.replace(/[.,]/g, ''))
  if (!cents) throw new Error('El importe debe ser mayor que cero.')
  return { cents, negative: match[1] === '-' }
}

function kindFrom(value: string, negative: boolean): Movement['kind'] {
  if (!value) return negative ? 'expense' : 'income'
  switch (normalized(value)) {
    case 'gasto': case 'expense': case 'debito': case 'cargo': return 'expense'
    case 'ingreso': case 'income': case 'credito': case 'abono': return 'income'
    case 'devolucion': case 'refund': return 'refund'
    case 'transferenciapropia': case 'transfer': return 'transfer'
    default: throw new Error('Tipo de movimiento no reconocido.')
  }
}

async function hash(value: string) {
  const encoded = new TextEncoder().encode(value)
  const bytes = await crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function previewBankRows(source: Source, mapping: Mapping, fallbackAccount: string, rules: CategoryRule[]): Promise<Preview> {
  if ([mapping.day, mapping.title, mapping.amount].some(index => index < 0)) throw new Error('Asocia las columnas de fecha, concepto e importe.')
  const occurrence = new Map<string, number>()
  const rows: ReadyRow[] = []
  const errors: Preview['errors'] = []
  const references = new Set<string>()
  const pending: Array<{ movement: Movement; line: number; identifier: string }> = []

  for (const [index, raw] of source.rows.entries()) {
    const line = index + 2
    const get = (field: keyof Mapping) => raw[mapping[field]]?.trim() ?? ''
    try {
      if (raw.length !== source.headers.length) throw new Error('Número de columnas distinto al encabezado.')
      const { cents, negative } = centsFrom(get('amount'))
      const title = get('title')
      const comparable = normalizeRule(title)
      const category = get('category') || rules.find(rule => comparable.includes(rule.pattern))?.category || ''
      const parsed = movementSchema.safeParse({
        id: crypto.randomUUID(), day: dayFrom(get('day')), kind: kindFrom(get('kind'), negative),
        cents, title, category, account: get('account') || fallbackAccount.trim(), notes: get('notes'),
      })
      if (!parsed.success) throw new Error('Fecha, concepto o campos de texto no válidos.')
      const movement = parsed.data
      const reference = get('reference')
      let identifier
      if (reference) {
        identifier = JSON.stringify(['external', movement.account, reference])
        if (references.has(identifier)) throw new Error('Identificador externo repetido en el archivo.')
        references.add(identifier)
      } else {
        const base = JSON.stringify([movement.account, movement.day, movement.title, movement.kind, movement.cents])
        const index = (occurrence.get(base) ?? 0) + 1
        occurrence.set(base, index)
        identifier = JSON.stringify(['derived', base, index])
      }
      pending.push({ movement, line, identifier })
    } catch (reason) {
      errors.push({ line, message: reason instanceof Error ? reason.message : 'Fila no válida.' })
    }
  }

  for (const item of await Promise.all(pending.map(async ({ movement, line, identifier }) =>
    ({ movement, line, fingerprint: await hash(identifier) })))) rows.push(item)
  return { rows, errors }
}
