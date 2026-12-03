import { useMemo, useState } from 'react'
import { KIND_LABEL, SOURCE_LABEL, countKind, formatDate } from '../../lib/format'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import type { NoteKind } from '../../types/note'

/**
 * Lista provisional de notas (la vista principal será la galaxia en la Fase 5
 * y el buscador global llega en la Fase 3).
 */
export function NotesList() {
  const notes = useNotesStore((s) => s.notes)
  const selectedId = useNotesStore((s) => s.selectedId)
  const selectNote = useNotesStore((s) => s.selectNote)
  const lastImport = useNotesStore((s) => s.lastImport)
  const clearLastImport = useNotesStore((s) => s.clearLastImport)
  const storageError = useNotesStore((s) => s.storageError)
  const openSidePanel = useUiStore((s) => s.openSidePanel)
  const [kind, setKind] = useState<NoteKind | 'all'>('all')

  const all = useMemo(
    () => Object.values(notes).toSorted((a, b) => b.updated.localeCompare(a.updated)),
    [notes],
  )
  const kinds = (Object.keys(KIND_LABEL) as NoteKind[])
    .map((k) => ({ kind: k, count: all.filter((n) => n.kind === k).length }))
    .filter((k) => k.count > 0)
  const visible = kind === 'all' ? all : all.filter((n) => n.kind === kind)

  return (
    <section className="mx-auto flex h-full w-full max-w-3xl flex-col" aria-label="Notas">
      {storageError && (
        <p role="alert" className="mb-4 rounded-lg bg-red-500/10 px-4 py-2 text-sm text-red-200">
          {storageError}
        </p>
      )}
      {lastImport && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-nebula-500/30 bg-nebula-500/10 px-4 py-2 text-sm text-star-100"
        >
          <span>
            Importación hecha: {lastImport.added} nuevas, {lastImport.updated} actualizadas
            {lastImport.unchanged ? `, ${lastImport.unchanged} sin cambios` : ''}.
          </span>
          <button
            type="button"
            onClick={clearLastImport}
            className="text-star-500 hover:text-star-50"
            aria-label="Cerrar aviso"
          >
            ✕
          </button>
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo">
        {[
          { kind: 'all' as const, label: `Todo (${all.length})` },
          ...kinds.map((k) => ({ kind: k.kind, label: countKind(k.kind, k.count) })),
        ].map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={kind === k.kind}
            onClick={() => setKind(k.kind)}
            className="rounded-full border border-space-700 px-3 py-1 text-xs text-star-300 hover:border-nebula-500/60 aria-pressed:border-nebula-500 aria-pressed:bg-nebula-500/15 aria-pressed:text-nebula-300"
          >
            {k.label}
          </button>
        ))}
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
        {visible.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => {
                selectNote(n.id)
                openSidePanel()
              }}
              aria-current={selectedId === n.id ? 'true' : undefined}
              className="flex w-full items-baseline gap-3 rounded-lg px-3 py-2 text-left hover:bg-space-800/80 aria-[current]:bg-space-800"
            >
              <span className="min-w-0 flex-1 truncate text-sm text-star-100">{n.title}</span>
              <span className="shrink-0 text-xs text-star-500">
                {KIND_LABEL[n.kind]} · {SOURCE_LABEL[n.source]} · {formatDate(n.updated)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
