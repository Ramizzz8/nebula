import { useDeferredValue, useEffect, useId, useRef, useState } from 'react'
import { SearchIcon } from '../../components/icons'
import { plural } from '../../lib/plural'
import { KIND_LABEL, SOURCE_LABEL, formatDate } from '../../lib/format'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { highlight, snippet, type Segment } from './searchIndex'
import { searchNow, useSearchResults } from './useSearch'

function Highlighted({ segments }: { segments: Segment[] }) {
  return segments.map((s, i) => (s.hit ? <mark key={i}>{s.text}</mark> : s.text))
}

/** Buscador global (combobox accesible): Ctrl+K o "/" para ir a él. */
export function SearchBox() {
  const hasNotes = useNotesStore((s) => Object.keys(s.notes).length > 0)
  const selectNote = useNotesStore((s) => s.selectNote)
  const openSidePanel = useUiStore((s) => s.openSidePanel)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const deferred = useDeferredValue(query)
  const { hits, indexing } = useSearchResults(deferred)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea')
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const choose = (id: string) => {
    selectNote(id)
    openSidePanel()
    setOpen(false)
  }

  const showList = open && query.trim().length > 0
  const current = Math.min(active, hits.length - 1)

  return (
    <div className="relative mx-auto w-full max-w-xl">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-star-500" />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label="Buscar en tu memoria"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && current >= 0 ? `${listId}-${current}` : undefined}
        placeholder={hasNotes ? 'Buscar en tu memoria…  (Ctrl+K)' : 'Buscar en tu memoria…'}
        disabled={!hasNotes}
        title={hasNotes ? undefined : 'Disponible cuando importes tus notas'}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((a) => Math.min(a + 1, hits.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && showList) {
            // Si se escribe y se pulsa Enter muy rápido, la lista aún no se ha actualizado.
            const list = deferred === query ? hits : searchNow(query)
            const hit = list[Math.max(0, Math.min(active, list.length - 1))]
            if (!hit) return
            e.preventDefault()
            choose(hit.note.id)
          } else if (e.key === 'Escape') {
            // Cierra la lista sin cerrar también el panel lateral.
            if (showList) e.preventDefault()
            setOpen(false)
          }
        }}
        className="h-9 w-full rounded-lg border border-space-700 bg-space-800/80 pr-3 pl-10 text-sm text-star-100 placeholder:text-star-500 focus:border-nebula-500/60 disabled:cursor-not-allowed disabled:opacity-60"
      />
      {showList && (
        <div className="absolute inset-x-0 top-11 z-30 overflow-hidden rounded-xl border border-space-700 bg-space-900/98 shadow-2xl shadow-black/50 backdrop-blur-md">
          <p className="border-b border-space-700/70 px-4 py-2 text-xs text-star-500" role="status">
            {hits.length === 0
              ? indexing
                ? 'Preparando la búsqueda…'
                : 'Sin resultados.'
              : `${hits.length === 20 ? 'Los 20 mejores resultados' : plural(hits.length, 'resultado', 'resultados')}${indexing ? ' (aún indexando)' : ''}`}
          </p>
          <div
            id={listId}
            role="listbox"
            aria-label="Resultados"
            className="max-h-[70vh] overflow-y-auto py-1"
          >
            {hits.map((h, i) => (
              <div
                key={h.note.id}
                id={`${listId}-${i}`}
                role="option"
                tabIndex={-1}
                aria-selected={i === current}
                // mousedown para elegir antes de que el blur cierre la lista.
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(h.note.id)
                }}
                onMouseMove={() => setActive(i)}
                className="search-hit cursor-pointer px-4 py-2.5 aria-selected:bg-space-700/70"
              >
                <p className="truncate text-sm font-medium text-star-50">
                  <Highlighted segments={highlight(h.note.title, h.terms)} />
                </p>
                <p className="text-[11px] text-star-500">
                  {KIND_LABEL[h.note.kind]} · {SOURCE_LABEL[h.note.source]} ·{' '}
                  {formatDate(h.note.updated)}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-star-300">
                  <Highlighted segments={highlight(snippet(h.note.content, h.terms), h.terms)} />
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
