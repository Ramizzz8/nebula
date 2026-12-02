import { create } from 'zustand'
import { mergeNotes } from '../features/import/merge'
import type { Note } from '../types/note'

export type ImportSummary = { added: number; updated: number; unchanged: number }

/**
 * Notas cargadas en la app. De momento solo en memoria: en la Fase 2 se
 * guardan en IndexedDB para que sigan ahí al recargar.
 */
type NotesState = {
  notes: Record<string, Note>
  selectedId: string | null
  lastImport: ImportSummary | null
  importNotes: (incoming: Note[]) => ImportSummary
  selectNote: (id: string | null) => void
  clearLastImport: () => void
}

export const useNotesStore = create<NotesState>()((set, get) => ({
  notes: {},
  selectedId: null,
  lastImport: null,
  importNotes: (incoming) => {
    const { notes, added, updated, unchanged } = mergeNotes(get().notes, incoming)
    const summary = { added, updated, unchanged }
    set({ notes, lastImport: summary })
    return summary
  },
  selectNote: (id) => set({ selectedId: id }),
  clearLastImport: () => set({ lastImport: null }),
}))
