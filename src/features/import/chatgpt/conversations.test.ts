import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { gptBranched, gptEmpty, gptLinear } from '../../../test/fixtures/chatgpt'
import { readExportFiles } from '../readExport'
import {
  chatGptConversationToNote,
  cleanChatGptText,
  parseChatGptConversations,
  selectChatGptBranch,
} from './conversations'

describe('conversaciones de ChatGPT', () => {
  it('limpia los marcadores internos de citas y entidades', () => {
    expect(
      cleanChatGptText(
        'La entity["concept","masa madre"] subeciteturn0search1turn0search2. Ver 【1†source】map ',
      ),
    ).toBe('La masa madre sube. Ver')
  })

  it('convierte la conversación en Markdown legible', () => {
    const note = chatGptConversationToNote(gptLinear())!
    expect(note).toMatchObject({
      title: 'Receta de pan: masa madre',
      path: 'AI Chats/ChatGPT/2025-11-24 Receta de pan masa madre.md',
      source: 'chatgpt',
      kind: 'conversation',
      sourceId: 'conv-gpt-1',
      group: 'AI Chats',
      created: '2025-11-24T16:00:00.000Z',
    })
    const c = note.content
    expect(c).toContain('**Tú:**\n\n*[imagen]*\n\n¿Qué le pasa a mi masa?\n\n📎 receta.pdf')
    expect(c).not.toContain('foto.jpg')
    expect(c).toContain('le falta fuerza a la masa madre. Hay que alimentarla cada día.')
    expect(c).toContain('**Fuentes:**\n- <https://pan.example/guia>')
    expect(c.match(/pan\.example/g)).toHaveLength(1)
    expect(c).toContain('🎙️ Vale, gracias')
    expect(c).toContain('De nada. Mira este enlace.')
    expect(c).not.toMatch(/[-]|【/)
    // Razonamiento interno: fuera, y no deja bloques vacíos de ChatGPT.
    expect(c.match(/\*\*ChatGPT:\*\*/g)).toHaveLength(2)
  })

  it('sigue la rama de current_node', () => {
    const texts = selectChatGptBranch(gptBranched()).map((m) => m.content?.parts?.[0])
    expect(texts).toEqual(['Pregunta editada\ncon dos líneas', 'Respuesta buena'])
    const note = chatGptConversationToNote(gptBranched())!
    expect(note.title).toBe('Pregunta editada')
    expect(note.content).not.toContain('original')
  })

  it('sin current_node, usa la hoja más reciente', () => {
    const conv = { ...gptBranched(), current_node: null }
    expect(selectChatGptBranch(conv).at(-1)?.content?.parts?.[0]).toBe('Respuesta buena')
  })

  it('omite las vacías y avisa de las desconocidas', () => {
    const r = parseChatGptConversations([gptLinear(), gptEmpty(), { foo: 1 }])
    expect(r.notes).toHaveLength(1)
    expect(r.warnings).toEqual([
      '1 conversación de ChatGPT con formato desconocido ignorada.',
      '1 conversación de ChatGPT vacía omitida.',
    ])
  })

  it('lee un ZIP con las conversaciones repartidas y no toca los datos de cuenta', async () => {
    const zip = new JSZip()
    zip.file('conversations-000.json', JSON.stringify([gptLinear()]))
    zip.file('conversations-001.json', JSON.stringify([gptBranched(), gptEmpty()]))
    zip.file('user.json', '{"email":"x"}')
    zip.file('file_0001.dat', 'binario')
    const file = new File([await zip.generateAsync({ type: 'arraybuffer' })], 'export.zip')
    const result = await readExportFiles([file])
    expect(result.files).toEqual([
      {
        fileName: 'export.zip',
        label: 'Conversaciones de ChatGPT (3 conversaciones)',
        recognized: true,
      },
    ])
    expect(result.notes.map((n) => n.sourceId).toSorted()).toEqual(['conv-gpt-1', 'conv-gpt-2'])
    expect(result.warnings).toEqual(['1 conversación de ChatGPT vacía omitida.'])
  })
})
