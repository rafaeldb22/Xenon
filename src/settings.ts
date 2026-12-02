import { invoke, isTauri } from '@tauri-apps/api/core'
import { z } from 'zod'

export const themes = [
  ['dark', 'Xenon Dark'],
  ['light', 'Xenon Light'],
  ['warm', 'Warm'],
  ['system', 'Sistema'],
  ['custom', 'Personalizado'],
] as const

const settingsSchema = z.object({
  name: z.string().trim().max(80),
  theme: z.enum(['dark', 'light', 'warm', 'system', 'custom']),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  sidebarCollapsed: z.boolean(),
  assistantVisible: z.boolean(),
  setupDone: z.boolean(),
})

export type Settings = z.infer<typeof settingsSchema>

export const defaults: Settings = {
  name: '',
  theme: 'dark',
  accent: '#9385f5',
  sidebarCollapsed: false,
  assistantVisible: true,
  setupDone: false,
}

const storageKey = 'xenon.settings.v1'

export const desktop = isTauri()

export async function readSettings(): Promise<Settings> {
  const serialized = desktop
    ? await invoke<string | null>('read_settings')
    : localStorage.getItem(storageKey)

  return serialized === null ? defaults : settingsSchema.parse(JSON.parse(serialized))
}

export async function saveSettings(candidate: Settings): Promise<Settings> {
  const settings = settingsSchema.parse(candidate)
  if (desktop) {
    await invoke('save_settings', { settings })
  } else {
    localStorage.setItem(storageKey, JSON.stringify(settings))
  }
  return settings
}
