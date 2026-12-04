import { uniquePath } from '../../lib/filename'
import type { Note } from '../../types/note'
import { keepRelatedBlock } from '../enrich/related'

export type ImportStatus = 'new' | 'updated' | 'unchanged'

/** Compara una nota entrante con la que ya existe (si existe). */
export function importStatus(incoming: Note, existing: Note | undefined): ImportStatus {
  if (!existing) return 'new'
  // Los enlaces que el usuario aceptó (al final de la nota) no cuentan como cambio.
  return existing.title === incoming.title &&
    keepRelatedBlock(existing.content, incoming.content) === existing.content
    ? 'unchanged'
    : 'updated'
}

/**
 * Fusiona las notas elegidas con las existentes (deduplicación por id):
 * - nueva: se le asigna una ruta libre;
 * - actualizada: se reemplaza el contenido pero se conserva la ruta (para no
 *   romper enlaces aunque cambie el título) y lo añadido después (etiquetas y
 *   resumen de la IA o del usuario);
 * - sin cambios: no se toca.
 * Los `links` no se fusionan: se recalculan del contenido (resolveAllLinks).
 */
export function mergeNotes(
  existing: Readonly<Record<string, Note>>,
  incoming: Note[],
): { notes: Record<string, Note>; added: number; updated: number; unchanged: number } {
  const notes: Record<string, Note> = { ...existing }
  const taken = new Set(Object.values(existing).map((n) => n.path))
  let added = 0
  let updated = 0
  let unchanged = 0

  for (const note of incoming) {
    const prev = notes[note.id]
    const status = importStatus(note, prev)
    if (status === 'unchanged') {
      unchanged++
    } else if (status === 'updated' && prev) {
      notes[note.id] = {
        ...note,
        path: prev.path,
        // Lo que añadió el usuario o la IA se conserva: etiquetas, resumen,
        // enlaces aceptados y sugerencias. Como el contenido cambia, la nota
        // queda pendiente de volver a enriquecer (su hash ya no coincide).
        content: keepRelatedBlock(prev.content, note.content),
        tags: [...new Set([...prev.tags, ...note.tags])],
        summary: prev.summary ?? note.summary,
        enrichment: prev.enrichment,
        suggestedLinks: prev.suggestedLinks,
        rejectedLinks: prev.rejectedLinks,
      }
      updated++
    } else {
      const path = uniquePath(note.path, taken)
      taken.add(path)
      notes[note.id] = { ...note, path }
      added++
    }
  }
  return { notes, added, updated, unchanged }
}
