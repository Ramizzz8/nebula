import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { resolveAllLinks } from '../../lib/wikilinks'
import { claudeConversationsJson, claudeMemories, claudeProject } from '../../test/fixtures/claude'
import type { Note } from '../../types/note'
import { parseClaudeConversations } from '../import/claude/conversations'
import { parseClaudeProjectsAndMemories } from '../import/claude/memoriesProjects'
import { mergeNotes } from '../import/merge'
import { buildVaultFiles, vaultToZip, writeVaultToDirectory } from './exportVault'
import { HOME_PATH } from './home'
import { readVaultFromZip } from './readVault'
import { fileToNote, noteToFile } from './serialize'

function sampleNotes(): Note[] {
  const incoming = [
    ...parseClaudeConversations(claudeConversationsJson()).notes,
    ...parseClaudeProjectsAndMemories([claudeProject()], [claudeMemories()]).notes,
  ]
  return Object.values(resolveAllLinks(mergeNotes({}, incoming).notes))
}

async function asFile(blob: Blob, name: string): Promise<File> {
  return new File([await blob.arrayBuffer()], name)
}

describe('exportar el vault', () => {
  const notes = sampleNotes()
  const files = buildVaultFiles(notes)

  it('escribe frontmatter de Obsidian con las propiedades del plan', () => {
    const conv = notes.find((n) => n.sourceId === 'conv-lineal')!
    const text = noteToFile(conv).text
    expect(text).toMatch(
      /^---\ntitle: Configurar CORS en Flask\nsource: claude\nkind: conversation\n/,
    )
    expect(text).toContain('created: 2026-11-05\n')
    expect(text).toContain('conversation_id: conv-lineal\n')
    expect(text).toContain(`nebula_id: ${conv.id}\n`)
    expect(text).toContain('---\n\n> [!summary]- Resumen de Claude')
  })

  it('añade una nota Home con cifras y enlaces que resuelven', () => {
    const home = files.find((f) => f.path === HOME_PATH)!
    expect(home.text).toContain('nebula_generated: true')
    expect(home.text).toContain(`**${notes.length}** notas`)
    expect(home.text).toContain('## Proyectos\n\n- [[Tienda online]]')
    expect(home.text).toContain('[[2026-11-05 Configurar CORS en Flask|Configurar CORS en Flask]]')
  })

  it('ida y vuelta: exportar a ZIP y volver a abrirlo da las mismas notas', async () => {
    const zip = await asFile(await vaultToZip(files), 'vault.zip')
    const result = await readVaultFromZip(zip)
    expect(result.files[0]).toMatchObject({ recognized: true })
    expect(result.notes).toHaveLength(notes.length) // la Home no se importa

    const { added, updated, unchanged } = mergeNotes(
      Object.fromEntries(notes.map((n) => [n.id, n])),
      result.notes,
    )
    expect({ added, updated, unchanged }).toEqual({ added: 0, updated: 0, unchanged: notes.length })
    const back = result.notes.find((n) => n.sourceId === 'conv-lineal')!
    const original = notes.find((n) => n.sourceId === 'conv-lineal')!
    expect(back).toMatchObject({
      id: original.id,
      path: original.path,
      kind: 'conversation',
      source: 'claude',
    })
    expect(back.content).toBe(original.content)
  })
})

describe('abrir un vault de Obsidian cualquiera', () => {
  it('lee notas sin frontmatter, etiquetas en texto y omite .obsidian y adjuntos', async () => {
    const zip = new JSZip()
    zip.file('Mi vault/Ideas/Proyecto X.md', '---\ntags: "#web, react"\n---\nVer [[Plan]]')
    zip.file('Mi vault/Plan.md', '# Plan\n')
    zip.file('Mi vault/.obsidian/app.json', '{}')
    zip.file('Mi vault/.obsidian/x.md', 'no')
    zip.file('Mi vault/adjuntos/foto.png', 'png')
    const result = await readVaultFromZip(
      await asFile(await zip.generateAsync({ type: 'blob' }), 'v.zip'),
    )
    const byPath = new Map(result.notes.map((n) => [n.path, n]))
    expect([...byPath.keys()].toSorted()).toEqual(['Ideas/Proyecto X.md', 'Plan.md'])
    expect(byPath.get('Ideas/Proyecto X.md')).toMatchObject({
      title: 'Proyecto X',
      group: 'Ideas',
      source: 'vault',
      kind: 'note',
      tags: ['web', 'react'],
    })
    expect(byPath.get('Plan.md')!.group).toBe('Vault')
    expect(result.warnings[0]).toMatch(/^1 fichero que no es Markdown/)
  })

  it('el id de una nota sin nebula_id depende solo de su ruta', () => {
    expect(fileToNote('A/b.md', 'x')!.id).toBe(fileToNote('a/B.md', 'y')!.id)
  })
})

/* ------------------- Carpeta en memoria que imita la File System Access API ------------------- */

type MemDir = { kind: 'directory'; name: string; children: Map<string, MemDir | MemFile> }
type MemFile = { kind: 'file'; name: string; text: string }

function memDir(name = 'vault'): MemDir {
  return { kind: 'directory', name, children: new Map() }
}

const notFound = () => Object.assign(new Error('no existe'), { name: 'NotFoundError' })

function asHandle(dir: MemDir): FileSystemDirectoryHandle {
  return {
    kind: 'directory',
    name: dir.name,
    async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
      let child = dir.children.get(name)
      if (!child && opts?.create) dir.children.set(name, (child = memDir(name)))
      if (!child || child.kind !== 'directory') throw notFound()
      return asHandle(child)
    },
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      let child = dir.children.get(name)
      if (!child && opts?.create) dir.children.set(name, (child = { kind: 'file', name, text: '' }))
      if (!child || child.kind !== 'file') throw notFound()
      const file = child
      return {
        kind: 'file',
        name,
        getFile: async () => new File([file.text], name),
        createWritable: async () => ({
          write: async (t: string) => void (file.text = t),
          close: async () => undefined,
        }),
      }
    },
  } as unknown as FileSystemDirectoryHandle
}

const readMem = (root: MemDir, path: string): string | undefined => {
  let node: MemDir | MemFile | undefined = root
  for (const p of path.split('/'))
    node = node?.kind === 'directory' ? node.children.get(p) : undefined
  return node?.kind === 'file' ? node.text : undefined
}

describe('guardar en una carpeta', () => {
  const files = buildVaultFiles(sampleNotes())

  it('crea las carpetas y escribe todo; la segunda vez no reescribe nada', async () => {
    const root = memDir()
    const first = await writeVaultToDirectory(asHandle(root), files)
    expect(first).toEqual({ written: files.length, unchanged: 0, conflicts: [] })
    expect(readMem(root, HOME_PATH)).toContain('nebula_generated: true')
    const second = await writeVaultToDirectory(asHandle(root), files)
    expect(second).toEqual({ written: 0, unchanged: files.length, conflicts: [] })
  })

  it('no pisa una nota editada fuera (p. ej. en Obsidian) salvo que se pida', async () => {
    const root = memDir()
    await writeVaultToDirectory(asHandle(root), files)
    const target = files.find((f) => f.path.includes('Configurar CORS'))!
    const dir = asHandle(root)
    let d = dir
    const parts = target.path.split('/')
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p)
    const w = await (await d.getFileHandle(parts.at(-1)!)).createWritable()
    await w.write('editado en Obsidian')

    const report = await writeVaultToDirectory(dir, files)
    expect(report.conflicts).toEqual([target.path])
    expect(readMem(root, target.path)).toBe('editado en Obsidian')

    const forced = await writeVaultToDirectory(dir, files, new Set(report.conflicts))
    expect(forced.written).toBe(1)
    expect(readMem(root, target.path)).toBe(target.text)
  })

  it('no borra ficheros que ya estaban en la carpeta', async () => {
    const root = memDir()
    root.children.set('mi-nota.md', { kind: 'file', name: 'mi-nota.md', text: 'mía' })
    await writeVaultToDirectory(asHandle(root), files)
    expect(readMem(root, 'mi-nota.md')).toBe('mía')
  })
})
