import { describe, expect, it } from 'vitest'
import {
  branchedConversation,
  claudeConversationsJson,
  legacyConversation,
  linearConversation,
} from '../../../test/fixtures/claude'
import {
  claudeConversationId,
  conversationToNote,
  parseClaudeConversations,
  selectMainBranch,
} from './conversations'

describe('selectMainBranch', () => {
  it('elige la rama que termina en el mensaje más reciente', () => {
    const conv = branchedConversation()
    const texts = selectMainBranch(conv.chat_messages).map((m) => m.content[0].text)
    expect(texts).toEqual([
      'Pregunta original',
      'Respuesta original',
      'Seguimiento editado',
      'Respuesta buena',
    ])
  })

  it('usa el orden del array en conversaciones antiguas sin árbol', () => {
    const conv = legacyConversation()
    expect(selectMainBranch(conv.chat_messages)).toEqual(conv.chat_messages)
  })

  it('no se cuelga con ciclos ni padres inexistentes', () => {
    const conv = linearConversation()
    const [a, b] = conv.chat_messages
    const cyclic = [
      { ...a, parent_message_uuid: b.uuid },
      { ...b, parent_message_uuid: a.uuid },
    ]
    expect(selectMainBranch(cyclic).length).toBeLessThanOrEqual(2)
    const orphan = [{ ...a, parent_message_uuid: 'no-existe' }]
    expect(selectMainBranch(orphan)).toHaveLength(1)
  })
})

describe('conversationToNote', () => {
  const note = conversationToNote(linearConversation())!

  it('rellena los metadatos de la nota', () => {
    expect(note).toMatchObject({
      id: claudeConversationId('conv-lineal'),
      title: 'Configurar CORS en Flask',
      path: 'AI Chats/Claude/2026-11-05 Configurar CORS en Flask.md',
      group: 'AI Chats',
      source: 'claude',
      kind: 'conversation',
      sourceId: 'conv-lineal',
      created: '2026-11-05T10:00:00.000000+00:00',
      updated: '2026-11-05T10:05:00.000000+00:00',
    })
  })

  it('formatea los turnos y respeta los bloques de código', () => {
    expect(note.content).toContain('**Tú:**\n\n¿Cómo configuro CORS en Flask?')
    expect(note.content).toContain(
      '**Claude:**\n\n> 🔧 Herramientas: web_search ×2\n\nUsa **flask-cors**:',
    )
    expect(note.content).toContain('```python\nfrom flask_cors import CORS\nCORS(app)\n```')
    expect(note.content).toContain('> 🔧 Herramientas: bash_tool')
  })

  it('incluye el resumen de Claude, adjuntos y fuentes sin duplicar', () => {
    expect(
      note.content.startsWith('> [!summary]- Resumen de Claude\n> **Resumen**\n>\n> El usuario'),
    ).toBe(true)
    expect(note.content).toContain(
      '> [!note]- 📎 app.py\n> from flask import Flask\n>\n> app = Flask(__name__)',
    )
    expect(note.content).toContain('📎 captura.png')
    expect(note.content.match(/example\.com\/flask-cors/g)).toHaveLength(1)
  })

  it('omite razonamiento, resultados de herramientas y bloques internos', () => {
    expect(note.content).not.toMatch(/thinking|tool_result|token_budget/)
  })

  it('pone título a las conversaciones sin nombre a partir del primer mensaje', () => {
    expect(conversationToNote(branchedConversation())!.title).toBe('Pregunta original')
  })

  it('marca imágenes sin contenido', () => {
    expect(conversationToNote(legacyConversation())!.content).toContain('**Tú:**\n\n*[imagen]*')
  })
})

describe('parseClaudeConversations', () => {
  it('convierte las conversaciones válidas y avisa de vacías e inválidas', () => {
    const result = parseClaudeConversations([...claudeConversationsJson(), { foo: 1 }, null])
    expect(result.notes.map((n) => n.sourceId)).toEqual([
      'conv-lineal',
      'conv-ramas',
      'conv-antigua',
    ])
    expect(result.warnings).toEqual([
      '2 conversaciones con formato desconocido ignoradas.',
      '1 conversación vacía omitida.',
    ])
  })

  it('no revienta si el JSON no es una lista', () => {
    expect(parseClaudeConversations({}).notes).toEqual([])
    expect(parseClaudeConversations({}).warnings).toHaveLength(1)
  })
})
