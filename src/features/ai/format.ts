import type { Model, Pricing } from './types'

export const isFree = (p?: Pricing) => !!p && p.input === 0 && p.output === 0

/** Dólares con los decimales justos: $0,0042 · $1,20 · $12. */
export function formatUsd(n: number): string {
  const digits = n === 0 ? 0 : n < 0.01 ? 4 : n < 1 ? 3 : 2
  return `$${n.toLocaleString('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function formatPricing(p?: Pricing): string {
  if (!p) return ''
  if (isFree(p)) return 'gratis'
  return `${formatUsd(p.input)} / ${formatUsd(p.output)} por millón de tokens (entrada / salida)`
}

export function modelLabel(m: Model): string {
  if (!m.pricing) return m.name
  if (isFree(m.pricing)) return `${m.name} · gratis`
  return `${m.name} · ${formatUsd(m.pricing.input)}/${formatUsd(m.pricing.output)}`
}

export const formatTokens = (n: number) => n.toLocaleString('es-ES')
