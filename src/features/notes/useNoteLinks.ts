import { useMemo } from 'react'
import { createLinkResolver } from '../../lib/wikilinks'
import { useNotesStore } from '../../stores/notesStore'
import type { Note } from '../../types/note'

/** Resolutor de [[enlaces]] con todas las notas; se recalcula solo si cambian. */
export function useLinkResolver() {
  const notes = useNotesStore((s) => s.notes)
  return useMemo(() => createLinkResolver(Object.values(notes)), [notes])
}

/** Índice inverso: id → notas que la enlazan (ordenadas por título). */
export function buildBacklinks(notes: Record<string, Note>): Map<string, Note[]> {
  const map = new Map<string, Note[]>()
  for (const n of Object.values(notes)) {
    for (const target of n.links) {
      if (!notes[target]) continue
      const list = map.get(target)
      if (list) list.push(n)
      else map.set(target, [n])
    }
  }
  for (const list of map.values()) list.sort((a, b) => a.title.localeCompare(b.title, 'es'))
  return map
}

export function useBacklinks(id: string): Note[] {
  const notes = useNotesStore((s) => s.notes)
  const index = useMemo(() => buildBacklinks(notes), [notes])
  return index.get(id) ?? []
}
