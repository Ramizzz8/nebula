/**
 * Exportación de ChatGPT SINTÉTICA para tests. Reproduce la estructura real
 * (docs/formatos/chatgpt.md) y sus casos raros, sin ningún contenido real.
 */
import type { ChatGptConversation } from '../../features/import/chatgpt/conversations'

type Msg = NonNullable<ChatGptConversation['mapping'][string]['message']>

const T0 = 1_764_000_000 // 2025-11-24, en segundos Unix

const text = (role: 'user' | 'assistant', parts: unknown[], t: number, metadata = {}): Msg => ({
  author: { role },
  create_time: T0 + t,
  content: { content_type: 'text', parts },
  metadata,
})

/** Monta un `mapping` a partir de [id, padre, mensaje]. La raíz no tiene mensaje. */
function mapping(nodes: [string, string | null, Msg | null][]): ChatGptConversation['mapping'] {
  return Object.fromEntries(nodes.map(([id, parent, message]) => [id, { id, parent, message }]))
}

/** Conversación con citas, entidades, razonamiento, imagen, voz y adjunto. */
export function gptLinear(): ChatGptConversation {
  return {
    conversation_id: 'conv-gpt-1',
    id: 'conv-gpt-1',
    title: 'Receta de pan: masa madre',
    create_time: T0,
    update_time: T0 + 500,
    current_node: 'n6',
    mapping: mapping([
      ['root', null, null],
      [
        'n1',
        'root',
        {
          author: { role: 'user' },
          create_time: T0 + 10,
          content: {
            content_type: 'multimodal_text',
            parts: [
              { content_type: 'image_asset_pointer', asset_pointer: 'sediment://file_x' },
              '¿Qué le pasa a mi masa?',
            ],
          },
          metadata: {
            attachments: [
              { id: 'file_x', name: 'foto.jpg', width: 100, height: 100 },
              { id: 'file_y', name: 'receta.pdf', size: 10 },
            ],
          },
        },
      ],
      [
        'n2',
        'n1',
        {
          author: { role: 'assistant' },
          create_time: T0 + 20,
          content: { content_type: 'thoughts', parts: undefined },
        },
      ],
      [
        'n3',
        'n2',
        text(
          'assistant',
          [
            'Parece que le falta fuerza a la entity["concept","masa madre","fermento"]. Hay que alimentarlaciteturn0search1 cada día. Viejo 【3†source】estilo.',
          ],
          30,
          {
            content_references: [
              {
                type: 'grouped_webpages',
                items: [{ url: 'https://pan.example/guia', title: 'Guía' }],
              },
              { type: 'sources_footnote', sources: [{ url: 'https://pan.example/guia' }] },
              { type: 'hidden' },
            ],
          },
        ),
      ],
      [
        'n4',
        'n3',
        {
          author: { role: 'user' },
          create_time: T0 + 40,
          content: {
            content_type: 'multimodal_text',
            parts: [
              { content_type: 'audio_transcription', text: 'Vale, gracias', direction: 'in' },
              { content_type: 'audio_asset_pointer', asset_pointer: 'sediment://audio' },
            ],
          },
        },
      ],
      [
        'n5',
        'n4',
        {
          author: { role: 'assistant' },
          create_time: T0 + 50,
          content: { content_type: 'reasoning_recap', parts: undefined },
        },
      ],
      ['n6', 'n5', text('assistant', ['De nada. Mira urleste enlaceturn0.'], 60)],
    ]),
  }
}

/** Conversación con una rama editada: current_node apunta a la rama nueva. */
export function gptBranched(): ChatGptConversation {
  return {
    conversation_id: 'conv-gpt-2',
    title: null,
    create_time: T0 + 1000,
    update_time: T0 + 1100,
    current_node: 'b2',
    mapping: mapping([
      ['root', null, null],
      ['a1', 'root', text('user', ['Pregunta original'], 1000)],
      ['a2', 'a1', text('assistant', ['Respuesta original'], 1010)],
      ['b1', 'root', text('user', ['Pregunta editada\ncon dos líneas'], 1020)],
      ['b2', 'b1', text('assistant', ['Respuesta buena'], 1030)],
    ]),
  }
}

/** Solo nodos sin texto visible. */
export function gptEmpty(): ChatGptConversation {
  return {
    conversation_id: 'conv-gpt-3',
    title: 'Vacía',
    create_time: T0 + 2000,
    update_time: T0 + 2000,
    current_node: 'e1',
    mapping: mapping([
      ['root', null, null],
      ['e1', 'root', text('user', [''], 2000)],
    ]),
  }
}
