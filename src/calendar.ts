import { useEffect, useState } from 'react'

export const zone = 'Europe/Madrid'
const dayMs = 86_400_000

export function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export function calendarDetails(now: Date) {
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short' }).format(now)
  const day = new Date(local + 'T00:00:00Z')
  const year = day.getUTCFullYear()
  const start = Date.UTC(year, 0, 1)
  const total = (Date.UTC(year + 1, 0, 1) - start) / dayMs
  const elapsed = (day.getTime() - start) / dayMs
  const thursday = new Date(day)
  thursday.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7))
  const week = Math.floor((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / dayMs / 7) + 1
  const label = new Intl.DateTimeFormat('es-ES', { timeZone: zone, weekday: 'long', month: 'long', day: 'numeric' }).format(now)
  return { local, label, week, day: elapsed + 1, total, remaining: total - elapsed - 1, percent: Math.floor((elapsed + 1) / total * 100) }
}
