import { zone } from '../calendar'

const local = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const hour = new Intl.DateTimeFormat('es-ES', {
  timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export const localInput = (ms: number) => local.format(ms).replace(' ', 'T')
export const formatHour = (ms: number) => hour.format(ms)
export const minDay = '1970-01-01'
export const maxDay = '9998-12-31'
const dayMs = 86_400_000

export function madridInstant(input: string) {
  const utc = Date.parse(input + 'Z')
  if (!Number.isFinite(utc)) throw new Error('Introduce una fecha y una hora válidas.')
  // Sample both sides of the transition to check every possible Madrid offset.
  const offsets = [utc - dayMs, utc + dayMs].map(sample => Date.parse(localInput(sample) + 'Z') - sample)
  const matches = [...new Set(offsets)].map(offset => utc - offset).filter(ms => localInput(ms) === input)
  if (matches.length !== 1) throw new Error('Esa hora es inexistente o se repite por el cambio horario de Madrid. Elige otra.')
  return matches[0]
}

export function adjacentDay(day: string, delta: number) {
  return new Date(Date.parse(day + 'T00:00Z') + delta * dayMs).toISOString().slice(0, 10)
}

export function dayBounds(day: string) {
  return { startMs: madridInstant(day + 'T00:00'), endMs: madridInstant(adjacentDay(day, 1) + 'T00:00') }
}
