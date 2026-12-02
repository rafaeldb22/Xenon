import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'

export const labels = { expense: 'Gasto', income: 'Ingreso', refund: 'Devolución', transfer: 'Transferencia propia' }
const max = 1_000_000_000
const text = (length: number) => z.string().trim().max(length).refine(value => !value.includes('\0'))
const centsSchema = z.number().int().min(0).max(max)
export const movementSchema = z.strictObject({
  id: z.uuid(),
  day: z.iso.date().refine(day => day >= '1970-01-01' && day <= '9998-12-31'),
  kind: z.enum(['expense', 'income', 'refund', 'transfer']),
  cents: centsSchema.min(1),
  title: text(120).refine(Boolean),
  category: text(60),
  account: text(60),
  notes: text(1000),
  recurringId: z.uuid().nullable().default(null),
})
const recurringSchema = z.strictObject({
  id: z.uuid(),
  title: text(120).refine(Boolean),
  category: text(60),
  account: text(60),
  cents: centsSchema.min(1),
  firstDay: z.iso.date().refine(day => day >= '1970-01-01' && day <= '9998-12-31'),
  frequency: z.enum(['monthly', 'yearly']),
  active: z.boolean(),
})
export type RecurringExpense = z.infer<typeof recurringSchema>
const categoryBudget = z.strictObject({ category: text(60).refine(Boolean), cents: centsSchema })
const monthData = z.strictObject({ budget: centsSchema.nullable(), movements: z.array(movementSchema), categoryBudgets: z.array(categoryBudget) })
const ruleSchema = z.strictObject({ pattern: text(120).refine(Boolean), category: text(60).refine(Boolean) })
export type CategoryRule = z.infer<typeof ruleSchema>
const previewSchema = z.strictObject({
  budgets: z.record(z.string(), centsSchema),
  movements: z.array(movementSchema),
  categoryBudgets: z.record(z.string(), z.array(categoryBudget)).default({}),
  recurring: z.array(recurringSchema).default([]),
  rules: z.array(ruleSchema).default([]),
  batches: z.array(z.string()).default([]),
  imports: z.array(z.object({ fingerprint: z.string(), movementId: z.string(), batchId: z.string().nullable(), edited: z.boolean() })).default([]),
})
export type Movement = z.infer<typeof movementSchema>
export type FinanceMonth = z.infer<typeof monthData>

const key = 'xenon.finance.v1'
const readPreview = () => previewSchema.parse(JSON.parse(localStorage.getItem(key) ?? '{"budgets":{},"movements":[]}'))
const writePreview = (data: z.infer<typeof previewSchema>) => localStorage.setItem(key, JSON.stringify(data))

export function validMonth(month: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= '1970-01' && month <= '9998-12'
}

export function parseCents(input: string) {
  const match = input.trim().match(/^(\d{1,8})(?:[,.](\d{1,2}))?$/)
  if (!match) throw new Error('Introduce un importe con hasta dos decimales.')
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (cents > max) throw new Error('El importe supera el límite.')
  return cents
}

export async function readMonth(month: string) {
  if (!validMonth(month)) throw new Error('Mes no válido.')
  if (desktop) return monthData.parse(await invoke('read_finance_month', { month }))
  const data = readPreview()
  return {
    budget: data.budgets[month] ?? null,
    categoryBudgets: data.categoryBudgets[month] ?? [],
    movements: data.movements.filter(item => item.day.startsWith(month + '-')).sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id)),
  }
}

export async function saveMovement(candidate: Movement, editing: boolean) {
  const movement = movementSchema.parse(candidate)
  if (desktop) return invoke<void>('save_finance_movement', { movement, editing })
  const data = readPreview()
  if (movement.recurringId && (
    movement.kind !== 'expense' || !data.recurring.some(item => item.id === movement.recurringId) ||
    data.movements.some(item => item.id !== movement.id && item.recurringId === movement.recurringId && item.day.slice(0, 7) === movement.day.slice(0, 7))
  )) throw new Error('Ese pago recurrente ya está registrado en este mes o no está disponible.')
  const index = data.movements.findIndex(item => item.id === movement.id)
  if (editing !== (index !== -1)) throw new Error('El movimiento ha cambiado.')
  if (editing) {
    data.movements[index] = movement
    const imported = data.imports.find(item => item.movementId === movement.id)
    if (imported) imported.edited = true
  }
  else data.movements.push(movement)
  writePreview(data)
}

export async function deleteMovement(id: string) {
  if (desktop) return invoke<void>('delete_finance_movement', { id })
  const data = readPreview()
  data.movements = data.movements.filter(item => item.id !== id)
  data.imports = data.imports.filter(item => item.movementId !== id)
  writePreview(data)
}

export async function setBudget(month: string, value: number | null) {
  if (!validMonth(month)) throw new Error('Mes no válido.')
  const cents = centsSchema.nullable().parse(value)
  if (desktop) return invoke<void>('set_finance_budget', { month, cents })
  const data = readPreview()
  if (cents === null) delete data.budgets[month]
  else data.budgets[month] = cents
  writePreview(data)
}

const importRowSchema = z.strictObject({ movement: movementSchema, fingerprint: z.string().regex(/^[a-f0-9]{64}$/) })
const batchSchema = z.strictObject({ id: z.uuid(), imported: z.number().int().min(0).max(2000) })
export type ImportRow = z.infer<typeof importRowSchema>
export type ImportBatch = z.infer<typeof batchSchema>

export async function financeDuplicates(fingerprints: string[]): Promise<string[]> {
  if (desktop) return z.array(z.string()).parse(await invoke('finance_existing_imports', { fingerprints }))
  const imported = new Set(readPreview().imports.map(item => item.fingerprint))
  return fingerprints.filter(fingerprint => imported.has(fingerprint))
}

export async function importFinanceRows(input: ImportRow[]): Promise<ImportBatch> {
  const rows = z.array(importRowSchema).min(1).max(2000).parse(input)
  const batchId = crypto.randomUUID()
  if (desktop) return batchSchema.parse(await invoke('import_finance_rows', { batchId, rows }))
  const data = readPreview()
  const known = new Set(data.imports.map(item => item.fingerprint))
  let imported = 0
  for (const { movement, fingerprint } of rows) {
    if (known.has(fingerprint)) continue
    known.add(fingerprint)
    data.movements.push(movement)
    data.imports.push({ fingerprint, movementId: movement.id, batchId, edited: false })
    imported++
  }
  if (imported) {
    data.batches.push(batchId)
    writePreview(data)
  }
  return { id: batchId, imported }
}

export async function lastFinanceImport(): Promise<ImportBatch | null> {
  if (desktop) return batchSchema.nullable().parse(await invoke('latest_finance_import'))
  const data = readPreview()
  for (const id of [...data.batches].reverse()) {
    const imported = data.imports.filter(item => item.batchId === id && !item.edited).length
    if (imported) return { id, imported }
  }
  return null
}

export async function undoFinanceImport(batchId: string) {
  if (desktop) return invoke<void>('undo_finance_import', { batchId })
  const data = readPreview()
  const removed = new Set(data.imports.filter(item => item.batchId === batchId && !item.edited).map(item => item.movementId))
  data.movements = data.movements.filter(item => !removed.has(item.id))
  data.imports = data.imports.filter(item => !removed.has(item.movementId)).map(item =>
    item.batchId === batchId ? { ...item, batchId: null } : item,
  )
  data.batches = data.batches.filter(id => id !== batchId)
  writePreview(data)
}

export async function setCategoryBudget(month: string, name: string, value: number | null) {
  if (!validMonth(month)) throw new Error('Mes no válido.')
  const category = text(60).refine(Boolean).parse(name)
  const cents = centsSchema.nullable().parse(value)
  if (desktop) return invoke<void>('set_finance_category_budget', { month, category, cents })
  const data = readPreview()
  const budgets = (data.categoryBudgets[month] ?? []).filter(item => item.category !== category)
  if (cents !== null) budgets.push({ category, cents })
  data.categoryBudgets[month] = budgets
  writePreview(data)
}

export const normalizeRule = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-ES').trim().replace(/\s+/g, ' ')

export async function readRules() {
  const rules = desktop ? z.array(ruleSchema).parse(await invoke('read_finance_rules')) : readPreview().rules
  return [...rules].sort((a, b) => b.pattern.length - a.pattern.length || a.pattern.localeCompare(b.pattern, 'es-ES'))
}

export async function saveRule(input: string, value: string | null) {
  const pattern = text(120).refine(Boolean).parse(normalizeRule(input))
  const category = text(60).refine(Boolean).nullable().parse(value)
  if (desktop) return invoke<void>('save_finance_rule', { pattern, category })
  const data = readPreview()
  data.rules = data.rules.filter(item => item.pattern !== pattern)
  if (category !== null) data.rules.push({ pattern, category })
  writePreview(data)
}

export async function readRecurring() {
  return desktop ? z.array(recurringSchema).parse(await invoke('read_finance_recurring')) : readPreview().recurring
}

export async function saveRecurring(input: RecurringExpense, editing: boolean) {
  const recurring = recurringSchema.parse(input)
  if (desktop) return invoke<void>('save_finance_recurring', { recurring, editing })
  const data = readPreview()
  const index = data.recurring.findIndex(item => item.id === recurring.id)
  if (editing !== (index !== -1)) throw new Error('El gasto recurrente ha cambiado.')
  if (editing) data.recurring[index] = recurring
  else data.recurring.push(recurring)
  writePreview(data)
}
