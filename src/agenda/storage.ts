import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'
import { dayBounds } from './time'

export const colors = { violet: 'Violeta', green: 'Verde', blue: 'Azul', amber: 'Ámbar' } as const
const text = (max: number) => z.string().trim().max(max).refine(value => !value.includes('\0'))
const timestamp = z.number().int().min(-86400000).max(253402300799999)
export const eventSchema = z.strictObject({
  id: z.uuid(),
  title: text(120).refine(value => value.length > 0),
  startMs: timestamp,
  endMs: timestamp,
  category: text(60),
  color: z.enum(['violet', 'green', 'blue', 'amber']),
  location: text(200),
  description: text(2000),
  cancelled: z.boolean(),
}).refine(value => value.endMs > value.startMs)
const eventsSchema = z.array(eventSchema)
export type AgendaEvent = z.infer<typeof eventSchema>

const storageKey = 'xenon.agenda.v1'
const readPreview = () => eventsSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? '[]'))
const writePreview = (events: AgendaEvent[]) => localStorage.setItem(storageKey, JSON.stringify(events))

export async function listEvents(day: string, last = day) {
  const bounds = { startMs: dayBounds(day).startMs, endMs: dayBounds(last).endMs }
  if (desktop) return eventsSchema.parse(await invoke('list_events', bounds))
  return readPreview()
    .filter(event => event.startMs < bounds.endMs && event.endMs > bounds.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id))
}

export async function saveEvent(event: AgendaEvent, editing: boolean) {
  const value = eventSchema.parse(event)
  if (desktop) return invoke<void>('save_event', { event: value, editing })
  const events = readPreview()
  const exists = events.some(item => item.id === value.id)
  if (editing !== exists) throw new Error('El evento ha cambiado.')
  writePreview([...events.filter(item => item.id !== value.id), value])
}

export async function deleteEvent(id: string) {
  if (desktop) return invoke<void>('delete_event', { id })
  writePreview(readPreview().filter(item => item.id !== id))
}

export async function importEvents(source: 'xenon' | 'oganesson-takenotes', events: AgendaEvent[]) {
  if (desktop) return invoke<number>('import_events', { source, events })
  const existing = readPreview()
  const ids = new Set(existing.map(event => event.id))
  const added = events.filter(event => !ids.has(event.id))
  writePreview([...existing, ...added])
  return added.length
}
