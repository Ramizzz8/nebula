import { describe, expect, it } from 'vitest'
import type { Note } from '../../types/note'
import { SearchIndex, highlight, snippet } from './searchIndex'

const note = (id: string, title: string, content: string, tags: string[] = []): Note => ({
  id,
  title,
  path: `${title}.md`,
  group: 'Vault',
  source: 'vault',
  kind: 'note',
  created: '2026-01-01T00:00:00Z',
  updated: '2026-01-01T00:00:00Z',
  tags,
  links: [],
  content,
})

const notes = {
  a: note('a', 'Canción de cuna', 'Letra para dormir al bebé.'),
  b: note('b', 'Pan casero', 'La masa madre necesita alimentarse cada día.', ['cocina']),
  c: note('c', 'Configurar CORS', 'En Flask se usa flask-cors para la masa de peticiones.'),
}

describe('índice de búsqueda', () => {
  it('ignora tildes y mayúsculas, busca por prefijo y en etiquetas', () => {
    const index = new SearchIndex()
    index.sync(notes)
    expect(index.search('cancion').map((h) => h.note.id)).toEqual(['a'])
    expect(index.search('CORS').map((h) => h.note.id)).toEqual(['c'])
    expect(index.search('alimenta').map((h) => h.note.id)).toEqual(['b'])
    expect(index.search('cocina').map((h) => h.note.id)).toEqual(['b'])
    // Todas las palabras deben aparecer.
    expect(index.search('masa madre').map((h) => h.note.id)).toEqual(['b'])
    expect(index.search('')).toEqual([])
  })

  it('el título pesa más que el contenido', () => {
    const index = new SearchIndex()
    index.sync({
      x: note('x', 'Otra cosa', 'Hablamos de pan.'),
      y: note('y', 'Pan', 'Nada más.'),
    })
    expect(index.search('pan')[0].note.id).toBe('y')
  })

  it('sincroniza altas, cambios y bajas', () => {
    const index = new SearchIndex()
    index.sync(notes)
    const { a: _a, ...rest } = notes
    index.sync({ ...rest, b: { ...notes.b, content: 'Ahora habla de cerveza.' } })
    expect(index.size).toBe(2)
    expect(index.search('cancion')).toEqual([])
    expect(index.search('madre')).toEqual([])
    expect(index.search('cerveza').map((h) => h.note.id)).toEqual(['b'])
  })

  it('responde en menos de 100 ms con 1000 notas', () => {
    const words = 'nebula estrella galaxia memoria idea proyecto receta viaje código música'.split(
      ' ',
    )
    const many: Record<string, Note> = {}
    for (let i = 0; i < 1000; i++) {
      const text = Array.from(
        { length: 400 },
        (_, j) => words[(i * 7 + j * 3) % words.length],
      ).join(' ')
      many[`n${i}`] = note(`n${i}`, `Nota ${i} ${words[i % words.length]}`, `${text} único${i}`)
    }
    const index = new SearchIndex()
    index.sync(many)
    const t0 = performance.now()
    for (const q of ['galaxia', 'memo', 'proyecto receta', 'único999', 'estrela']) index.search(q)
    expect((performance.now() - t0) / 5).toBeLessThan(100)
  })
})

const hits = (t: string, q: string) =>
  highlight(t, [q])
    .filter((s) => s.hit)
    .map((s) => s.text)

describe('resaltado', () => {
  it('marca las palabras que empiezan por el término, respetando tildes', () => {
    expect(highlight('Canción y canciones', ['cancion'])).toEqual([
      { text: 'Canción', hit: true },
      { text: ' y ', hit: false },
      { text: 'cancion', hit: true },
      { text: 'es', hit: false },
    ])
  })

  it('resalta aunque haya emojis o tildes descompuestas', () => {
    expect(hits('🎙️ Vale, gracias', 'gracias')).toEqual(['gracias'])
    expect(hits('café rico', 'cafe')).toEqual(['café'])
  })

  it('el fragmento empieza cerca del término', () => {
    const long = `${'relleno '.repeat(100)}aquí está la palabra clave ${'más '.repeat(100)}`
    const s = snippet(long, ['clave'], 80)
    expect(s.startsWith('…')).toBe(true)
    expect(s).toContain('clave')
    expect(s.length).toBeLessThanOrEqual(82)
  })

  it('el fragmento no enseña listas de fuentes ni URLs', () => {
    const text = 'Hola masa.\n\n**Fuentes:**\n- <https://a.example/x>\n\nAdiós https://b.example'
    expect(snippet(text, ['masa'])).toBe('Hola masa. Adiós')
  })
})
