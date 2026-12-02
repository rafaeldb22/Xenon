import type { RecurringExpense } from './storage'

export function dueInMonth(item: RecurringExpense, month: string) {
  if (month < item.firstDay.slice(0, 7) || (item.frequency === 'yearly' && month.slice(5) !== item.firstDay.slice(5, 7))) return undefined
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
  return month + '-' + String(Math.min(days, Number(item.firstDay.slice(8)))).padStart(2, '0')
}
