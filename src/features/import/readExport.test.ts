import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import {
  claudeConversationsJson,
  claudeMemories,
  claudeProject,
  linearConversation,
} from '../../test/fixtures/claude'
import { conversationToNote } from './claude/conversations'
import { mergeNotes } from './merge'
import { dedupeById, readExportFiles } from './readExport'

async function zipFile(name: string, entries: Record<string, unknown>): Promise<File> {
  const zip = new JSZip()
  for (const [path, value] of Object.entries(entries)) zip.file(path, JSON.stringify(value))
  const data = await zip.generateAsync({ type: 'arraybuffer' })
  return new File([data], name, { type: 'application/zip' })
}

describe('readExportFiles', () => {
  it('reconoce cada ZIP de Claude por su contenido, aunque esté renombrado', async () => {
    const files = [
      await zipFile('cualquier-nombre.zip', { 'conversations.json': claudeConversationsJson() }),
      await zipFile('projects-000.zip', { 'projects/proj-1.json': claudeProject() }),
      await zipFile('memories-000.zip', { 'memories/m.json': claudeMemories() }),
      await zipFile('light_metadata-000.zip', { 'users.json': [{ email_address: 'x' }] }),
    ]
    const result = await readExportFiles(files)
    expect(result.files.map((f) => [f.recognized, f.label])).toEqual([
      [true, 'Conversaciones de Claude (4 conversaciones)'],
      [true, 'Proyectos de Claude (1)'],
      [true, 'Memoria de Claude'],
      [false, 'Datos de cuenta de Claude (no se leen)'],
    ])
    const kinds = result.notes.map((n) => n.kind)
    expect(kinds.filter((k) => k === 'conversation')).toHaveLength(3)
    expect(kinds).toContain('project')
    expect(kinds).toContain('document')
    expect(kinds).toContain('memory')
    expect(result.warnings).toEqual(['1 conversación vacía omitida.'])
  })

  it('acepta conversaciones dentro de una carpeta y un conversations.json suelto', async () => {
    const nested = await zipFile('a.zip', { 'export/conversations.json': [linearConversation()] })
    const loose = new File([JSON.stringify([linearConversation()])], 'conversations.json')
    const result = await readExportFiles([nested, loose])
    expect(result.files.every((f) => f.recognized)).toBe(true)
    expect(result.notes).toHaveLength(1)
  })

  it('avisa de ficheros que no son exportaciones', async () => {
    const result = await readExportFiles([
      new File(['no soy un zip'], 'roto.zip'),
      await zipFile('otro.zip', { 'conversations.json': [{ mapping: {} }] }),
    ])
    expect(result.files.map((f) => f.label)).toEqual([
      'No es un ZIP válido',
      'conversations.json de un formato aún no soportado',
    ])
    expect(result.notes).toEqual([])
  })
})

describe('deduplicación', () => {
  const base = conversationToNote(linearConversation())!

  it('dedupeById se queda con la versión más reciente', () => {
    const newer = { ...base, updated: '2027-01-01T00:00:00Z', content: 'nuevo' }
    expect(dedupeById([newer, base])).toEqual([newer])
  })

  it('reimportar lo mismo no duplica ni cambia nada', () => {
    const first = mergeNotes({}, [base])
    expect(first.added).toBe(1)
    const second = mergeNotes(first.notes, [base])
    expect(second).toMatchObject({ added: 0, updated: 0, unchanged: 1 })
    expect(Object.keys(second.notes)).toHaveLength(1)
  })

  it('una versión más nueva actualiza el contenido pero conserva ruta y etiquetas', () => {
    const first = mergeNotes({}, [base])
    first.notes[base.id] = { ...first.notes[base.id], tags: ['flask'], summary: 'Resumen IA' }
    const renamed = {
      ...base,
      title: 'Otro título',
      path: 'AI Chats/Claude/x Otro título.md',
      content: 'más',
    }
    const second = mergeNotes(first.notes, [renamed])
    expect(second.updated).toBe(1)
    expect(second.notes[base.id]).toMatchObject({
      title: 'Otro título',
      content: 'más',
      path: base.path,
      tags: ['flask'],
      summary: 'Resumen IA',
    })
  })

  it('da rutas únicas a notas distintas con el mismo nombre', () => {
    const other = { ...base, id: 'otro-id' }
    const { notes } = mergeNotes({}, [base, other])
    expect(notes['otro-id'].path).toBe('AI Chats/Claude/2026-11-05 Configurar CORS en Flask (2).md')
  })
})
