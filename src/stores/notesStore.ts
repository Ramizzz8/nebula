import { create } from 'zustand'
import { mergeNotes } from '../features/import/merge'
import { deleteAllData, loadAllNotes, requestPersistentStorage, saveNotes } from '../lib/db'
import { addRelatedLinks, removeRelatedLines } from '../features/enrich/related'
import {
  createLinkResolver,
  duplicatedBasenames,
  extractWikiLinks,
  resolveAllLinks,
  wikiLinkTo,
} from '../lib/wikilinks'
import { stableHash } from '../lib/hash'
import type { Note } from '../types/note'

export type ImportSummary = { added: number; updated: number; unchanged: number }

/**
 * Notas de la app. La fuente de verdad en memoria es este store; cada cambio
 * se guarda además en IndexedDB (solo las notas que cambian) para que todo
 * siga ahí al recargar.
 */
type NotesState = {
  notes: Record<string, Note>
  /** true cuando ya se han cargado las notas guardadas. */
  hydrated: boolean
  /** Último error al guardar en el navegador (p. ej. sin espacio). */
  storageError: string | null
  selectedId: string | null
  /** Notas visitadas antes de la actual al navegar por [[enlaces]]. */
  history: string[]
  lastImport: ImportSummary | null
  load: () => Promise<void>
  importNotes: (incoming: Note[]) => Promise<ImportSummary>
  clearAll: () => Promise<void>
  /** Selecciona una nota desde fuera (lista, búsqueda): empieza historial nuevo. */
  selectNote: (id: string | null) => void
  /** Navega a una nota desde otra (enlace, backlink): se puede volver atrás. */
  openLinkedNote: (id: string) => void
  goBack: () => void
  clearLastImport: () => void
  /** Guarda notas modificadas (p. ej. por la IA). Recalcula enlaces si cambia el contenido. */
  updateNotes: (changed: Note[]) => Promise<void>
  /** Acepta enlaces sugeridos: se escriben en la nota como [[enlaces]]. */
  acceptLinks: (noteId: string, targetIds: string[]) => Promise<void>
  /** Rechaza enlaces sugeridos: no se vuelven a proponer. */
  rejectLinks: (noteId: string, targetIds: string[]) => Promise<void>
  acceptAllSuggestions: () => Promise<void>
  rejectAllSuggestions: () => Promise<void>
  /** Quita un enlace aceptado de «Notas relacionadas»; no se vuelve a sugerir. */
  removeRelatedLink: (noteId: string, targetId: string) => Promise<void>
  /** Marca notas ya enriquecidas para que el próximo lote las rehaga. */
  markForRedo: (ids: string[]) => Promise<void>
}

type Decision = [noteId: string, targetIds: string[]]

const pendingSuggestions = (notes: Record<string, Note>): Decision[] =>
  Object.values(notes)
    .filter((n) => n.suggestedLinks?.length)
    .map((n) => [n.id, n.suggestedLinks!])

/** Notas con los enlaces aceptados escritos como [[enlaces]] al final. */
function acceptedNotes(notes: Record<string, Note>, decisions: Decision[]): Note[] {
  const dup = duplicatedBasenames(Object.values(notes))
  return decisions.flatMap(([noteId, targetIds]) => {
    const note = notes[noteId]
    if (!note) return []
    const targets = targetIds.map((id) => notes[id]).filter(Boolean)
    const content = addRelatedLinks(
      note.content,
      targets.map((t) => wikiLinkTo(t, dup, t.title)),
    )
    const accepted = new Set(targetIds)
    const suggested = (note.suggestedLinks ?? []).filter((id) => !accepted.has(id))
    // El contenido cambia por decisión del usuario: no hace falta volver a
    // enriquecer la nota, así que el hash se actualiza.
    const enrichment = keepEnrichmentFresh(note, content)
    return [
      { ...note, content, enrichment, suggestedLinks: suggested.length ? suggested : undefined },
    ]
  })
}

/** Si el enriquecimiento estaba al día, sigue al día con el contenido nuevo. */
function keepEnrichmentFresh(note: Note, content: string): Note['enrichment'] {
  return note.enrichment && note.enrichment.contentHash === stableHash(note.content)
    ? { ...note.enrichment, contentHash: stableHash(content) }
    : note.enrichment
}

function rejectedNotes(notes: Record<string, Note>, decisions: Decision[]): Note[] {
  return decisions.flatMap(([noteId, targetIds]) => {
    const note = notes[noteId]
    if (!note) return []
    const rejected = new Set(targetIds)
    const suggested = (note.suggestedLinks ?? []).filter((id) => !rejected.has(id))
    return [
      {
        ...note,
        suggestedLinks: suggested.length ? suggested : undefined,
        rejectedLinks: [...new Set([...(note.rejectedLinks ?? []), ...targetIds])],
      },
    ]
  })
}

export const useNotesStore = create<NotesState>()((set, get) => ({
  notes: {},
  hydrated: false,
  storageError: null,
  selectedId: null,
  history: [],
  lastImport: null,

  load: async () => {
    try {
      const stored = await loadAllNotes()
      set({ notes: Object.fromEntries(stored.map((n) => [n.id, n])), hydrated: true })
    } catch {
      set({ hydrated: true, storageError: 'No se han podido cargar las notas guardadas.' })
    }
  },

  importNotes: async (incoming) => {
    const before = get().notes
    const { notes, added, updated, unchanged } = mergeNotes(before, incoming)
    // Los enlaces se recalculan con todas las notas: una nota nueva puede
    // resolver [[enlaces]] que antes apuntaban a algo inexistente.
    const resolved = resolveAllLinks(notes)
    const summary = { added, updated, unchanged }
    set({ notes: resolved, lastImport: summary })

    const changed = Object.values(resolved).filter((n) => before[n.id] !== n)
    try {
      await saveNotes(changed)
      if (Object.keys(before).length === 0) void requestPersistentStorage()
      set({ storageError: null })
    } catch {
      set({
        storageError:
          'No se han podido guardar las notas en el navegador. Siguen abiertas, pero se perderán al recargar.',
      })
    }
    return summary
  },

  clearAll: async () => {
    await deleteAllData()
    set({ notes: {}, selectedId: null, history: [], lastImport: null, storageError: null })
  },

  selectNote: (id) => set({ selectedId: id, history: [] }),
  openLinkedNote: (id) => {
    const { selectedId, history } = get()
    if (id === selectedId) return
    set({ selectedId: id, history: selectedId ? [...history, selectedId].slice(-50) : history })
  },
  goBack: () => {
    const { history } = get()
    if (history.length) set({ selectedId: history.at(-1)!, history: history.slice(0, -1) })
  },
  clearLastImport: () => set({ lastImport: null }),

  updateNotes: async (changed) => {
    if (!changed.length) return
    const before = get().notes
    let notes = { ...before }
    for (const n of changed) notes[n.id] = n
    if (changed.some((n) => before[n.id]?.content !== n.content)) notes = resolveAllLinks(notes)
    set({ notes })
    const toSave = Object.values(notes).filter((n) => before[n.id] !== n)
    try {
      await saveNotes(toSave)
    } catch {
      set({ storageError: 'No se han podido guardar los cambios en el navegador.' })
    }
  },

  acceptLinks: async (noteId, targetIds) => {
    await get().updateNotes(acceptedNotes(get().notes, [[noteId, targetIds]]))
  },

  rejectLinks: async (noteId, targetIds) => {
    await get().updateNotes(rejectedNotes(get().notes, [[noteId, targetIds]]))
  },

  acceptAllSuggestions: async () => {
    const { notes } = get()
    await get().updateNotes(acceptedNotes(notes, pendingSuggestions(notes)))
  },

  rejectAllSuggestions: async () => {
    const { notes } = get()
    await get().updateNotes(rejectedNotes(notes, pendingSuggestions(notes)))
  },

  removeRelatedLink: async (noteId, targetId) => {
    const { notes } = get()
    const note = notes[noteId]
    if (!note) return
    const resolve = createLinkResolver(Object.values(notes))
    const content = removeRelatedLines(note.content, (line) =>
      extractWikiLinks(line).some((l) => resolve(l.target)?.id === targetId),
    )
    if (content === note.content) return
    await get().updateNotes([
      {
        ...note,
        content,
        enrichment: keepEnrichmentFresh(note, content),
        rejectedLinks: [...new Set([...(note.rejectedLinks ?? []), targetId])],
      },
    ])
  },

  markForRedo: async (ids) => {
    const { notes } = get()
    await get().updateNotes(
      ids
        .map((id) => notes[id])
        .filter((n) => n?.enrichment)
        // Sin hash, `needsSummary` la da por pendiente (también tras recargar).
        .map((n) => ({ ...n, enrichment: { ...n.enrichment!, contentHash: '' } })),
    )
  },
}))
