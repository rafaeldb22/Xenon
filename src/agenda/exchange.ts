import { z } from 'zod'
import { eventSchema } from './storage'

export const maxEvents = 250
const maxBytes = 4 * 1024 * 1024
export const exchangeSchema = z.strictObject({
  format: z.literal('xenon-exchange'),
  version: z.literal(1),
  kind: z.literal('agenda'),
  source: z.enum(['xenon', 'oganesson-takenotes']),
  events: z.array(eventSchema).min(1).max(maxEvents),
}).refine(value => new Set(value.events.map(event => event.id)).size === value.events.length)

export type ExchangePackage = z.infer<typeof exchangeSchema>

export async function readPackage(file: File) {
  if (file.size > maxBytes) throw new Error('El archivo supera el límite de 4 MB.')
  const content = await file.text()
  try {
    return exchangeSchema.parse(JSON.parse(content.replace(/^\uFEFF/, '')))
  } catch {
    throw new Error('El archivo no es un paquete de agenda válido del formato Xenon v1.')
  }
}
