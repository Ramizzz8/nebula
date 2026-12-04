import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { useNotesStore } from '../../stores/notesStore'
import { SearchIndex, type SearchHit } from './searchIndex'

/**
 * Un único índice para toda la app. Vive fuera de React (no es estado que se
 * pinte); los componentes solo leen `version` para saber cuándo ha cambiado.
 */
const index = new SearchIndex()
let queue: Promise<void> = Promise.resolve()

type SearchState = { indexing: boolean; version: number }
const useSearchState = create<SearchState>()(() => ({ indexing: false, version: 0 }))

/** Mantiene el índice al día con las notas. Se monta una vez (en App). */
export function useSearchIndexSync() {
  const notes = useNotesStore((s) => s.notes)
  useEffect(() => {
    // Las sincronizaciones van en cola: nunca dos a la vez sobre el índice.
    useSearchState.setState({ indexing: true })
    queue = queue
      .then(() => index.sync(notes, 'async'))
      .catch(() => {
        // Un fallo no debe romper la cola: la búsqueda sigue con lo ya indexado.
      })
      .finally(() => {
        useSearchState.setState((s) => ({ indexing: false, version: s.version + 1 }))
      })
  }, [notes])
}

/** Búsqueda inmediata (sin esperar al render diferido), p. ej. al pulsar Enter. */
export function searchNow(query: string, limit = 20) {
  return index.search(query, limit)
}

export function useSearchResults(
  query: string,
  limit = 20,
): {
  hits: SearchHit[]
  indexing: boolean
} {
  const { indexing, version } = useSearchState()
  const hits = useMemo(
    () => (version >= 0 ? index.search(query, limit) : []),
    [query, limit, version],
  )
  return { hits, indexing }
}
