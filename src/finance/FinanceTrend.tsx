import { useEffect, useState } from 'react'
import { dueInMonth } from './recurring'
import { readMonth, validMonth } from './storage'
import type { FinanceMonth, Movement, RecurringExpense } from './storage'

const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const monthFormat = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' })
const money = (cents: number) => euro.format(cents / 100)
const net = (item: Movement) => item.kind === 'expense' ? item.cents : item.kind === 'refund' ? -item.cents : 0

export function FinanceTrend({ month, today, data, recurring }: { month: string; today: string; data: FinanceMonth; recurring?: RecurringExpense[] }) {
  const [previous, setPrevious] = useState<{ month: string; data: FinanceMonth }>()
  const year = Number(month.slice(0, 4))
  const number = Number(month.slice(5))
  const monthLength = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const previousMonth = new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7)
  const isCurrent = today.startsWith(month + '-')
  const lastDay = isCurrent ? Number(today.slice(8)) : month < today.slice(0, 7) ? monthLength : 0
  useEffect(() => {
    if (!validMonth(previousMonth)) return
    let active = true
    readMonth(previousMonth).then(result => { if (active) setPrevious({ month: previousMonth, data: result }) }).catch(() => {})
    return () => { active = false }
  }, [previousMonth, data])

  const byDay = Array.from({ length: lastDay + 1 }, () => 0)
  let observed = false
  let expense = false
  for (const movement of data.movements) {
    const day = Number(movement.day.slice(8))
    if (day > lastDay || (movement.kind !== 'expense' && movement.kind !== 'refund')) continue
    expense ||= movement.kind === 'expense'
    observed = true
    byDay[day] += net(movement)
  }
  const fixed = recurring?.filter(item => item.active && dueInMonth(item, month)) ?? []
  const linked = new Set(data.movements.filter(item => item.recurringId).map(item => item.recurringId))
  const pending = fixed.filter(item => !linked.has(item.id)).reduce((sum, item) => sum + item.cents, 0)
  if (lastDay === 0 || (!observed && !pending && !data.movements.some(item => Number(item.day.slice(8)) > lastDay && net(item)))) return null
  const cumulative = byDay.map((value, index) => {
    if (index) byDay[index] = value + byDay[index - 1]
    return byDay[index]
  })
  const total = cumulative[lastDay]
  const recordedFixed = data.movements.reduce((sum, item) =>
    sum + (item.recurringId && Number(item.day.slice(8)) <= lastDay ? net(item) : 0), 0)
  const scheduled = data.movements.reduce((sum, item) =>
    sum + (Number(item.day.slice(8)) > lastDay ? net(item) : 0), 0)
  const flexible = total - recordedFixed
  const projectedFlexible = lastDay >= 7 && expense
    ? Math.max(flexible, 0) * (monthLength - lastDay) / lastDay : 0
  const forecast = recurring && isCurrent && lastDay < monthLength && ((lastDay >= 7 && expense && total >= 0) || pending > 0 || scheduled > 0)
    ? Math.round(total + scheduled + pending + projectedFlexible) : null
  const maximum = Math.max(1, data.budget ?? 0, forecast ?? 0, ...cumulative)
  const minimum = Math.min(0, ...cumulative)
  const x = (day: number) => 12 + day / monthLength * 576
  const y = (value: number) => 100 - (value - minimum) / (maximum - minimum) * 90
  const past = previous?.month === previousMonth ? previous.data.movements.filter(item => item.kind === 'expense' || item.kind === 'refund') : []
  const pastName = monthFormat.format(new Date(previousMonth + '-01T00:00Z'))
  return (
    <figure className="finance-trend">
      <figcaption>Gasto neto acumulado</figcaption>
      <svg viewBox="0 0 600 112" role="img" aria-label={`Gasto acumulado al día ${lastDay}: ${money(total)}`}>
        <line x1={x(0)} x2={x(monthLength)} y1={y(0)} y2={y(0)} className="forecast-axis" />
        {data.budget !== null && <line x1={x(0)} x2={x(monthLength)} y1={y(data.budget)} y2={y(data.budget)} className="forecast-budget" />}
        {isCurrent && <line x1={x(lastDay)} x2={x(lastDay)} y1={9} y2={100} className="forecast-axis" />}
        <polyline points={cumulative.map((value, day) => `${x(day)},${y(value)}`).join(' ')} className="forecast-observed" />
        {forecast !== null && <line x1={x(lastDay)} x2={x(monthLength)} y1={y(total)} y2={y(forecast)} className="forecast-estimate" />}
        <circle cx={x(lastDay)} cy={y(total)} r="3" className="forecast-point" />
      </svg>
      <div className="finance-trend-labels">
        <span>Observado: {money(total)}</span>
        {data.budget !== null && <span>Presupuesto: {money(data.budget)}</span>}
        {isCurrent && pending > 0 && <span>Recurrentes pendientes: {money(pending)}</span>}
        {forecast !== null && <span>Cierre estimado al ritmo actual: {money(forecast)}</span>}
        {past.length > 0 && <span>Gasto del mes anterior ({pastName}): {money(past.reduce((sum, item) => sum + net(item), 0))}</span>}
      </div>
    </figure>
  )
}
