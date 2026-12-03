import { describe, expect, it } from 'vitest'
import type { Note } from '../types/note'
import {
  createLinkResolver,
  duplicatedBasenames,
  extractWikiLinks,
  resolveAllLinks,
  wikiLinkTo,
} from './wikilinks'

const note = (id: string, path: string, content = ''): Note => ({
  id,
  title: id,
  path,
  group: path.split('/')[0],
  source: 'vault',
  kind: 'note',
  created: '2026-01-01',
  updated: '2026-01-01',
  tags: [],
  links: [],
  content,
})

describe('extractWikiLinks', () => {
  it('lee destinos, alias, encabezados e incrustados', () => {
    expect(
      extractWikiLinks('Ver [[Nota A]], [[Carpeta/Nota B|la B]], [[C#Sección]] y ![[img.png]]'),
    ).toEqual([
      { target: 'Nota A', alias: undefined, embed: false },
      { target: 'Carpeta/Nota B', alias: 'la B', embed: false },
      { target: 'C', alias: undefined, embed: false },
      { target: 'img.png', alias: undefined, embed: true },
    ])
  })
  it('ignora enlaces dentro de código', () => {
    const md = 'texto [[Sí]]\n\n```js\nconst a = "[[No]]"\n```\n\ny `[[Tampoco]]` pero [[También]]'
    expect(extractWikiLinks(md).map((l) => l.target)).toEqual(['Sí', 'También'])
  })
})

describe('resolución de enlaces', () => {
  const notes = [
    note('a', 'Notas/Idea.md'),
    note('b', 'Proyectos/X/Idea.md'),
    note('c', 'Proyectos/X/Plan.md'),
  ]
  const resolve = createLinkResolver(notes)

  it('resuelve por nombre (gana la ruta más corta) y por ruta, sin mayúsculas', () => {
    expect(resolve('idea')?.id).toBe('a')
    expect(resolve('Proyectos/X/Idea')?.id).toBe('b')
    expect(resolve('Plan.md')?.id).toBe('c')
    expect(resolve('No existe')).toBeUndefined()
  })

  it('recalcula los enlaces de todas las notas sin duplicados ni autoenlaces', () => {
    const all = {
      a: note('a', 'Notas/Idea.md', '[[Plan]] y otra vez [[Plan]] y [[Idea]] y [[Fantasma]]'),
      c: note('c', 'Proyectos/X/Plan.md'),
    }
    const resolved = resolveAllLinks(all)
    expect(resolved.a.links).toEqual(['c'])
    expect(resolved.c).toBe(all.c)
  })

  it('genera enlaces inequívocos cuando el nombre se repite', () => {
    const dup = duplicatedBasenames(notes)
    expect(wikiLinkTo(notes[2], dup)).toBe('[[Plan]]')
    expect(wikiLinkTo(notes[1], dup, 'Idea de X')).toBe('[[Proyectos/X/Idea|Idea de X]]')
  })
})
