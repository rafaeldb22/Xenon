import { CalendarDays, CircleCheck, Flame, Network, Wallet, Target, Moon, BookOpen, NotebookPen, ChartNoAxesCombined, Smile, Activity } from 'lucide-react'

const cards = [
  { title: 'Agenda de hoy', icon: CalendarDays, text: 'Todavía no hay eventos registrados.', slot: 'agenda' },
  { title: 'Las 3 de hoy', icon: CircleCheck, text: 'Todavía no hay prioridades para hoy.', slot: 'priorities' },
  { title: 'Hábitos y constancia', icon: Flame, text: 'El historial aparecerá cuando registres hábitos.', slot: 'habits' },
  { title: 'Finanzas del mes', icon: Wallet, text: 'Todavía no hay movimientos registrados.', slot: 'finance' },
  { title: 'Segundo cerebro', icon: Network, text: 'Todavía no hay notas ni conexiones.', slot: 'knowledge' },
  { title: 'Objetivos del año', icon: Target, text: 'Todavía no hay objetivos registrados.', slot: 'goals' },
  { title: 'Tu día en números', icon: Activity, text: 'Todavía no hay métricas registradas.', slot: 'metrics' },
  { title: 'Lo que dicen tus datos', icon: ChartNoAxesCombined, text: 'Aún no hay suficientes datos para calcular tendencias.', slot: 'insights' },
  { title: 'Sueño y entrenamiento', icon: Moon, text: 'Todavía no hay registros de sueño o entrenamiento.', slot: 'sleep' },
  { title: 'Ánimo', icon: Smile, text: 'Todavía no hay registros de ánimo.', slot: 'mood' },
  { title: 'Leyendo ahora', icon: BookOpen, text: 'Todavía no hay lecturas en curso.', slot: 'reading' },
  { title: 'Diario', icon: NotebookPen, text: 'Todavía no hay entradas.', slot: 'journal' },
  { title: 'Libros del año', icon: BookOpen, text: 'Todavía no hay libros terminados registrados.', slot: 'books' },
] as const

export function Dashboard({ name, date, week, today }: { name: string; date: string; week: number; today: boolean }) {
  return (
    <>
      <header className="page-heading">
        <p className="date">{date} · Semana {week}</p>
        <h1>{today ? 'Hoy' : 'Tu vida, en orden.'}</h1>
        {name && <p className="greeting">Hola, {name}.</p>}
      </header>
      <div className="dashboard">
        {(today ? cards.slice(0, 2) : cards).map(({ title, icon: Icon, text, slot }) => (
          <section className={`card widget ${slot}`} key={slot} aria-label={title}>
            <h2><Icon size={16} aria-hidden="true" />{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </div>
    </>
  )
}
