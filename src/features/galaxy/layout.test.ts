import { describe, expect, it } from 'vitest'
import type { Note } from '../../types/note'
import { GALAXY_RADIUS, computeGalaxy, constellationOf } from './layout'

const note = (id: string, extra: Partial<Note> = {}): Note => ({
  id,
  title: id,
  path: `${id}.md`,
  group: 'AI Chats',
  source: 'claude',
  kind: 'conversation',
  created: '2026-01-01T00:00:00Z',
  updated: '2026-01-01T00:00:00Z',
  tags: [],
  links: [],
  content: 'x',
  ...extra,
})

const dist = (p: number[]) => Math.hypot(p[0], p[2])

describe('disposición de la galaxia', () => {
  it('agrupa en constelaciones por fuente y tipo', () => {
    expect(constellationOf(note('a')).key).toBe('claude')
    expect(constellationOf(note('a', { source: 'chatgpt' })).key).toBe('chatgpt')
    expect(constellationOf(note('a', { kind: 'document' })).label).toBe('Proyectos')
    expect(constellationOf(note('a', { kind: 'memory' })).label).toBe('Memoria')
    expect(constellationOf(note('a', { source: 'vault', group: 'Recetas' }))).toEqual({
      key: 'vault:Recetas',
      label: 'Recetas',
    })
  })

  it('es determinista y queda dentro del radio', () => {
    const notes = Array.from({ length: 200 }, (_, i) =>
      note(`n${i}`, {
        source: i % 2 ? 'chatgpt' : 'claude',
        created: `2026-01-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`,
      }),
    )
    const a = computeGalaxy(notes)
    const b = computeGalaxy(notes.toReversed())
    expect(a.stars.map((s) => [s.id, s.position])).toEqual(
      expect.arrayContaining(b.stars.map((s) => [s.id, s.position])),
    )
    expect(a.constellations.map((c) => [c.label, c.count])).toEqual(
      expect.arrayContaining([
        ['Conversaciones con Claude', 100],
        ['Conversaciones con ChatGPT', 100],
      ]),
    )
    for (const s of a.stars) expect(dist(s.position)).toBeLessThan(GALAXY_RADIUS + 6)
  })

  it('lo reciente queda más cerca del núcleo', () => {
    const notes = Array.from({ length: 50 }, (_, i) =>
      note(`n${i}`, { created: new Date(Date.UTC(2020, 0, 1 + i * 20)).toISOString() }),
    )
    const { stars } = computeGalaxy(notes)
    const r = (id: string) => dist(stars.find((s) => s.id === id)!.position)
    expect(r('n49')).toBeLessThan(r('n0'))
  })

  it('crea enlaces sin duplicados y agranda las estrellas conectadas', () => {
    const notes = [
      note('hub', { links: ['a', 'b', 'c'] }),
      note('a', { links: ['hub'] }),
      note('b'),
      note('c', { links: ['fantasma'] }),
    ]
    const { stars, links } = computeGalaxy(notes)
    expect(links).toHaveLength(3)
    const size = (id: string) => stars.find((s) => s.id === id)!.size
    expect(size('hub')).toBeGreaterThan(size('b'))
  })

  it('junta las constelaciones que no caben en «Otras notas»', () => {
    const notes = Array.from({ length: 10 }, (_, i) =>
      note(`v${i}`, { source: 'vault', group: `Carpeta ${i}` }),
    )
    const { constellations } = computeGalaxy(notes)
    expect(constellations).toHaveLength(7)
    expect(constellations.at(-1)).toMatchObject({ label: 'Otras notas', count: 4 })
  })
})
