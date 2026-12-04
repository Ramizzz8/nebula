/**
 * Comprobación con las exportaciones REALES del usuario. Solo se ejecuta en
 * local (`npm run check:real`), nunca en CI, e imprime únicamente cifras.
 * El vault generado se escribe FUERA del repo (`<datos>/vault-prueba`) para
 * abrirlo en Obsidian.
 *
 * Carpeta de datos: variable NEBULA_DATOS o ../nebula-datos por defecto.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeNotes } from '../../src/features/import/merge'
import { readExportFiles } from '../../src/features/import/readExport'
import { SearchIndex } from '../../src/features/search/searchIndex'
import { buildVaultFiles } from '../../src/features/vault/exportVault'
import { fileToNote } from '../../src/features/vault/serialize'
import { splitFrontmatter } from '../../src/lib/frontmatter'
import { createLinkResolver, extractWikiLinks, resolveAllLinks } from '../../src/lib/wikilinks'

const DATA = resolve(process.env.NEBULA_DATOS ?? '../nebula-datos')
const VAULT = join(DATA, 'vault-prueba')

function filesIn(dir: string): File[] {
  try {
    return readdirSync(dir)
      .filter((f) => /\.(zip|json)$/i.test(f))
      .map((f) => new File([readFileSync(join(dir, f))], f))
  } catch {
    return []
  }
}

describe('exportaciones reales (Claude y ChatGPT)', () => {
  const files = [...filesIn(join(DATA, 'claude')), ...filesIn(join(DATA, 'chatgpt'))]

  it.skipIf(files.length === 0)(
    'se importa, se exporta como vault y se vuelve a leer igual',
    async () => {
      const t0 = performance.now()
      const result = await readExportFiles(files)
      const ms = Math.round(performance.now() - t0)
      const { notes, added } = mergeNotes({}, result.notes)
      const list = Object.values(resolveAllLinks(notes))

      const byKind: Record<string, number> = {}
      const bySource: Record<string, number> = {}
      for (const n of list) {
        byKind[n.kind] = (byKind[n.kind] ?? 0) + 1
        bySource[n.source] = (bySource[n.source] ?? 0) + 1
      }
      // Marcadores internos de ChatGPT (uso privado U+E200–U+E206) que se hayan colado.
      const leftovers = list.filter((n) => /[-]/.test(n.content)).length
      const paths = list.map((n) => n.path.toLowerCase())

      // Vault: todos los YAML se leen y todos los [[enlaces]] que genera Nebula resuelven.
      const vault = buildVaultFiles(list)
      const resolveLink = createLinkResolver(list)
      let yamlOk = 0
      const unresolved: string[] = []
      for (const f of vault) {
        const { data } = splitFrontmatter(f.text)
        if (Object.keys(data).length > 0) yamlOk++
        for (const l of extractWikiLinks(f.text)) {
          if (!resolveLink(l.target)) unresolved.push(`${f.path.split('/').at(-1)} → ${l.target}`)
        }
      }
      // Ida y vuelta: releer cada fichero da la misma nota.
      const roundTrip = mergeNotes(
        notes,
        vault.map((f) => fileToNote(f.path, f.text)).filter((n) => n !== null),
      )

      // Búsqueda: tiempo de indexar y peor tiempo de consulta (consultas genéricas).
      const t1 = performance.now()
      const index = new SearchIndex()
      index.sync(Object.fromEntries(list.map((n) => [n.id, n])))
      const indexMs = Math.round(performance.now() - t1)
      const queryMs = ['proyecto', 'react', 'como', 'error base datos', 'cancion', 'pyth'].map(
        (q) => {
          const t = performance.now()
          index.search(q)
          return Math.round((performance.now() - t) * 10) / 10
        },
      )
      const contentMb = Math.round(list.reduce((s, n) => s + n.content.length, 0) / 1e5) / 10

      // oxlint-disable-next-line no-console -- informe local
      console.log({
        ficheros: result.files.map((f) => `${f.fileName}: ${f.label}`),
        avisos: result.warnings,
        notas: added,
        porTipo: byKind,
        porFuente: bySource,
        conMarcadoresSinLimpiar: leftovers,
        enlaces: list.reduce((s, n) => s + n.links.length, 0),
        tiempoMs: ms,
        busqueda: { contenidoMB: contentMb, indexarMs: indexMs, consultasMs: queryMs },
        ficherosVault: vault.length,
        yamlLegible: yamlOk,
        enlacesSinResolver: unresolved.length,
        // Solo nombres de fichero (local); útil para ver si son enlaces escritos por el usuario.
        ejemplosSinResolver: unresolved.slice(0, 5),
        idaYVuelta: {
          added: roundTrip.added,
          updated: roundTrip.updated,
          unchanged: roundTrip.unchanged,
        },
      })

      expect(new Set(paths).size).toBe(paths.length)
      expect(list.every((n) => n.title && n.content.trim())).toBe(true)
      expect(list.every((n) => !/[\\:*?"<>|#^[\]]/.test(n.path.split('/').at(-1)!))).toBe(true)
      expect(yamlOk).toBe(vault.length)
      expect(leftovers).toBe(0)
      expect(Math.max(...queryMs)).toBeLessThan(100)
      expect(roundTrip).toMatchObject({ added: 0, updated: 0 })

      rmSync(VAULT, { recursive: true, force: true })
      for (const f of vault) {
        const target = join(VAULT, f.path)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, f.text)
      }
    },
  )
})
