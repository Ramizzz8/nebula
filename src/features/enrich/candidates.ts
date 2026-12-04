import MiniSearch from 'minisearch'
import type { Note } from '../../types/note'
import { normalize } from '../search/searchIndex'

export const CANDIDATES = 12
/** Las candidatas muy por debajo de la mejor son ruido: ni se envían. */
const MIN_RELATIVE = 0.2

const SPLIT = /[^\p{L}\p{N}_]+/u
// Palabras muy frecuentes que no dicen nada del tema (BM25 ya las penaliza,
// pero así la consulta es más corta).
const STOP = new Set(
  (
    'para como pero porque sobre entre desde hasta este esta estos estas que una unos unas los las del con por sin más muy también cómo qué cuál donde cuando with that this from have what your about into the and for ' +
    // Relleno típico de los resúmenes de conversaciones: no dice el tema.
    'usuario usuaria asistente nota conversación pregunta respuesta explica sobre utilizando usando user assistant'
  )
    .split(' ')
    .map(normalize),
)

function processTerm(term: string): string | null {
  const t = normalize(term)
  return t.length > 2 && !STOP.has(t) ? t : null
}

/**
 * Preselección local de notas candidatas a estar relacionadas, por parecido
 * de título, etiquetas y resumen (BM25 con MiniSearch). La IA solo decide
 * entre estas: así cada petición es pequeña aunque haya miles de notas.
 */
export class CandidateFinder {
  private mini: MiniSearch<Note>
  private byId: Map<string, Note>

  constructor(notes: Note[]) {
    this.byId = new Map(notes.map((n) => [n.id, n]))
    this.mini = new MiniSearch<Note>({
      idField: 'id',
      fields: ['title', 'tags', 'summary'],
      storeFields: [],
      tokenize: (text) => text.split(SPLIT),
      processTerm,
      extractField: (note, field) => {
        if (field === 'tags') return note.tags.join(' ')
        return String(note[field as keyof Note] ?? '')
      },
    })
    this.mini.addAll(notes)
  }

  find(note: Note, k = CANDIDATES): Note[] {
    const exclude = new Set([note.id, ...note.links, ...(note.rejectedLinks ?? [])])
    const query = [note.title, note.tags.join(' '), note.summary ?? ''].join(' ')
    const results = this.mini
      .search(query, {
        combineWith: 'OR',
        boost: { tags: 3, title: 2 },
        prefix: (t) => t.length > 4,
      })
      .filter((r) => !exclude.has(String(r.id)))
    const best = results[0]?.score ?? 0
    return results
      .filter((r) => r.score >= best * MIN_RELATIVE)
      .slice(0, k)
      .map((r) => this.byId.get(String(r.id))!)
      .filter(Boolean)
  }
}
