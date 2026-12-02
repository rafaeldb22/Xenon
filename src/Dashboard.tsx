import { Network, ChartNoAxesCombined } from 'lucide-react'
import { JournalShortcut } from './journal/Journal'

const cards = [
  { title: 'Segundo cerebro', icon: Network, text: 'Todavía no hay notas ni conexiones.', slot: 'knowledge' },
  { title: 'Lo que dicen tus datos', icon: ChartNoAxesCombined, text: 'Aún no hay suficientes datos para calcular tendencias.', slot: 'insights' },
] as const

export function Dashboard({ name, date, week, today, agenda, priorities, habits, goals, finance, health, workouts, mood }: { name: string; date: string; week: number; today: boolean; agenda: React.ReactNode; priorities: React.ReactNode; habits: React.ReactNode; goals: React.ReactNode; finance: React.ReactNode; health: React.ReactNode; workouts: React.ReactNode; mood: React.ReactNode }) {
  return (
    <>
      <header className="page-heading">
        <p className="date">{date} · Semana {week}</p>
        <h1>{today ? 'Hoy' : 'Tu vida, en orden.'}</h1>
        {name && <p className="greeting">Hola, {name}.</p>}
      </header>
      <div className="dashboard">
        {agenda}
        {priorities}
        {habits}
        {health}
        {workouts}
        {mood}
        {!today && goals}
        {!today && finance}
        {!today && cards.map(({ title, icon: Icon, text, slot }) => (
          <section className={`card widget ${slot}`} key={slot} aria-label={title}>
            <h2><Icon size={16} aria-hidden="true" />{title}</h2>
            <p>{text}</p>
          </section>
        ))}
        <JournalShortcut />
      </div>
    </>
  )
}
