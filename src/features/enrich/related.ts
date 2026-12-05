/**
 * Enlaces aceptados por el usuario: se escriben como una lista normal de
 * [[enlaces]] al final de la nota, bajo un encabezado propio. Así Obsidian los
 * ve como enlaces de verdad (grafo, backlinks) y al reimportar una
 * conversación se pueden conservar.
 */
export const RELATED_HEADING = '## Notas relacionadas'

// Solo cuenta si está al final de todo (`(?![\s\S])` = fin del texto, no de línea).
const BLOCK = /\n*^## Notas relacionadas[ \t]*\n(?:[ \t]*- .*(?:\n|(?![\s\S])))*\s*(?![\s\S])/m

/** Bloque de enlaces relacionados al final del contenido, si lo hay. */
export function extractRelatedBlock(content: string): string | null {
  const m = BLOCK.exec(content)
  return m ? m[0].trim() : null
}

/** Añade enlaces (ya formateados como `[[...]]`) al bloque, sin duplicar. */
export function addRelatedLinks(content: string, links: string[]): string {
  const block = extractRelatedBlock(content)
  const existing = block
    ? block
        .split('\n')
        .slice(1)
        .map((l) => l.trim())
    : []
  const lines = [...existing]
  for (const link of links) {
    const line = `- ${link}`
    if (!lines.includes(line)) lines.push(line)
  }
  const body = block ? content.replace(BLOCK, '') : content.replace(/\s+$/, '')
  return `${body}\n\n${RELATED_HEADING}\n${lines.join('\n')}\n`
}

/** Al reimportar una conversación, conserva los enlaces que el usuario aceptó. */
export function keepRelatedBlock(previous: string, next: string): string {
  const block = extractRelatedBlock(previous)
  if (!block || extractRelatedBlock(next)) return next
  return `${next.replace(/\s+$/, '')}\n\n${block}\n`
}

/** Contenido sin el bloque de enlaces relacionados (para leerlo aparte). */
export function withoutRelatedBlock(content: string): string {
  return extractRelatedBlock(content) ? content.replace(BLOCK, '\n') : content
}

/** Líneas del bloque ("- [[...]]"), sin el encabezado. */
export function relatedLines(content: string): string[] {
  const block = extractRelatedBlock(content)
  return block
    ? block
        .split('\n')
        .slice(1)
        .map((l) => l.trim())
        .filter(Boolean)
    : []
}

/** Quita líneas del bloque; si se queda vacío, quita también el encabezado. */
export function removeRelatedLines(content: string, remove: (line: string) => boolean): string {
  const lines = relatedLines(content)
  const keep = lines.filter((l) => !remove(l))
  if (keep.length === lines.length) return content
  const body = content.replace(BLOCK, '').replace(/\s+$/, '')
  return keep.length ? `${body}\n\n${RELATED_HEADING}\n${keep.join('\n')}\n` : `${body}\n`
}
