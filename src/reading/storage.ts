import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { desktop } from '../settings'
import { minDay, maxDay } from '../agenda/time'

const day = z.iso.date().refine(value => value >= minDay && value <= maxDay)
const text = (max: number) => z.string().trim().max(max).refine(value => !value.includes('\0'))
const integer = (min: number, max: number) => z.number().int().min(min).max(max)
const details = z.strictObject({
  id: z.uuid(), title: text(160).refine(Boolean), author: text(120),
  totalPages: integer(1, 100000), startedDay: day, notes: text(4000), rating: integer(1, 5).nullable(),
})
const book = details.extend({ currentPage: integer(0, 100000), finishedDay: day.nullable() })
const session = z.strictObject({
  id: z.number().int().positive(), bookId: z.uuid(), day, pageFrom: integer(0, 100000),
  pageTo: integer(1, 100000), minutes: integer(1, 1440).nullable(),
})
const goal = integer(1, 1000).nullable()
const library = z.strictObject({ books: z.array(book), sessions: z.array(session), annualGoal: goal })
export type Details = z.infer<typeof details>
export type Book = z.infer<typeof book>
export type Session = z.infer<typeof session>
export type Library = z.infer<typeof library>

const key = 'xenon.reading.v1'
const read = () => library.parse(JSON.parse(localStorage.getItem(key) ?? '{"books":[],"sessions":[],"annualGoal":null}'))
const write = (value: Library) => localStorage.setItem(key, JSON.stringify(value))

export async function readLibrary() {
  return desktop ? library.parse(await invoke('read_library')) : read()
}

export async function saveBook(input: Details, editing: boolean) {
  const value = details.parse(input)
  if (desktop) return invoke<void>('save_reading_book', { details: value, editing })
  const data = read()
  const index = data.books.findIndex(item => item.id === value.id)
  if (editing !== (index !== -1)) throw new Error('El libro ha cambiado.')
  const previous = data.books[index]
  if (previous) {
    if (data.sessions.some(item => item.bookId === value.id && item.day < value.startedDay)) {
      throw new Error('La fecha de inicio no puede ser posterior a la primera sesión.')
    }
    if (previous.finishedDay ? value.totalPages !== previous.currentPage : value.totalPages <= previous.currentPage) {
      throw new Error('El total de páginas no es compatible con el progreso registrado.')
    }
    data.books[index] = { ...previous, ...value }
  } else data.books.unshift({ ...value, currentPage: 0, finishedDay: null })
  write(data)
}

export async function recordSession(bookId: string, value: string, page: number, minutes: number | null, previousPage: number) {
  day.parse(value)
  integer(1, 100000).parse(page)
  integer(1, 1440).nullable().parse(minutes)
  if (desktop) return invoke<void>('record_reading_session', { bookId, day: value, page, minutes, previousPage })
  const data = read()
  const item = data.books.find(book => book.id === bookId)
  if (!item || item.currentPage !== previousPage) throw new Error('El progreso del libro ha cambiado.')
  if (page <= item.currentPage || page > item.totalPages) throw new Error('La página debe avanzar sin superar el total del libro.')
  if (value < item.startedDay || data.sessions.some(entry => entry.bookId === bookId && entry.day > value)) {
    throw new Error('La sesión debe seguir el orden del historial.')
  }
  data.sessions.push({ id: (data.sessions.at(-1)?.id ?? 0) + 1, bookId, day: value, pageFrom: item.currentPage, pageTo: page, minutes })
  item.currentPage = page
  item.finishedDay = page === item.totalPages ? value : null
  write(data)
}

export async function undoSession(bookId: string, sessionId: number) {
  if (desktop) return invoke<void>('undo_reading_session', { bookId, sessionId })
  const data = read()
  const item = data.books.find(book => book.id === bookId)
  const latest = data.sessions.filter(entry => entry.bookId === bookId).at(-1)
  if (!item || latest?.id !== sessionId) throw new Error('Solo se puede deshacer la última sesión.')
  item.currentPage = latest.pageFrom
  item.finishedDay = null
  data.sessions = data.sessions.filter(entry => entry.id !== sessionId)
  write(data)
}

export async function saveGoal(value: number | null) {
  const annualGoal = goal.parse(value)
  if (desktop) return invoke<void>('save_reading_goal', { annualGoal })
  write({ ...read(), annualGoal })
}
