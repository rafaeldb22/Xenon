import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'

export const kinds = {
  numeric: 'Numérico',
  accumulated: 'Acumulativo',
  percentage: 'Porcentaje',
  binary: 'Sí o no',
  savings: 'Ahorro',
  milestones: 'Por hitos',
} as const
const maxQuantity = 1_000_000_000_000
const validText = (max: number) => z.string().trim().max(max).refine(value => !value.includes('\0'))
const valueSchema = z.number().int().min(0).max(maxQuantity)
const dateSchema = z.iso.date().refine(day => day >= '1970-01-01' && day <= '9998-12-31')
const goalSchema = z.strictObject({
  id: z.uuid(),
  title: validText(120).refine(Boolean),
  category: validText(60),
  kind: z.enum(['numeric', 'accumulated', 'percentage', 'binary', 'savings', 'milestones']),
  unit: validText(30),
  target: valueSchema.min(1),
  startDay: dateSchema,
  endDay: dateSchema,
  linear: z.boolean(),
  milestones: z.array(z.strictObject({ title: validText(100).refine(Boolean), done: z.boolean() })).max(20).default([]),
}).refine(goal => goal.endDay >= goal.startDay &&
  (goal.kind === 'milestones' ? goal.milestones.length > 0 && goal.target === goal.milestones.length * 100 && !goal.linear : goal.milestones.length === 0) && (
  goal.kind === 'binary' ? goal.target === 100 && !goal.linear :
  goal.kind === 'percentage' ? goal.target === 10_000 : true
))

const historySchema = z.strictObject({
  goals: z.array(goalSchema),
  entries: z.array(z.strictObject({ id: z.number().int().positive(), goalId: z.uuid(), day: dateSchema, value: valueSchema })),
})

export type Goal = z.infer<typeof goalSchema>
export type GoalHistory = z.infer<typeof historySchema>

const storageKey = 'xenon.goals.v1'
const readPreview = () => historySchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? '{"goals":[],"entries":[]}'))
const writePreview = (history: GoalHistory) => localStorage.setItem(storageKey, JSON.stringify(history))
export const usesIncrement = (kind: Goal['kind']) => kind === 'accumulated' || kind === 'savings'

export async function readGoals() {
  return desktop ? historySchema.parse(await invoke('read_goals')) : readPreview()
}

export async function saveGoal(value: Goal, editing: boolean) {
  const goal = goalSchema.parse(value)
  if (desktop) return invoke<void>('save_goal', { goal, editing })
  const history = readPreview()
  const index = history.goals.findIndex(item => item.id === goal.id)
  if (editing !== (index !== -1) || (editing && history.goals[index].kind !== goal.kind)) throw new Error('El objetivo ha cambiado.')
  if (editing) history.goals[index] = { ...goal, milestones: history.goals[index].milestones }
  else history.goals.push(goal)
  writePreview(history)
}

export async function recordProgress(goalId: string, day: string, amount: number) {
  dateSchema.parse(day)
  z.number().int().min(-maxQuantity).max(maxQuantity).parse(amount)
  if (desktop) return invoke<void>('record_goal_progress', { goalId, day, amount })
  const history = readPreview()
  const goal = history.goals.find(item => item.id === goalId)
  if (!goal || goal.kind === 'milestones' || day < goal.startDay) throw new Error('El objetivo no está disponible.')
  const current = history.entries.filter(item => item.goalId === goalId).at(-1)?.value ?? 0
  const value = valueSchema.parse(usesIncrement(goal.kind) ? current + amount : amount)
  if ((goal.kind === 'percentage' && value > 10_000) || (goal.kind === 'binary' && value !== 0 && value !== 100)) throw new Error('Registro no válido.')
  if (value !== current) {
    history.entries.push({ id: (history.entries.at(-1)?.id ?? 0) + 1, goalId, day, value })
    writePreview(history)
  }
}

export async function setMilestone(goalId: string, position: number, day: string, done: boolean) {
  dateSchema.parse(day)
  if (desktop) return invoke<void>('set_goal_milestone', { goalId, position, day, done })
  const history = readPreview()
  const goal = history.goals.find(item => item.id === goalId && item.kind === 'milestones')
  const milestone = goal?.milestones[position]
  if (!goal || !milestone || day < goal.startDay) throw new Error('El hito no está disponible.')
  if (milestone.done === done) return
  milestone.done = done
  const value = goal.milestones.filter(item => item.done).length * 100
  history.entries.push({ id: (history.entries.at(-1)?.id ?? 0) + 1, goalId, day, value })
  writePreview(history)
}
