import { useCallback } from 'react'
import { RELATED_HEADING, relatedLines, withoutRelatedBlock } from '../enrich/related'
import { KIND_LABEL, SOURCE_LABEL, formatDate } from '../../lib/format'
import { extractWikiLinks } from '../../lib/wikilinks'
import { useNotesStore } from '../../stores/notesStore'
import type { Note } from '../../types/note'
import { Markdown } from './Markdown'
import { useBacklinks, useLinkResolver } from './useNoteLinks'

/** Lector de una nota: metadatos, Markdown renderizado (saneado) y backlinks. */
export function NoteReader({ note }: { note: Note }) {
  const resolve = useLinkResolver()
  const backlinks = useBacklinks(note.id)
  const openLinkedNote = useNotesStore((s) => s.openLinkedNote)
  const goBack = useNotesStore((s) => s.goBack)
  const previous = useNotesStore((s) => {
    const id = s.history.at(-1)
    return id ? s.notes[id] : undefined
  })
  const onOpenNote = useCallback((id: string) => openLinkedNote(id), [openLinkedNote])

  return (
    <article className="flex min-h-0 flex-1 flex-col" aria-label={note.title}>
      <header className="space-y-1 border-b border-space-700/70 px-5 py-4">
        {previous && (
          <button
            type="button"
            onClick={goBack}
            className="mb-1 max-w-full truncate text-xs text-nebula-300 hover:text-nebula-400"
          >
            ← Volver a «{previous.title}»
          </button>
        )}
        <h3 className="text-lg leading-snug font-semibold text-star-50">{note.title}</h3>
        <p className="text-xs text-star-500">
          {KIND_LABEL[note.kind]} · {SOURCE_LABEL[note.source]} · creada {formatDate(note.created)}
          {note.updated !== note.created && <> · actualizada {formatDate(note.updated)}</>}
        </p>
        {note.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1 pt-1" aria-label="Etiquetas">
            {note.tags.map((t) => (
              <li
                key={t}
                className="rounded-full bg-nebula-500/15 px-2 py-0.5 text-[11px] text-nebula-300"
              >
                #{t}
              </li>
            ))}
          </ul>
        )}
        {note.summary && <p className="pt-1 text-sm text-star-300">{note.summary}</p>}
        <p className="truncate font-mono text-[11px] text-star-500" title={note.path}>
          {note.path}
        </p>
      </header>
      {/* key: al cambiar de nota se vuelve a montar y se lee desde arriba. */}
      <div key={note.id} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <SuggestedLinks note={note} />
        <Markdown
          content={withoutRelatedBlock(note.content)}
          resolve={resolve}
          onOpenNote={onOpenNote}
        />
        <RelatedLinks note={note} resolve={resolve} />
        <section
          aria-label="Enlaces entrantes"
          className="mt-8 border-t border-space-700/70 pt-4 text-sm"
        >
          <h4 className="mb-2 font-medium text-star-300">
            Enlazada desde{backlinks.length > 0 && ` (${backlinks.length})`}
          </h4>
          {backlinks.length === 0 ? (
            <p className="text-star-500">Ninguna nota enlaza a esta todavía.</p>
          ) : (
            <ul className="space-y-1">
              {backlinks.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => openLinkedNote(b.id)}
                    className="text-left text-nebula-300 hover:text-nebula-400"
                  >
                    {b.title}
                  </button>
                  <span className="text-xs text-star-500"> · {KIND_LABEL[b.kind]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </article>
  )
}

/** Enlaces que propone la IA: no se escriben en la nota hasta aceptarlos. */
function SuggestedLinks({ note }: { note: Note }) {
  const notes = useNotesStore((s) => s.notes)
  const acceptLinks = useNotesStore((s) => s.acceptLinks)
  const rejectLinks = useNotesStore((s) => s.rejectLinks)
  const openLinkedNote = useNotesStore((s) => s.openLinkedNote)
  const targets = (note.suggestedLinks ?? []).map((id) => notes[id]).filter(Boolean)
  if (!targets.length) return null
  const ids = targets.map((t) => t.id)

  return (
    <section
      aria-label="Enlaces sugeridos por la IA"
      className="mb-5 space-y-2 rounded-lg border border-nebula-500/30 bg-nebula-500/5 p-3 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="mr-auto font-medium text-star-100">La IA sugiere enlazar con</h4>
        {targets.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => void acceptLinks(note.id, ids)}
              className="rounded-md px-2 py-1 text-xs text-nebula-300 hover:bg-space-700"
            >
              Aceptar todos
            </button>
            <button
              type="button"
              onClick={() => void rejectLinks(note.id, ids)}
              className="rounded-md px-2 py-1 text-xs text-star-500 hover:bg-space-700 hover:text-star-300"
            >
              Rechazar todos
            </button>
          </>
        )}
      </div>
      <ul className="space-y-1">
        {targets.map((t) => (
          <li key={t.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openLinkedNote(t.id)}
              className="min-w-0 flex-1 truncate text-left text-nebula-300 hover:text-nebula-400"
              title={t.summary ?? t.title}
            >
              {t.title}
            </button>
            <button
              type="button"
              onClick={() => void acceptLinks(note.id, [t.id])}
              aria-label={`Aceptar enlace a «${t.title}»`}
              className="rounded-md px-2 py-1 text-xs text-emerald-300 hover:bg-space-700"
            >
              Aceptar
            </button>
            <button
              type="button"
              onClick={() => void rejectLinks(note.id, [t.id])}
              aria-label={`Rechazar enlace a «${t.title}»`}
              className="rounded-md px-2 py-1 text-xs text-star-500 hover:bg-space-700 hover:text-star-300"
            >
              Rechazar
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-star-500">
        Al aceptar, se añade a la nota una sección «Notas relacionadas» con el [[enlace]], que
        también verás en Obsidian.
      </p>
    </section>
  )
}

/**
 * «Notas relacionadas» (enlaces aceptados): se leen aparte del texto para
 * poder quitarlos. En el fichero siguen siendo una lista de [[enlaces]].
 */
function RelatedLinks({
  note,
  resolve,
}: {
  note: Note
  resolve: (target: string) => Note | undefined
}) {
  const openLinkedNote = useNotesStore((s) => s.openLinkedNote)
  const removeRelatedLink = useNotesStore((s) => s.removeRelatedLink)
  const lines = relatedLines(note.content)
  if (!lines.length) return null
  const items = lines.map((line) => {
    const link = extractWikiLinks(line)[0]
    const target = link && resolve(link.target)
    return { line, target, label: target?.title ?? link?.alias ?? link?.target ?? line }
  })

  return (
    <section aria-label="Notas relacionadas" className="mt-6 text-sm">
      <h4 className="mb-2 font-medium text-star-100">{RELATED_HEADING.replace(/^#+\s*/, '')}</h4>
      <ul className="space-y-1">
        {items.map(({ line, target, label }) => (
          <li key={line} className="flex items-center gap-2">
            {target ? (
              <button
                type="button"
                onClick={() => openLinkedNote(target.id)}
                className="min-w-0 flex-1 truncate text-left text-nebula-300 hover:text-nebula-400"
                title={target.summary ?? target.title}
              >
                {label}
              </button>
            ) : (
              <span className="min-w-0 flex-1 truncate text-star-500">{label}</span>
            )}
            {target && (
              <button
                type="button"
                onClick={() => void removeRelatedLink(note.id, target.id)}
                aria-label={`Quitar enlace a «${target.title}»`}
                className="rounded-md px-2 py-1 text-xs text-star-500 hover:bg-space-700 hover:text-star-300"
              >
                Quitar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
