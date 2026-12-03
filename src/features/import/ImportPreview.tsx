import { useMemo, useState } from 'react'
import { KIND_LABEL, countKind, formatDate } from '../../lib/format'
import { plural } from '../../lib/plural'
import { useNotesStore } from '../../stores/notesStore'
import type { Note, NoteKind } from '../../types/note'
import { importStatus, type ImportStatus } from './merge'
import type { ReadExportResult } from './readExport'

const STATUS_LABEL: Record<ImportStatus, string> = {
  new: 'Nueva',
  updated: 'Actualizada',
  unchanged: 'Sin cambios',
}

const STATUS_STYLE: Record<ImportStatus, string> = {
  new: 'bg-nebula-500/20 text-nebula-300',
  updated: 'bg-cyan-glow/15 text-cyan-glow',
  unchanged: 'bg-space-700 text-star-500',
}

/**
 * Vista previa común a importar exportaciones y abrir vaults: ficheros
 * reconocidos, avisos, recuento, filtro y casillas con el estado de cada nota.
 */
const KIND_ORDER: NoteKind[] = ['conversation', 'memory', 'project', 'document', 'note']

export function ImportPreview({
  result,
  onBack,
  onDone,
}: {
  result: ReadExportResult
  onBack: () => void
  onDone: () => void
}) {
  const existing = useNotesStore((s) => s.notes)
  const importNotes = useNotesStore((s) => s.importNotes)

  const items = useMemo(
    () =>
      result.notes
        .map((note) => ({ note, status: importStatus(note, existing[note.id]) }))
        .toSorted((a, b) => b.note.updated.localeCompare(a.note.updated)),
    [result.notes, existing],
  )
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.status !== 'unchanged').map((i) => i.note.id)),
  )
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<NoteKind | 'all'>('all')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter(
      (i) =>
        (kind === 'all' || i.note.kind === kind) && (!q || i.note.title.toLowerCase().includes(q)),
    )
  }, [items, query, kind])

  const kinds = KIND_ORDER.map((k) => ({
    kind: k,
    count: items.filter((i) => i.note.kind === k).length,
  })).filter((k) => k.count > 0)
  const dates = items.map((i) => i.note.created).toSorted()
  const allVisibleSelected = visible.length > 0 && visible.every((i) => selected.has(i.note.id))

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const i of visible) {
        if (allVisibleSelected) next.delete(i.note.id)
        else next.add(i.note.id)
      }
      return next
    })

  const doImport = async () => {
    const chosen: Note[] = items.filter((i) => selected.has(i.note.id)).map((i) => i.note)
    await importNotes(chosen)
    onDone()
  }

  return (
    <>
      <div className="space-y-3 border-b border-space-700/70 px-5 py-4 text-sm">
        <ul className="space-y-1" aria-label="Ficheros leídos">
          {result.files.map((f) => (
            <li key={f.fileName} className={f.recognized ? 'text-star-100' : 'text-star-500'}>
              <span aria-hidden>{f.recognized ? '✓' : '–'}</span>{' '}
              <span className="font-mono text-xs">{f.fileName}</span>
              <span className="text-star-500"> · {f.label}</span>
            </li>
          ))}
        </ul>
        {result.warnings.map((w) => (
          <p key={w} className="text-amber-200/90">
            {w}
          </p>
        ))}
        {items.length > 0 && (
          <p className="text-star-300">
            {kinds.map((k) => countKind(k.kind, k.count)).join(' · ')}
            {dates.length > 0 && (
              <>
                {' '}
                · del {formatDate(dates[0])} al {formatDate(dates.at(-1)!)}
              </>
            )}
          </p>
        )}
      </div>

      {items.length === 0 ? (
        <div className="space-y-4 p-8 text-center">
          <p className="text-star-300">No hay nada que importar en estos ficheros.</p>
          <button
            type="button"
            onClick={onBack}
            className="text-sm text-nebula-300 hover:underline"
          >
            Elegir otros ficheros
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 px-5 py-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar por título…"
              aria-label="Filtrar por título"
              className="h-8 min-w-0 flex-1 rounded-md border border-space-700 bg-space-800 px-3 text-sm text-star-100 placeholder:text-star-500"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as NoteKind | 'all')}
              aria-label="Tipo"
              className="h-8 rounded-md border border-space-700 bg-space-800 px-2 text-sm text-star-100"
            >
              <option value="all">Todo</option>
              {kinds.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {KIND_LABEL[k.kind]} ({k.count})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-star-300">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleVisible}
                className="accent-nebula-500"
              />
              Seleccionar todo
            </label>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-2" aria-label="Notas a importar">
            {visible.map(({ note, status }) => (
              <li key={note.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-space-800">
                  <input
                    type="checkbox"
                    checked={selected.has(note.id)}
                    onChange={() => toggle(note.id)}
                    className="shrink-0 accent-nebula-500"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-star-100">
                    {note.title}
                  </span>
                  <span className="hidden shrink-0 text-xs text-star-500 sm:inline">
                    {KIND_LABEL[note.kind]} · {formatDate(note.updated)}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${STATUS_STYLE[status]}`}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3 border-t border-space-700/70 px-5 py-3">
            <button
              type="button"
              onClick={onBack}
              className="text-sm text-star-300 hover:text-star-50"
            >
              Volver
            </button>
            <button
              type="button"
              onClick={doImport}
              disabled={selected.size === 0}
              className="rounded-lg bg-nebula-500 px-4 py-2 text-sm font-medium text-white hover:bg-nebula-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Importar {plural(selected.size, 'nota', 'notas')}
            </button>
          </div>
        </>
      )}
    </>
  )
}
