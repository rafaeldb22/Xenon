import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'
import { fields } from './csv'
import type { Mapping } from './csv'

const key = 'xenon.finance.csv-formats.v1'
const columns = z.array(z.number().int().min(-1).max(99)).length(8)
const stored = z.record(z.string().regex(/^[a-f0-9]{64}$/), columns)
const keys = Object.keys(fields) as (keyof Mapping)[]
const read = () => stored.parse(JSON.parse(localStorage.getItem(key) ?? '{}'))

export async function readMapping(signature: string, width: number) {
  const values = desktop ? await invoke('read_finance_csv_mapping', { signature }) : read()[signature]
  const parsed = columns.safeParse(values)
  if (!parsed.success || parsed.data.some(index => index >= width)) return undefined
  return Object.fromEntries(keys.map((field, index) => [field, parsed.data[index]])) as Mapping
}

export async function saveMapping(signature: string, mapping: Mapping) {
  const values = columns.parse(keys.map(field => mapping[field]))
  const required = values.slice(0, 3)
  if (new Set(required).size !== 3 || required.some(value => value < 0)) throw new Error('Asocia columnas distintas para fecha, concepto e importe.')
  if (desktop) return invoke<void>('save_finance_csv_mapping', { signature, columns: values })
  localStorage.setItem(key, JSON.stringify({ ...read(), [signature]: values }))
}
