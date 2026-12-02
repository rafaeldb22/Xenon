import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'

const priority = z.strictObject({
  title: z.string().trim().max(120).refine(title => !title.includes('\0')),
  completed: z.boolean(),
})
const list = z.tuple([priority, priority, priority])
export type Priority = z.infer<typeof priority>
export type PriorityList = z.infer<typeof list>

const empty = () => ({ title: '', completed: false })
const key = (day: string) => 'xenon.priorities.v1.' + day

export async function readPriorities(day: string): Promise<PriorityList> {
  if (desktop) return list.parse(await invoke('read_priorities', { day }))
  const value = localStorage.getItem(key(day))
  return value === null ? [empty(), empty(), empty()] : list.parse(JSON.parse(value))
}

export async function savePriorities(day: string, candidate: PriorityList) {
  const values = list.parse(candidate)
  values.forEach(item => { if (!item.title) item.completed = false })
  if (desktop) await invoke('save_priorities', { day, priorities: values })
  else if (values.some(item => item.title)) localStorage.setItem(key(day), JSON.stringify(values))
  else localStorage.removeItem(key(day))
  return values
}
