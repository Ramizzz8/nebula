import { describe, expect, it } from 'vitest'
import { basenameWithoutExt, sanitizeFileName, uniquePath } from './filename'
import { splitFrontmatter, withFrontmatter } from './frontmatter'
import { stableHash } from './hash'

describe('stableHash', () => {
  it('es determinista y distingue entradas', () => {
    expect(stableHash('claude:conversation:a')).toBe(stableHash('claude:conversation:a'))
    expect(stableHash('claude:conversation:a')).not.toBe(stableHash('claude:conversation:b'))
    expect(stableHash('x')).toMatch(/^[0-9a-z]{11,}$/)
  })
})

describe('sanitizeFileName', () => {
  it('quita caracteres prohibidos en Windows y en enlaces de Obsidian', () => {
    expect(sanitizeFileName('CORS: ¿por qué? [Flask] #api | a/b')).toBe(
      'CORS ¿por qué Flask api a b',
    )
  })
  it('usa el respaldo con nombres vacíos o reservados', () => {
    expect(sanitizeFileName('   ')).toBe('Sin título')
    expect(sanitizeFileName('CON')).toBe('Sin título')
    expect(sanitizeFileName('???', 'Otro')).toBe('Otro')
  })
  it('recorta nombres largos por palabra y quita puntos finales', () => {
    const long = 'palabra '.repeat(30)
    const result = sanitizeFileName(long)
    expect(result.length).toBeLessThanOrEqual(80)
    expect(result.endsWith('palabra')).toBe(true)
    expect(sanitizeFileName('Hola...')).toBe('Hola')
  })
})

describe('uniquePath', () => {
  it('añade un número si la ruta ya existe, sin distinguir mayúsculas', () => {
    const taken = new Set(['A/Nota.md', 'A/nota (2).md'])
    expect(uniquePath('A/Otra.md', taken)).toBe('A/Otra.md')
    expect(uniquePath('A/NOTA.md', taken)).toBe('A/NOTA (3).md')
  })
  it('devuelve el nombre para wikilinks', () => {
    expect(basenameWithoutExt('AI Chats/Claude/2026-01-01 Hola.md')).toBe('2026-01-01 Hola')
  })
})

describe('frontmatter', () => {
  it('escribe y vuelve a leer las propiedades', () => {
    const md = withFrontmatter(
      { title: 'Configurar CORS: Flask', tags: ['flask', 'cors'], summary: undefined, empty: [] },
      '# Hola\n',
    )
    expect(md.startsWith('---\ntitle: "Configurar CORS: Flask"\n')).toBe(true)
    expect(md).not.toContain('summary')
    expect(md).not.toContain('empty')
    const { data, body } = splitFrontmatter(md)
    expect(data).toEqual({ title: 'Configurar CORS: Flask', tags: ['flask', 'cors'] })
    expect(body).toBe('# Hola\n')
  })
  it('tolera ficheros sin frontmatter o con YAML roto', () => {
    expect(splitFrontmatter('# Solo texto')).toEqual({ data: {}, body: '# Solo texto' })
    const broken = '---\ntitle: [sin cerrar\n---\ntexto'
    expect(splitFrontmatter(broken).body).toBe(broken)
  })
})
