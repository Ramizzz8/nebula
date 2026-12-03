import { create } from 'zustand'
import { mergeNotes } from '../features/import/merge'
import { deleteAllData, loadAllNotes, requestPersistentStorage, saveNotes } from '../lib/db'
import { resolveAllLinks } from '../lib/wikilinks'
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
  lastImport: ImportSummary | null
  load: () => Promise<void>
  importNotes: (incoming: Note[]) => Promise<ImportSummary>
  clearAll: () => Promise<void>
  selectNote: (id: string | null) => void
  clearLastImport: () => void
}

export const useNotesStore = create<NotesState>()((set, get) => ({
  notes: {},
  hydrated: false,
  storageError: null,
  selectedId: null,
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
    set({ notes: {}, selectedId: null, lastImport: null, storageError: null })
  },

  selectNote: (id) => set({ selectedId: id }),
  clearLastImport: () => set({ lastImport: null }),
}))
