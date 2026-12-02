import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'

const habitSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80).refine(value => !value.includes('\0')),
  startDay: z.iso.date(),
})
const historySchema = z.strictObject({
  habits: z.array(habitSchema),
  entries: z.array(z.strictObject({ habitId: z.uuid(), day: z.iso.date() })),
})
export type Habit = z.infer<typeof habitSchema>
export type HabitHistory = z.infer<typeof historySchema>

const key = 'xenon.habits.v1'
const readPreview = () => historySchema.parse(JSON.parse(localStorage.getItem(key) ?? '{"habits":[],"entries":[]}'))
const writePreview = (history: HabitHistory) => localStorage.setItem(key, JSON.stringify(history))

export async function readHabits() {
  return desktop ? historySchema.parse(await invoke('read_habits')) : readPreview()
}

export async function saveHabit(candidate: Habit, editing: boolean) {
  const habit = habitSchema.parse(candidate)
  if (desktop) return invoke<void>('save_habit', { habit, editing })
  const history = readPreview()
  const previous = history.habits.find(item => item.id === habit.id)
  if (editing !== Boolean(previous)) throw new Error('El hábito ha cambiado.')
  if (previous) previous.name = habit.name
  else history.habits.push(habit)
  writePreview(history)
}

export async function setHabitEntry(habitId: string, day: string, completed: boolean) {
  if (desktop) return invoke<void>('set_habit_entry', { habitId, day, completed })
  const history = readPreview()
  const habit = history.habits.find(item => item.id === habitId)
  if (!habit || day < habit.startDay) throw new Error('El hábito aún no había empezado.')
  history.entries = history.entries.filter(entry => entry.habitId !== habitId || entry.day !== day)
  if (completed) history.entries.push({ habitId, day })
  writePreview(history)
}
