import type { Pricing } from '../ai/types'
import type { Note } from '../../types/note'
import { CANDIDATES } from './candidates'
import { linksMessages, summaryTagsMessages } from './prompts'

/**
 * Estimación de tokens y coste antes de lanzar un lote. Aproximada: ~3,5
 * caracteres por token (texto en español con algo de código). Los modelos
 * que "razonan" gastan además tokens ocultos que no se pueden prever.
 */
export const CHARS_PER_TOKEN = 3.5
export const OUTPUT_SUMMARY = 150
export const OUTPUT_LINKS = 30
/** Una candidata descrita (título + etiquetas + resumen) ocupa ~70 tokens. */
const CANDIDATE_TOKENS = 70

export const tokensOf = (text: string) => Math.ceil(text.length / CHARS_PER_TOKEN)

export type Estimate = {
  notes: number
  inputTokens: number
  outputTokens: number
  /** Dólares; null si el proveedor no publica precios. 0 = gratis (local). */
  cost: number | null
}

export function estimateEnrichment(
  pending: { summary: Note[]; links: Note[] },
  vocabulary: string[],
  pricing: Pricing | undefined,
  free: boolean,
  /** Notas de la colección: con pocas, hay menos candidatas que enviar. */
  collectionSize = Infinity,
): Estimate {
  const candidates = Math.max(0, Math.min(CANDIDATES, collectionSize - 1))
  let input = 0
  let output = 0
  for (const n of pending.summary) {
    input += summaryTagsMessages(n, vocabulary).reduce((s, m) => s + tokensOf(m.content), 0)
    output += OUTPUT_SUMMARY
  }
  // El paso de enlaces se hace también para las que se resumen ahora.
  const linkNotes = new Set([...pending.summary, ...pending.links].map((n) => n.id)).size
  const linkPrompt = linksMessages(
    { title: '', tags: [], summary: '' } as unknown as Note,
    [],
  ).reduce((s, m) => s + tokensOf(m.content), 0)
  input += linkNotes * (linkPrompt + (candidates + 1) * CANDIDATE_TOKENS)
  output += linkNotes * OUTPUT_LINKS
  const cost = free ? 0 : pricing ? (input * pricing.input + output * pricing.output) / 1e6 : null
  return {
    notes: new Set([...pending.summary, ...pending.links].map((n) => n.id)).size,
    inputTokens: input,
    outputTokens: output,
    cost,
  }
}

/** Coste real a partir del uso que devuelve el proveedor. */
export function costOf(
  usage: { inputTokens: number; outputTokens: number },
  pricing?: Pricing,
): number | null {
  return pricing
    ? (usage.inputTokens * pricing.input + usage.outputTokens * pricing.output) / 1e6
    : null
}
