import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'

const date = z.iso.date().refine(day => day >= '1970-01-01' && day <= '9998-12-31')
const range = (min: number, max: number) => z.number().int().min(min).max(max)
const entrySchema = z.strictObject({
  day: date,
  sleepMinutes: range(0, 1440).nullable(),
  steps: range(0, 200000).nullable(),
  waterMl: range(0, 30000).nullable(),
})
const preferenceSchema = z.strictObject({
  glassMl: range(1, 2000),
  stepsGoal: range(1, 200000).nullable(),
  waterGoalMl: range(1, 30000).nullable(),
  sleepGoalMinutes: range(1, 1440).nullable(),
})
const windowSchema = z.strictObject({ days: z.array(entrySchema), preferences: preferenceSchema.nullable() })
export type HealthDay = z.infer<typeof entrySchema>
export type HealthWindow = z.infer<typeof windowSchema>
export type Preferences = z.infer<typeof preferenceSchema>

const key = 'xenon.health.v1'
const preview = () => windowSchema.parse(JSON.parse(localStorage.getItem(key) ?? '{"days":[],"preferences":null}'))
const write = (value: HealthWindow) => localStorage.setItem(key, JSON.stringify(value))
export const defaultPreferences: Preferences = { glassMl: 250, stepsGoal: null, waterGoalMl: null, sleepGoalMinutes: null }
export const emptyDay = (day: string): HealthDay => ({ day, sleepMinutes: null, steps: null, waterMl: null })

export async function readHealth(first: string, last: string) {
  date.parse(first)
  date.parse(last)
  if (desktop) return windowSchema.parse(await invoke('read_health', { first, last }))
  const data = preview()
  return { ...data, days: data.days.filter(item => item.day >= first && item.day <= last) }
}

export async function saveHealthDay(value: HealthDay) {
  const entry = entrySchema.parse(value)
  if (desktop) return invoke<void>('save_health_day', { entry })
  const data = preview()
  data.days = data.days.filter(item => item.day !== entry.day)
  if ([entry.steps, entry.sleepMinutes, entry.waterMl].some(item => item !== null)) data.days.push(entry)
  write(data)
}

export async function adjustWater(day: string, change: number) {
  date.parse(day)
  range(-2000, 2000).refine(value => value !== 0).parse(change)
  if (desktop) return invoke<void>('adjust_health_water', { day, change })
  const data = preview()
  const entry = data.days.find(item => item.day === day)
  const next = range(0, 30000).parse((entry?.waterMl ?? 0) + change)
  if (entry) entry.waterMl = next
  else data.days.push({ ...emptyDay(day), waterMl: next })
  write(data)
}

export async function savePreferences(value: Preferences) {
  const preferences = preferenceSchema.parse(value)
  if (desktop) return invoke<void>('save_health_preferences', { preferences })
  write({ ...preview(), preferences })
}
