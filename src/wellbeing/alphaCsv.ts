import { adjacentDay, maxDay, minDay } from '../agenda/time'
import { readCsvText, splitCsv } from '../imports/csv'
import type { Exercise, Workout } from './storage'

export const alphaFields = {
  plan: 'Plan', day: 'Día de entrenamiento', exercise: 'Ejercicio',
  sets: 'Series', reps: 'Repeticiones', weight: 'Peso',
} as const
const aliases: Record<keyof typeof alphaFields, string[]> = {
  plan: ['plan', 'planname', 'trainingplan', 'workoutplan', 'nombreplan', 'nombredelplan'],
  day: ['day', 'dayname', 'trainingday', 'workout', 'workoutname', 'session', 'dia', 'diadeentrenamiento', 'entrenamiento', 'sesion', 'rutina'],
  exercise: ['exercise', 'exercisename', 'ejercicio', 'nombreejercicio', 'nombredelejercicio'],
  sets: ['sets', 'setcount', 'series', 'numerodeseries'],
  reps: ['reps', 'repetitions', 'targetreps', 'repeticiones', 'rep', 'repsrange'],
  weight: ['weight', 'weightkg', 'weightlbs', 'load', 'peso', 'pesokg', 'pesolb', 'carga'],
}
export type AlphaMapping = Record<keyof typeof alphaFields, number>
type Source = { headers: string[]; rows: string[][]; mapping: AlphaMapping }
export type Group = { label: string; exercises: Exercise[] }
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')

export async function readAlphaCsv(file: File): Promise<Source> {
  const content = await readCsvText(file)
  let best: { score: number; rows: string[][] } | undefined
  for (const delimiter of [';', ',', '\t']) {
    let candidate
    try { candidate = splitCsv(content, delimiter) } catch { continue }
    const header = candidate[0]
    if (!header || header.length < 2 || candidate.length < 2) continue
    const known = header.filter(value => Object.values(aliases).some(list => list.includes(normalize(value)))).length
    const matches = candidate.slice(1).filter(row => row.length === header.length).length / (candidate.length - 1)
    const score = known * 10 + matches
    if (!best || score > best.score) best = { score, rows: candidate }
  }
  if (!best) throw new Error('Elige un CSV de planes con encabezados.')
  const [headers, ...rows] = best.rows
  const mapping = Object.fromEntries(Object.entries(aliases).map(([field, names]) =>
    [field, headers.findIndex(header => names.includes(normalize(header)))])) as AlphaMapping
  return { headers, rows, mapping }
}

export function alphaPlans(source: Source, mapping: AlphaMapping) {
  return [...new Set(source.rows.map(row => row[mapping.plan]?.trim()).filter(Boolean))]
}

function count(value: string, maximum: number) {
  const number = Number(value)
  if (!value) return null
  if (!/^\d+$/.test(value) || number < 1 || number > maximum) throw new Error('Número fuera del intervalo permitido.')
  return number
}

export function buildAlphaGroups(source: Source, mapping: AlphaMapping, plan: string, unit: 'kg' | 'lb') {
  if (mapping.day < 0 || mapping.exercise < 0 || mapping.day === mapping.exercise) throw new Error('Asocia columnas distintas para el día de entrenamiento y el ejercicio.')
  if (mapping.plan >= 0 && alphaPlans(source, mapping).length > 1 && !plan) throw new Error('Selecciona el plan que quieres importar.')
  const groups = new Map<string, Group>()
  const errors: string[] = []
  for (const [index, row] of source.rows.entries()) {
    const get = (field: keyof AlphaMapping) => row[mapping[field]]?.trim() ?? ''
    if (plan && get('plan') !== plan) continue
    try {
      if (row.length !== source.headers.length) throw new Error('El número de columnas no coincide.')
      const label = get('day')
      let name = get('exercise')
      if (!label || label.length > 120 || !name) throw new Error('Falta el día de entrenamiento o el ejercicio.')
      const sets = count(get('sets'), 200)
      const repsText = get('reps')
      const reps = /^\d{1,4}\s*[-–]\s*\d{1,4}$/.test(repsText) ? null : count(repsText, 1000)
      if (reps === null && repsText) name += ` · ${repsText.replace(/\s+/g, '')} reps`
      if (name.length > 100) throw new Error('Nombre de ejercicio demasiado largo.')
      const weight = get('weight').replace(',', '.')
      if (weight && !/^\d+(?:\.\d{1,3})?$/.test(weight)) throw new Error('Peso no válido.')
      const grams = weight ? Math.round(Number(weight) * (unit === 'kg' ? 1000 : 453.59237)) : null
      if (grams !== null && grams > 2_000_000) throw new Error('Peso fuera del límite.')
      const group = groups.get(label) ?? { label, exercises: [] }
      if (group.exercises.length >= 25) throw new Error('Xenon admite hasta 25 ejercicios por sesión.')
      group.exercises.push({ name, sets, reps, grams })
      groups.set(label, group)
    } catch (reason) {
      errors.push(`Fila ${index + 2}: ${reason instanceof Error ? reason.message : 'Datos no válidos.'}`)
    }
  }
  if (!groups.size) throw new Error(errors[0] ?? 'No se encontró ninguna sesión en el plan.')
  if (groups.size > 14) throw new Error('Selecciona un plan con un máximo de 14 sesiones distintas.')
  return { groups: [...groups.values()], errors }
}

export function matchingWeekday(label: string) {
  const names = [['lunes', 'monday'], ['martes', 'tuesday'], ['miercoles', 'wednesday'], ['jueves', 'thursday'],
    ['viernes', 'friday'], ['sabado', 'saturday'], ['domingo', 'sunday']]
  return names.findIndex(aliases => aliases.some(name => normalize(label).startsWith(name)))
}

async function stableId(input: unknown) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(input))))
  bytes[6] = (bytes[6] & 15) | 128
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export async function scheduleAlpha(groups: Group[], assignments: number[], monday: string, weeks: number): Promise<Workout[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(monday) || monday < minDay || monday > maxDay || new Date(monday + 'T00:00Z').getUTCDay() !== 1) {
    throw new Error('Selecciona un lunes para iniciar el plan.')
  }
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 12) throw new Error('Elige entre 1 y 12 semanas.')
  if (assignments.length !== groups.length || assignments.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw new Error('Asigna un día de la semana a cada sesión.')
  }
  const pending = Array.from({ length: weeks }, (_, week) => groups.map(async ({ label, exercises }, index): Promise<Workout> => {
    const day = adjacentDay(monday, week * 7 + assignments[index])
    if (day > maxDay) throw new Error('El plan supera el intervalo de fechas admitido.')
    return { id: await stableId(['alpha-progression-v1', day, label, exercises]), title: label, day, status: 'planned', minutes: null, exercises }
  })).flat()
  return (await Promise.all(pending)).sort((a, b) => a.day.localeCompare(b.day))
}
