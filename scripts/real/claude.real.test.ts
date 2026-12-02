/**
 * Comprobación con las exportaciones REALES del usuario. Solo se ejecuta en
 * local (`npm run check:real`), nunca en CI, e imprime únicamente cifras.
 * Las notas generadas se escriben FUERA del repo para revisarlas a mano.
 *
 * Carpeta de datos: variable NEBULA_DATOS o ../nebula-datos por defecto.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeNotes } from '../../src/features/import/merge'
import { readExportFiles } from '../../src/features/import/readExport'

const DATA = resolve(process.env.NEBULA_DATOS ?? '../nebula-datos')
const OUT = join(DATA, 'salida-check')

function filesIn(dir: string): File[] {
  try {
    return readdirSync(dir)
      .filter((f) => /\.(zip|json)$/i.test(f))
      .map((f) => new File([readFileSync(join(dir, f))], f))
  } catch {
    return []
  }
}

describe('exportación real de Claude', () => {
  const files = filesIn(join(DATA, 'claude'))

  it.skipIf(files.length === 0)('se importa sin errores y las notas son coherentes', async () => {
    const t0 = performance.now()
    const result = await readExportFiles(files)
    const ms = Math.round(performance.now() - t0)
    const { notes, added } = mergeNotes({}, result.notes)
    const list = Object.values(notes)

    const byKind: Record<string, number> = {}
    for (const n of list) byKind[n.kind] = (byKind[n.kind] ?? 0) + 1
    const paths = list.map((n) => n.path.toLowerCase())
    const sizes = list.map((n) => n.content.length).toSorted((a, b) => a - b)

    // oxlint-disable-next-line no-console -- informe local
    console.log({
      ficheros: result.files.map((f) => `${f.fileName}: ${f.label}`),
      avisos: result.warnings,
      notas: added,
      porTipo: byKind,
      tiempoMs: ms,
      tamaños: { min: sizes[0], mediana: sizes[Math.floor(sizes.length / 2)], max: sizes.at(-1) },
      vacías: list
        .filter((n) => !n.content.trim())
        .map((n) => `${n.kind}: ${n.path.split('/').slice(-2).join('/')}`),
      conMarcadorNoSoportado: list.filter((n) => n.content.includes('This block is not supported'))
        .length,
    })

    expect(new Set(paths).size).toBe(paths.length)
    expect(list.every((n) => n.title && n.content.trim())).toBe(true)
    expect(list.every((n) => !/[\\:*?"<>|#^[\]]/.test(n.path.split('/').at(-1)!))).toBe(true)

    rmSync(OUT, { recursive: true, force: true })
    for (const n of list) {
      const target = join(OUT, n.path)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, n.content)
    }
  })
})
