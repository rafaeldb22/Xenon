import { adjacentDay } from '../agenda/time'
import type { HabitHistory } from './storage'

const dayMs = 86_400_000
const weekday = (day: string) => new Date(day + 'T00:00Z').getUTCDay()
const difference = (later: string, earlier: string) => (Date.parse(later) - Date.parse(earlier)) / dayMs

export function weekStarting(day: string) {
  return adjacentDay(day, -(weekday(day) + 6) % 7)
}

export function habitStats(history: HabitHistory, today: string) {
  const byHabit = new Map<string, Set<string>>()
  const byDay = new Map<string, number>()
  const month = today.slice(0, 7) + '-01'
  let completedThisMonth = 0

  for (const { habitId, day } of history.entries) {
    if (day > today) continue
    const days = byHabit.get(habitId) ?? new Set<string>()
    days.add(day)
    byHabit.set(habitId, days)
    byDay.set(day, (byDay.get(day) ?? 0) + 1)
    if (day >= month) completedThisMonth++
  }

  let eligibleThisMonth = 0
  let best = 0
  const streaks = new Map<string, number>()
  for (const habit of history.habits) {
    const start = habit.startDay > month ? habit.startDay : month
    if (start <= today) eligibleThisMonth += difference(today, start) + 1
    const days = [...(byHabit.get(habit.id) ?? [])].sort()
    let run = 0
    let previous = ''
    for (const day of days) {
      run = previous && difference(day, previous) === 1 ? run + 1 : 1
      best = Math.max(best, run)
      previous = day
    }
    streaks.set(habit.id, previous && difference(today, previous) <= 1 ? run : 0)
  }

  const first = adjacentDay(weekStarting(today), -19 * 7)
  const heat = Array.from({ length: 140 }, (_, index) => {
    const day = adjacentDay(first, index)
    const eligible = day > today ? 0 : history.habits.filter(habit => habit.startDay <= day).length
    const completed = byDay.get(day) ?? 0
    return { day, eligible, completed, level: eligible ? Math.ceil(completed / eligible * 4) : 0 }
  })

  return { byHabit, streaks, best, heat, monthly: eligibleThisMonth ? Math.round(completedThisMonth / eligibleThisMonth * 100) : null }
}
