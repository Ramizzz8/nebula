/** Utilidades de texto compartidas por los importadores. */

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null

export const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Convierte texto a una cita/callout de Obsidian (cada línea con "> "). */
export function quote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')
}

/** Primera línea con texto, sin marcas de Markdown, recortada por palabra. */
export function firstLine(text: string, max = 60): string {
  const line = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const clean = line.replace(/[#*_`>]/g, '').trim()
  return clean.length > max ? `${clean.slice(0, max).replace(/\s+\S*$/, '')}…` : clean
}

/** Lista "**Fuentes:**" con enlaces en formato autolink. */
export function sourcesBlock(urls: Iterable<string>): string {
  const list = [...urls]
  return list.length ? ['**Fuentes:**', ...list.map((u) => `- <${u}>`)].join('\n') : ''
}
