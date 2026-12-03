import { basenameWithoutExt, isoDate } from '../../lib/filename'
import { splitFrontmatter, withFrontmatter, type FrontmatterData } from '../../lib/frontmatter'
import { stableHash } from '../../lib/hash'
import type { Note, NoteKind, NoteSource } from '../../types/note'

/** Fichero de texto dentro del vault (ruta relativa con "/"). */
export type VaultFile = { path: string; text: string }

/**
 * Propiedades (frontmatter) de cada nota en el vault. Además de las del plan
 * (title, source, created, conversation_id, tags, summary) se guardan
 * `nebula_id` y `kind`: al volver a abrir el vault en Nebula, la nota se
 * reconoce como la misma y no se duplica.
 */
export function frontmatterFor(note: Note): FrontmatterData {
  return {
    title: note.title,
    source: note.source,
    kind: note.kind,
    created: isoDate(note.created),
    updated: isoDate(note.updated),
    conversation_id: note.kind === 'conversation' ? note.sourceId : undefined,
    tags: note.tags,
    summary: note.summary,
    nebula_id: note.id,
  }
}

export function noteToFile(note: Note): VaultFile {
  return { path: note.path, text: withFrontmatter(frontmatterFor(note), note.content) }
}

const SOURCES: NoteSource[] = ['claude', 'chatgpt', 'manual', 'vault']
const KINDS: NoteKind[] = ['conversation', 'memory', 'project', 'document', 'note']

const str = (v: unknown): string =>
  typeof v === 'string' ? v : v instanceof Date ? v.toISOString() : ''

function readTags(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\s]+/) : []
  return [
    ...new Set(
      raw
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean),
    ),
  ]
}

/** Nota generada por Nebula (la Home): no se importa como nota normal. */
export const GENERATED_FLAG = 'nebula_generated'

/**
 * Convierte un .md de un vault en nota. Funciona con vaults de Obsidian
 * cualesquiera (frontmatter opcional) y con los que exporta Nebula.
 * Devuelve null para las notas generadas por Nebula.
 */
export function fileToNote(path: string, text: string, lastModified?: number): Note | null {
  const { data, body } = splitFrontmatter(text)
  if (data[GENERATED_FLAG] === true) return null
  const fallbackDate = new Date(lastModified ?? Date.now()).toISOString()
  const created = str(data.created) || fallbackDate
  const source = SOURCES.includes(data.source as NoteSource) ? (data.source as NoteSource) : 'vault'
  const kind = KINDS.includes(data.kind as NoteKind) ? (data.kind as NoteKind) : 'note'
  const segments = path.split('/')
  return {
    id: str(data.nebula_id) || stableHash(`vault:${path.toLowerCase()}`),
    title: str(data.title).trim() || basenameWithoutExt(path),
    path,
    group: segments.length > 1 ? segments[0] : 'Vault',
    source,
    kind,
    sourceId: str(data.conversation_id) || undefined,
    created,
    updated: str(data.updated) || (lastModified ? fallbackDate : created),
    tags: readTags(data.tags),
    summary: str(data.summary).trim() || undefined,
    links: [],
    content: body,
  }
}

/** Ruta interna que se ignora al leer un vault (configuración de Obsidian, papelera…). */
export function isIgnoredVaultPath(path: string): boolean {
  return path.split('/').some((s) => s.startsWith('.') || s === 'node_modules')
}
