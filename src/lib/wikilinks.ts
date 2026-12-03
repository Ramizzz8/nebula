import type { Note } from '../types/note'
import { basenameWithoutExt } from './filename'

export type WikiLink = {
  /** Destino tal y como está escrito (sin #encabezado ni |alias). */
  target: string
  alias?: string
  embed: boolean
}

/**
 * Extrae los [[enlaces]] y ![[incrustados]] de un Markdown, como hace
 * Obsidian: se ignoran los que están dentro de bloques de código o de código
 * en línea, y se quitan "#encabezado", "^bloque" y "|alias" del destino.
 */
export function extractWikiLinks(markdown: string): WikiLink[] {
  const withoutCode = markdown
    // Bloques ``` o ~~~ (con vallas de cualquier longitud).
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
    // Código en línea.
    .replace(/`[^`\n]*`/g, '')
  const links: WikiLink[] = []
  for (const m of withoutCode.matchAll(/(!?)\[\[([^\]\n]+?)\]\]/g)) {
    const [rawTarget, alias] = m[2].split('|', 2)
    const target = rawTarget.split(/[#^]/, 1)[0].trim()
    if (!target) continue
    links.push({ target, alias: alias?.trim() || undefined, embed: m[1] === '!' })
  }
  return links
}

/** Normaliza para comparar como Obsidian: sin extensión .md y sin mayúsculas. */
const norm = (s: string) => s.replaceAll('\\', '/').replace(/\.md$/i, '').toLowerCase()

/**
 * Resolutor de enlaces: un destino puede ser el nombre del fichero
 * ("Mi nota") o una ruta ("Carpeta/Mi nota"). Si dos notas comparten
 * nombre, gana la de ruta más corta (criterio de Obsidian).
 */
export function createLinkResolver(notes: Iterable<Note>): (target: string) => Note | undefined {
  const byPath = new Map<string, Note>()
  const byName = new Map<string, Note>()
  for (const n of notes) {
    byPath.set(norm(n.path), n)
    const name = norm(basenameWithoutExt(n.path))
    const prev = byName.get(name)
    if (!prev || n.path.length < prev.path.length) byName.set(name, n)
  }
  return (target) => {
    const t = norm(target)
    return byPath.get(t) ?? (t.includes('/') ? undefined : byName.get(t))
  }
}

/**
 * Recalcula `links` (ids) de todas las notas a partir de los [[enlaces]] de su
 * contenido. Los enlaces a notas que no existen se ignoran (en Obsidian son
 * enlaces "sin crear"). Devuelve notas nuevas solo si cambian.
 */
export function resolveAllLinks(notes: Record<string, Note>): Record<string, Note> {
  const resolve = createLinkResolver(Object.values(notes))
  const out: Record<string, Note> = {}
  for (const [id, note] of Object.entries(notes)) {
    const ids = [
      ...new Set(
        extractWikiLinks(note.content)
          .map((l) => resolve(l.target)?.id)
          .filter((x): x is string => !!x && x !== id),
      ),
    ]
    const same = ids.length === note.links.length && ids.every((x, i) => x === note.links[i])
    out[id] = same ? note : { ...note, links: ids }
  }
  return out
}

/**
 * Texto de un enlace a `note` que Obsidian resuelve sin ambigüedad: el nombre
 * si es único, la ruta si no. `names` = nombres (normalizados) que se repiten.
 */
export function wikiLinkTo(
  note: Note,
  duplicatedNames: ReadonlySet<string>,
  label?: string,
): string {
  const name = basenameWithoutExt(note.path)
  const target = duplicatedNames.has(name.toLowerCase()) ? note.path.replace(/\.md$/i, '') : name
  const alias = label && label !== target ? `|${label.replace(/[[\]|]/g, '')}` : ''
  return `[[${target}${alias}]]`
}

export function duplicatedBasenames(notes: Iterable<Note>): Set<string> {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const n of notes) {
    const name = basenameWithoutExt(n.path).toLowerCase()
    if (seen.has(name)) dup.add(name)
    seen.add(name)
  }
  return dup
}
