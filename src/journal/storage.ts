import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { maxDay, minDay } from '../agenda/time'
import { desktop } from '../settings'

export const titleLimit = 120
export const bodyLimit = 12000
export const pageSize = 12
const storageKey = 'xenon.journal.v1'
const daySchema = z.iso.date().refine(day => day >= minDay && day <= maxDay)
const summary = z.strictObject({
  day: daySchema,
  title: z.string().trim().max(titleLimit).refine(title => !/[\r\n\0]/.test(title)),
})
const entry = summary.extend({ body: z.string().trim().min(1).max(bodyLimit).refine(body => !body.includes('\0')) })
const entries = z.array(entry)
export type JournalEntry = z.infer<typeof entry>
export type JournalSummary = z.infer<typeof summary>

const readLocal = () => entries.parse(JSON.parse(localStorage.getItem(storageKey) ?? '[]'))

export async function listJournal(before?: string) {
  if (before) daySchema.parse(before)
  if (desktop) return z.array(summary).parse(await invoke('list_journal', { before: before ?? null }))
  return readLocal().filter(item => !before || item.day < before)
    .sort((a, b) => b.day.localeCompare(a.day)).slice(0, pageSize + 1).map(({ day, title }) => ({ day, title }))
}

export async function readJournal(day: string) {
  daySchema.parse(day)
  if (desktop) return entry.nullable().parse(await invoke('read_journal', { day }))
  return readLocal().find(item => item.day === day) ?? null
}

export async function saveJournal(input: JournalEntry) {
  const parsed = entry.safeParse(input)
  if (!parsed.success) throw new Error('Escribe una entrada válida de hasta 12.000 caracteres.')
  const value = parsed.data
  if (desktop) return entry.parse(await invoke('save_journal', { entry: value }))
  localStorage.setItem(storageKey, JSON.stringify([...readLocal().filter(item => item.day !== value.day), value]))
  return value
}

export async function deleteJournal(day: string) {
  daySchema.parse(day)
  if (desktop) return invoke<void>('delete_journal', { day })
  localStorage.setItem(storageKey, JSON.stringify(readLocal().filter(item => item.day !== day)))
}
