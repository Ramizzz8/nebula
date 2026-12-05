import { describe, expect, it, vi } from 'vitest'
import { makeNote } from '../../test/fixtures/notes'
import type { Note } from '../../types/note'
import { AIError } from '../ai/errors'
import type { AIProvider, ChatRequest } from '../ai/types'
import { importStatus, mergeNotes } from '../import/merge'
import { CandidateFinder } from './candidates'
import { estimateEnrichment } from './estimate'
import {
  groundTags,
  noteExcerpt,
  sharesTopic,
  normalizeTag,
  parseLinks,
  parseSummaryTags,
  summaryTagsMessages,
  tagVocabulary,
} from './prompts'
import {
  addRelatedLinks,
  extractRelatedBlock,
  keepRelatedBlock,
  relatedLines,
  removeRelatedLines,
  withoutRelatedBlock,
} from './related'
import { EnrichRunner, contentHash, needsLinks, needsSummary } from './runner'

describe('prompts', () => {
  it('parsea el JSON aunque venga envuelto en ``` o con razonamiento', () => {
    const text =
      '<think>pienso</think>\n```json\n{"summary": " Un  resumen. ", "tags": ["React", "#Bases de Datos", "2024", "react"]}\n```'
    expect(parseSummaryTags(text)).toEqual({
      summary: 'Un resumen.',
      tags: ['react', 'bases-de-datos'],
    })
    expect(parseSummaryTags('no es json')).toBeNull()
    expect(parseSummaryTags('{"tags": ["x"]}')).toBeNull()
  })

  it('normaliza etiquetas como Obsidian las acepta', () => {
    expect(normalizeTag('  Cocina Española ')).toBe('cocina-española')
    expect(normalizeTag('#proyectos/geofora')).toBe('proyectos/geofora')
    expect(normalizeTag('123')).toBeNull()
    expect(normalizeTag('¿?')).toBeNull()
  })

  it('parsea los enlaces elegidos y descarta números fuera de rango', () => {
    expect(parseLinks('{"related": [2, 2, "3", 9, 0]}', 3)).toEqual([1, 2])
    expect(parseLinks('{"related": []}', 3)).toEqual([])
    expect(parseLinks('basura', 3)).toEqual([])
  })

  it('el extracto quita URLs y recorta notas largas por el medio', () => {
    const long = makeNote('1', { content: `Ver https://ejemplo.com/x ${'a'.repeat(10000)} FIN` })
    const ex = noteExcerpt(long, 1000)
    expect(ex).not.toContain('https://')
    expect(ex).toContain('[…]')
    expect(ex.endsWith('FIN')).toBe(true)
    expect(ex.length).toBeLessThan(1100)
  })

  it('descarta etiquetas reutilizadas que no tienen que ver con la nota (copiar la lista)', () => {
    const note = makeNote('1', { title: 'Receta de lentejas', content: 'Lentejas con chorizo.' })
    const vocab = ['react', 'recetas', 'bases-de-datos']
    expect(
      groundTags(['react', 'recetas', 'legumbres', 'bases-de-datos'], vocab, note, 'Una receta.'),
    ).toEqual(['recetas', 'legumbres'])
  })

  it('una etiqueta reutilizada necesita TODAS sus palabras, como palabras y no como trozos', () => {
    // Un chat sobre un vuelo que menciona "la web" y "la aplicación" de la aerolínea.
    const note = makeNote('1', {
      title: 'Comprar un vuelo a Madrid',
      content: 'Lo compré en la web de la aerolínea, la aplicación iba lenta. Mira el website.',
    })
    const vocab = ['desarrollo-de-aplicaciones-web', 'web', 'viajes', 'españa', 'madrid']
    expect(
      groundTags(
        ['desarrollo-de-aplicaciones-web', 'web', 'españa', 'madrid', 'vuelos'],
        vocab,
        note,
        'Compra de un vuelo.',
      ),
    ).toEqual(['web', 'madrid', 'vuelos'])
    // "web" no vale si solo aparece dentro de otra palabra.
    const other = makeNote('2', { title: 'Mi website', content: 'Un website nuevo.' })
    expect(groundTags(['web'], vocab, other, '')).toEqual([])
  })

  it('el prompt pide etiquetas del tema, no de la persona, y lista el vocabulario en orden alfabético', () => {
    const [system, user] = summaryTagsMessages(makeNote('1'), ['zeta', 'alfa'])
    expect(system.content).toMatch(/no quién es la persona/)
    expect(user.content).toContain('Etiquetas existentes: alfa, zeta')
  })

  it('un enlace solo vale si comparte alguna etiqueta', () => {
    const a = makeNote('a', { tags: ['vps', 'caddy'] })
    expect(sharesTopic(a, makeNote('b', { tags: ['vps'] }))).toBe(true)
    expect(sharesTopic(a, makeNote('c', { tags: ['cocina'] }))).toBe(false)
    expect(sharesTopic(makeNote('d'), makeNote('c', { tags: ['cocina'] }))).toBe(true)
  })

  it('el prompt incluye las etiquetas existentes para reutilizarlas', () => {
    const notes = [makeNote('1', { tags: ['react', 'viajes'] }), makeNote('2', { tags: ['react'] })]
    const vocab = tagVocabulary(notes)
    expect(vocab).toEqual(['react', 'viajes'])
    expect(summaryTagsMessages(notes[0], vocab)[1].content).toContain('react, viajes')
  })
})

describe('enlaces aceptados (sección «Notas relacionadas»)', () => {
  it('añade enlaces sin duplicar y se puede ampliar después', () => {
    const once = addRelatedLinks('Texto.\n', ['[[A]]'])
    expect(once).toBe('Texto.\n\n## Notas relacionadas\n- [[A]]\n')
    const twice = addRelatedLinks(once, ['[[A]]', '[[B]]'])
    expect(twice).toBe('Texto.\n\n## Notas relacionadas\n- [[A]]\n- [[B]]\n')
    expect(extractRelatedBlock(twice)).toBe('## Notas relacionadas\n- [[A]]\n- [[B]]')
  })

  it('quita líneas del bloque y, si se vacía, también el encabezado', () => {
    const content = addRelatedLinks('Texto.', ['[[Beta]]', '[[Gamma]]'])
    expect(relatedLines(content)).toEqual(['- [[Beta]]', '- [[Gamma]]'])
    expect(withoutRelatedBlock(content).trim()).toBe('Texto.')
    const one = removeRelatedLines(content, (l) => l.includes('Beta'))
    expect(relatedLines(one)).toEqual(['- [[Gamma]]'])
    expect(removeRelatedLines(one, () => true)).toBe('Texto.\n')
  })

  it('no confunde un encabezado igual en mitad de la nota', () => {
    const content = '## Notas relacionadas\n- [[X]]\n\nMás texto después.'
    expect(extractRelatedBlock(content)).toBeNull()
  })

  it('al reimportar se conservan y la nota no cuenta como cambiada', () => {
    const prev = makeNote('1', { content: addRelatedLinks('Original.', ['[[A]]']) })
    const same = makeNote('1', { content: 'Original.' })
    expect(importStatus(same, prev)).toBe('unchanged')
    const changed = makeNote('1', { content: 'Original ampliado.' })
    expect(keepRelatedBlock(prev.content, changed.content)).toBe(
      'Original ampliado.\n\n## Notas relacionadas\n- [[A]]\n',
    )
    const merged = mergeNotes({ 1: { ...prev, summary: 'Resumen', suggestedLinks: ['2'] } }, [
      changed,
    ])
    expect(merged.notes['1'].content).toContain('[[A]]')
    expect(merged.notes['1'].summary).toBe('Resumen')
    expect(merged.notes['1'].suggestedLinks).toEqual(['2'])
  })
})

describe('candidatas y estimación', () => {
  it('preselecciona por título, etiquetas y resumen, sin la propia ni las rechazadas', () => {
    const notes = [
      makeNote('a', {
        title: 'Despliegue en Hetzner',
        tags: ['vps'],
        summary: 'Configurar Caddy en el VPS.',
      }),
      makeNote('b', {
        title: 'Caddy y certificados',
        tags: ['vps'],
        summary: 'Caddy con HTTPS en el VPS.',
      }),
      makeNote('c', {
        title: 'Receta de lentejas',
        tags: ['cocina'],
        summary: 'Lentejas con chorizo.',
      }),
      makeNote('d', { title: 'Backups del VPS', tags: ['vps'], summary: 'Copias del servidor.' }),
    ]
    const finder = new CandidateFinder(notes)
    const ids = finder.find({ ...notes[0], rejectedLinks: ['d'] }).map((n) => n.id)
    expect(ids[0]).toBe('b')
    expect(ids).not.toContain('a')
    expect(ids).not.toContain('d')
    expect(ids).not.toContain('c')
  })

  it('estima tokens y coste; local = gratis; sin precios = null', () => {
    const notes = [makeNote('1', { content: 'x'.repeat(3500) })]
    const priced = estimateEnrichment(
      { summary: notes, links: [] },
      [],
      { input: 1, output: 2 },
      false,
    )
    expect(priced.notes).toBe(1)
    expect(priced.inputTokens).toBeGreaterThan(1000)
    expect(priced.cost).toBeCloseTo((priced.inputTokens * 1 + priced.outputTokens * 2) / 1e6)
    expect(estimateEnrichment({ summary: notes, links: [] }, [], undefined, true).cost).toBe(0)
    expect(estimateEnrichment({ summary: notes, links: [] }, [], undefined, false).cost).toBeNull()
  })
})

/** Proveedor falso: responde según el tipo de petición. */
function fakeProvider(opts: { fail?: (call: number) => AIError | null } = {}) {
  let calls = 0
  const complete = vi.fn<AIProvider['complete']>(async (req: ChatRequest) => {
    const n = ++calls
    const err = opts.fail?.(n)
    if (err) throw err
    const user = req.messages.at(-1)!.content
    if (user.startsWith('Nota:'))
      return { text: '{"related": [1]}', usage: { inputTokens: 50, outputTokens: 5 } }
    const title = /Título: (.*)/.exec(user)![1]
    return {
      text: JSON.stringify({ summary: `Resumen de ${title}.`, tags: ['vps', 'Servidor Web'] }),
      usage: { inputTokens: 100, outputTokens: 20 },
    }
  })
  const provider: AIProvider = {
    kind: 'openai-compatible',
    preset: 'ollama',
    listModels: async () => [],
    chat: async function* () {},
    complete,
  }
  return { provider, complete }
}

function harness(
  notes: Note[],
  provider: AIProvider,
  extra: Partial<ConstructorParameters<typeof EnrichRunner>[0]> = {},
) {
  const store: Record<string, Note> = Object.fromEntries(notes.map((n) => [n.id, n]))
  const runner = new EnrichRunner({
    provider,
    model: 'modelo-prueba',
    ids: notes.map((n) => n.id),
    concurrency: 2,
    getNotes: () => store,
    save: async (changed) => {
      for (const n of changed) store[n.id] = n
    },
    onProgress: () => {},
    sleep: async () => {},
    ...extra,
  })
  return { runner, store }
}

const vpsNotes = () => [
  makeNote('a', { title: 'Despliegue en el VPS', content: 'Caddy y el VPS.' }),
  makeNote('b', { title: 'Copias del VPS', content: 'Backups del VPS.' }),
]

describe('EnrichRunner', () => {
  it('resume, etiqueta (normalizadas) y sugiere enlaces; guarda el progreso', async () => {
    const { provider } = fakeProvider()
    const { runner, store } = harness(vpsNotes(), provider)
    const result = await runner.run()
    expect(result.phase).toBe('done')
    expect(result.done).toBe(4)
    expect(store.a.summary).toBe('Resumen de Despliegue en el VPS.')
    expect(store.a.tags).toEqual(['vps', 'servidor-web'])
    expect(store.a.suggestedLinks).toEqual(['b'])
    expect(store.b.suggestedLinks).toEqual(['a'])
    expect(needsSummary(store.a) || needsLinks(store.a)).toBe(false)
    expect(result.usage.inputTokens).toBe(300)
  })

  it('al rehacer una nota sustituye las etiquetas de la IA y conserva las del usuario', async () => {
    const { provider } = fakeProvider()
    const [a, b] = vpsNotes()
    const old = {
      ...a,
      tags: ['mia', 'desarrollo-de-aplicaciones-web'],
      summary: 'Viejo.',
      enrichment: {
        model: 'viejo',
        at: 'x',
        contentHash: '', // marcada para rehacer
        tags: ['desarrollo-de-aplicaciones-web'],
      },
    }
    const { runner, store } = harness([old, b], provider)
    await runner.run()
    expect(store.a.tags).toEqual(['mia', 'vps', 'servidor-web'])
    expect(store.a.enrichment?.tags).toEqual(['vps', 'servidor-web'])
    expect(store.a.enrichment?.contentHash).toBe(contentHash(store.a))
  })

  it('en chats enriquecidos antes de guardar qué etiquetas eran de la IA, se sustituyen todas', async () => {
    const { provider } = fakeProvider()
    const [a, b] = vpsNotes()
    const old = {
      ...a,
      source: 'chatgpt' as const,
      tags: ['españa'],
      enrichment: { model: 'viejo', at: 'x', contentHash: '' },
    }
    const { runner, store } = harness([old, b], provider)
    await runner.run()
    expect(store.a.tags).toEqual(['vps', 'servidor-web'])
  })

  it('reintenta tras un 429 respetando Retry-After', async () => {
    const { provider, complete } = fakeProvider({
      fail: (n) => (n === 1 ? new AIError('rate-limit', 'límite', { retryAfterMs: 1234 }) : null),
    })
    const sleep = vi.fn<(ms: number, signal: AbortSignal) => Promise<void>>(async () => {})
    const { runner } = harness(vpsNotes(), provider, { sleep })
    expect((await runner.run()).phase).toBe('done')
    expect(sleep).toHaveBeenCalledWith(1234, expect.anything())
    expect(complete).toHaveBeenCalledTimes(5)
  })

  it('un error que no se arregla esperando (clave) para el lote', async () => {
    const { provider } = fakeProvider({ fail: () => new AIError('auth', 'La clave no es válida.') })
    const { runner, store } = harness(vpsNotes(), provider)
    const result = await runner.run()
    expect(result.phase).toBe('error')
    expect(result.message).toBe('La clave no es válida.')
    expect(store.a.summary).toBeUndefined()
  })

  it('pausa tras la nota en curso y reanuda donde lo dejó', async () => {
    const { provider, complete } = fakeProvider()
    const notes = [...vpsNotes(), makeNote('c', { title: 'Tercera' })]
    let runner!: EnrichRunner
    let paused = false
    const h = harness(notes, provider, {
      concurrency: 1,
      onProgress: (p) => {
        if (p.done === 1 && !paused) {
          paused = true
          runner.pause()
        }
      },
    })
    runner = h.runner
    expect((await runner.run()).phase).toBe('paused')
    expect(Object.values(h.store).filter((n) => n.summary)).toHaveLength(1)
    const callsBefore = complete.mock.calls.length
    expect((await runner.run()).phase).toBe('done')
    // Al reanudar no se repite la nota ya hecha.
    expect(complete.mock.calls.length - callsBefore).toBe(2 + 3)
    expect(Object.values(h.store).every((n) => n.summary)).toBe(true)
  })

  it('una respuesta que no es JSON cuenta como fallida y sigue con las demás', async () => {
    const { provider, complete } = fakeProvider()
    complete.mockResolvedValueOnce({ text: 'Lo siento, no puedo.', usage: undefined } as never)
    const { runner, store } = harness(vpsNotes(), provider, { concurrency: 1 })
    const result = await runner.run()
    expect(result.failed).toBe(1)
    expect(result.phase).toBe('done')
    expect(store.a.summary).toBeUndefined()
    expect(store.b.summary).toBeDefined()
  })
})

describe('aceptar y rechazar sugerencias (store)', () => {
  it('aceptar escribe el [[enlace]], lo resuelve y no deja la nota pendiente de enriquecer', async () => {
    const { useNotesStore } = await import('../../stores/notesStore')
    const a = makeNote('a', { title: 'Alfa', path: 'Notas/Alfa.md', suggestedLinks: ['b', 'c'] })
    const enriched = {
      ...a,
      enrichment: { model: 'm', at: 'x', contentHash: contentHash(a), linksAt: 'y' },
    }
    const b = makeNote('b', { title: 'Beta', path: 'Notas/Beta.md' })
    const c = makeNote('c', { title: 'Gamma', path: 'Notas/Gamma.md' })
    useNotesStore.setState({ notes: { a: enriched, b, c } })

    await useNotesStore.getState().acceptLinks('a', ['b'])
    let note = useNotesStore.getState().notes.a
    expect(note.content).toContain('## Notas relacionadas\n- [[Beta]]')
    expect(note.links).toEqual(['b'])
    expect(note.suggestedLinks).toEqual(['c'])
    expect(needsSummary(note)).toBe(false)

    await useNotesStore.getState().rejectLinks('a', ['c'])
    note = useNotesStore.getState().notes.a
    expect(note.suggestedLinks).toBeUndefined()
    expect(note.rejectedLinks).toEqual(['c'])
  })

  it('quitar un enlace aceptado lo borra de la nota y no se vuelve a sugerir', async () => {
    const { useNotesStore } = await import('../../stores/notesStore')
    const a = makeNote('a', { title: 'Alfa', path: 'Notas/Alfa.md', suggestedLinks: ['b', 'c'] })
    const b = makeNote('b', { title: 'Beta', path: 'Notas/Beta.md' })
    const c = makeNote('c', { title: 'Gamma', path: 'Notas/Gamma.md' })
    useNotesStore.setState({ notes: { a, b, c } })
    await useNotesStore.getState().acceptLinks('a', ['b', 'c'])

    await useNotesStore.getState().removeRelatedLink('a', 'b')
    const note = useNotesStore.getState().notes.a
    expect(relatedLines(note.content)).toEqual(['- [[Gamma]]'])
    expect(note.links).toEqual(['c'])
    expect(note.rejectedLinks).toEqual(['b'])
  })

  it('marcar para rehacer deja las notas enriquecidas como pendientes', async () => {
    const { useNotesStore } = await import('../../stores/notesStore')
    const a = makeNote('a')
    const done = {
      ...a,
      enrichment: { model: 'm', at: 'x', contentHash: contentHash(a), linksAt: 'y' },
    }
    const fresh = makeNote('b')
    useNotesStore.setState({ notes: { a: done, b: fresh } })
    await useNotesStore.getState().markForRedo(['a', 'b'])
    const { notes } = useNotesStore.getState()
    expect(needsSummary(notes.a)).toBe(true)
    expect(notes.b).toBe(fresh)
  })
})
