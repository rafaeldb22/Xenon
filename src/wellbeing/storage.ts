import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'
import { minDay, maxDay } from '../agenda/time'

const day = z.iso.date().refine(value => value >= minDay && value <= maxDay)
const text = (max: number) => z.string().trim().max(max).refine(value => !value.includes('\0'))
const integer = (min: number, max: number) => z.number().int().min(min).max(max)
const exercise = z.strictObject({
  name: text(100).refine(Boolean), sets: integer(1, 200).nullable(),
  reps: integer(1, 1000).nullable(), grams: integer(0, 2000000).nullable(),
})
const workout = z.strictObject({
  id: z.uuid(), day, title: text(120).refine(Boolean), status: z.enum(['planned', 'completed', 'rest']),
  minutes: integer(1, 1440).nullable(), exercises: z.array(exercise).max(25),
  source: z.literal('alpha-progression').optional(),
}).refine(value => value.status !== 'rest' || (value.minutes === null && value.exercises.length === 0))
const mood = z.strictObject({ day, level: integer(1, 5), context: text(120), note: text(2000) })
export type Workout = z.infer<typeof workout>
export type Exercise = z.infer<typeof exercise>
export type Mood = z.infer<typeof mood>

const workouts = z.array(workout)
const moods = z.array(mood)
const previewSchema = z.strictObject({ workouts, moods })
const storageKey = 'xenon.wellbeing.v1'
const read = () => previewSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? '{"workouts":[],"moods":[]}'))
const write = (value: z.infer<typeof previewSchema>) => localStorage.setItem(storageKey, JSON.stringify(value))

export async function readWorkouts(first: string, last: string) {
  if (desktop) return workouts.parse(await invoke('read_workouts', { first, last }))
  return read().workouts.filter(item => item.day >= first && item.day <= last).sort((a, b) => b.day.localeCompare(a.day))
}

export async function saveWorkout(input: Workout, editing: boolean) {
  const value = workout.parse(input)
  if (desktop) return invoke<void>('save_workout', { workout: value, editing })
  const data = read()
  const index = data.workouts.findIndex(item => item.id === value.id)
  if (editing !== (index !== -1)) throw new Error('La sesión ha cambiado.')
  if (editing) data.workouts[index] = { ...value, source: data.workouts[index].source }
  else data.workouts.unshift(value)
  write(data)
}

export async function deleteWorkout(id: string) {
  if (desktop) return invoke<void>('delete_workout', { id })
  const data = read()
  data.workouts = data.workouts.filter(item => item.id !== id)
  write(data)
}

export async function readMoods(first: string, last: string) {
  if (desktop) return moods.parse(await invoke('read_moods', { first, last }))
  return read().moods.filter(item => item.day >= first && item.day <= last).sort((a, b) => a.day.localeCompare(b.day))
}

export async function saveMood(input: Mood) {
  const value = mood.parse(input)
  if (desktop) return invoke<void>('save_mood', { mood: value })
  const data = read()
  data.moods = [...data.moods.filter(item => item.day !== value.day), value]
  write(data)
}

export async function deleteMood(day: string) {
  if (desktop) return invoke<void>('delete_mood', { day })
  const data = read()
  data.moods = data.moods.filter(item => item.day !== day)
  write(data)
}

export async function importWorkoutPlan(sessions: Workout[]) {
  const values = workouts.min(1).max(168).parse(sessions)
  if (values.some(item => item.status !== 'planned')) throw new Error('Solo se pueden importar sesiones previstas.')
  if (desktop) return invoke<number>('import_workout_plan', { sessions: values })
  const data = read()
  const ids = new Set(data.workouts.map(item => item.id))
  const added = []
  for (const item of values) {
    if (ids.has(item.id)) continue
    ids.add(item.id)
    added.push({ ...item, source: 'alpha-progression' as const })
  }
  write({ ...data, workouts: [...added, ...data.workouts] })
  return added.length
}
