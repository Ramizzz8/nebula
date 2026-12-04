import MiniSearch, { type SearchResult } from 'minisearch'
import type { Note } from '../../types/note'

/**
 * Búsqueda de texto completo con MiniSearch (índice invertido en memoria).
 * Se busca en título, etiquetas y contenido, sin distinguir mayúsculas ni
 * tildes ("cancion" encuentra "canción"), con prefijos ("masa" → "masas")
 * y algo de tolerancia a erratas en palabras largas.
 */

/** Minúsculas y sin tildes/diacríticos. Mantiene la longitud carácter a carácter. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// Igual que el tokenizador por defecto de MiniSearch pero con Unicode.
const SPLIT = /[^\p{L}\p{N}_]+/u

function processTerm(term: string): string | null {
  const t = normalize(term)
  return t.length > 1 ? t : null
}

export type SearchHit = { note: Note; score: number; terms: string[] }

export class SearchIndex {
  private mini = this.createMini()
  private indexed = new Map<string, Note>()

  private createMini() {
    return new MiniSearch<Note>({
      idField: 'id',
      fields: ['title', 'tags', 'content'],
      storeFields: [],
      tokenize: (text) => text.split(SPLIT),
      processTerm,
      extractField: (note, field) => {
        if (field === 'tags') return note.tags.join(' ')
        return String(note[field as keyof Note] ?? '')
      },
      searchOptions: {
        boost: { title: 4, tags: 3 },
        prefix: (term) => term.length > 2,
        fuzzy: (term) => (term.length > 4 ? 0.2 : false),
        combineWith: 'AND',
      },
    })
  }

  get size() {
    return this.indexed.size
  }

  /**
   * Deja el índice igual que `notes`. Solo reindexa las notas que han
   * cambiado (las notas son inmutables: si cambia el objeto, cambió la nota).
   * Con `async`, indexa por trozos cediendo el hilo entre ellos: con miles de
   * notas indexar lleva ~1 s y así la interfaz no se congela.
   */
  sync(notes: Record<string, Note>): void
  sync(notes: Record<string, Note>, mode: 'async'): Promise<void>
  sync(notes: Record<string, Note>, mode?: 'async'): void | Promise<void> {
    for (const [id, old] of this.indexed) {
      const now = notes[id]
      if (now === old) continue
      this.mini.discard(id)
      this.indexed.delete(id)
    }
    const fresh: Note[] = []
    for (const note of Object.values(notes)) {
      if (!this.indexed.has(note.id)) {
        fresh.push(note)
        this.indexed.set(note.id, note)
      }
    }
    if (!fresh.length) return mode ? Promise.resolve() : undefined
    if (mode) return this.mini.addAllAsync(fresh, { chunkSize: 25 })
    this.mini.addAll(fresh)
  }

  search(query: string, limit = 30): SearchHit[] {
    if (!query.trim()) return []
    return this.mini
      .search(query)
      .slice(0, limit)
      .map((r: SearchResult) => ({
        note: this.indexed.get(r.id as string)!,
        score: r.score,
        terms: r.terms,
      }))
      .filter((h) => h.note)
  }
}

export type Segment = { text: string; hit: boolean }

/** Divide `text` en trozos marcando las palabras que empiezan por algún término. */
export function highlight(text: string, terms: string[]): Segment[] {
  if (!terms.length || !text) return [{ text, hit: false }]
  // Se normaliza carácter a carácter guardando de qué posición original viene
  // cada uno: quitar tildes o selectores de emoji cambia la longitud.
  let norm = ''
  const origin: number[] = []
  for (let i = 0; i < text.length; i++) {
    const n = normalize(text[i])
    norm += n
    for (let k = 0; k < n.length; k++) origin.push(i)
  }
  const sorted = [...new Set(terms)].toSorted((a, b) => b.length - a.length)
  const segments: Segment[] = []
  let last = 0
  const word = /[\p{L}\p{N}_]+/gu
  for (const m of norm.matchAll(word)) {
    const w = m[0]
    const term = sorted.find((t) => w.startsWith(t))
    if (!term) continue
    const start = origin[m.index]
    let end = origin[m.index + term.length - 1] + 1
    // Incluye las marcas combinadas que sigan (p. ej. "e" + tilde suelta).
    while (end < text.length && normalize(text[end]) === '') end++
    if (start > last) segments.push({ text: text.slice(last, start), hit: false })
    segments.push({ text: text.slice(start, end), hit: true })
    last = end
  }
  if (last < text.length) segments.push({ text: text.slice(last), hit: false })
  return segments
}

/** Fragmento de ~`size` caracteres alrededor del primer término encontrado. */
export function snippet(content: string, terms: string[], size = 180): string {
  const plain = content
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    // Fuera listas de fuentes y URLs: no ayudan a reconocer la nota.
    .replace(/\*\*Fuentes:\*\*(\n- <[^>\n]+>)+/g, '')
    .replace(/<https?:[^>\s]+>|https?:\/\/\S+/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/[*_`#>]+/g, '')
    .replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2')
    .replace(/\s+/g, ' ')
    .trim()
  const norm = normalize(plain)
  let pos = -1
  for (const t of terms) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}_])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u')
    const m = re.exec(norm)
    if (m && (pos === -1 || m.index < pos)) pos = m.index + m[1].length
  }
  if (pos === -1) return plain.slice(0, size) + (plain.length > size ? '…' : '')
  const start = Math.max(0, pos - Math.floor(size / 3))
  const from = start === 0 ? 0 : plain.indexOf(' ', start) + 1 || start
  const end = Math.min(plain.length, from + size)
  return (from > 0 ? '…' : '') + plain.slice(from, end) + (end < plain.length ? '…' : '')
}
