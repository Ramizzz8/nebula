import { KIND_LABEL, SOURCE_LABEL, formatDate } from '../../lib/format'
import type { Note } from '../../types/note'

/**
 * Lector provisional: muestra el Markdown como texto. En la Fase 3 se
 * renderiza (saneado) con enlaces navegables y backlinks.
 * Mostrarlo como texto en un <pre> es seguro: React escapa todo el contenido.
 */
export function NoteReader({ note }: { note: Note }) {
  return (
    <article className="flex min-h-0 flex-1 flex-col" aria-label={note.title}>
      <header className="space-y-1 border-b border-space-700/70 px-5 py-4">
        <h3 className="text-lg leading-snug font-semibold text-star-50">{note.title}</h3>
        <p className="text-xs text-star-500">
          {KIND_LABEL[note.kind]} · {SOURCE_LABEL[note.source]} · creada {formatDate(note.created)}
          {note.updated !== note.created && <> · actualizada {formatDate(note.updated)}</>}
        </p>
        <p className="truncate font-mono text-[11px] text-star-500" title={note.path}>
          {note.path}
        </p>
      </header>
      <pre className="min-h-0 flex-1 overflow-auto px-5 py-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-star-100">
        {note.content}
      </pre>
    </article>
  )
}
