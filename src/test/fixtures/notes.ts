import type { Note } from '../../types/note'

/** Nota de prueba (datos inventados, sin nada personal). */
export function makeNote(id: string, patch: Partial<Note> = {}): Note {
  return {
    id,
    title: `Nota ${id}`,
    path: `Notas/Nota ${id}.md`,
    group: 'Notas',
    source: 'manual',
    kind: 'note',
    created: '2026-01-01T00:00:00.000Z',
    updated: '2026-01-01T00:00:00.000Z',
    tags: [],
    links: [],
    content: `Contenido de la nota ${id}.`,
    ...patch,
  }
}
