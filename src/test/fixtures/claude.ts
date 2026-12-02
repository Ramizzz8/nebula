/**
 * Exportación de Claude SINTÉTICA para tests. Reproduce la estructura real
 * (docs/formatos/claude.md) y sus casos raros, sin ningún contenido real.
 */
import type {
  ClaudeConversation,
  ClaudeMemories,
  ClaudeMessage,
  ClaudeProject,
} from '../../features/import/claude/types'

const ROOT = '00000000-0000-4000-8000-000000000000'

let counter = 0
const uuid = (prefix: string) => `${prefix}-${String(++counter).padStart(4, '0')}`

export function msg(
  sender: 'human' | 'assistant',
  content: ClaudeMessage['content'],
  parent: string | null,
  created_at: string,
  extra: Partial<ClaudeMessage> = {},
): ClaudeMessage {
  return { uuid: uuid('msg'), sender, created_at, content, parent_message_uuid: parent, ...extra }
}

export const text = (t: string, urls: string[] = []) => ({
  type: 'text',
  text: t,
  citations: urls.map((url) => ({ details: { type: 'web_search_citation', url } })),
})

/** Conversación lineal con herramientas, razonamiento, adjunto y citas. */
export function linearConversation(): ClaudeConversation {
  const m1 = msg(
    'human',
    [text('¿Cómo configuro CORS en Flask?')],
    ROOT,
    '2026-11-05T10:00:00.000000+00:00',
    {
      attachments: [
        {
          file_name: 'app.py',
          file_type: 'text/x-python',
          extracted_content: 'from flask import Flask\n\napp = Flask(__name__)',
        },
      ],
      files: [{ file_name: 'captura.png' }],
    },
  )
  const m2 = msg(
    'assistant',
    [
      { type: 'thinking', text: undefined, name: undefined },
      { type: 'tool_use', name: 'web_search' },
      { type: 'tool_result', name: 'web_search' },
      { type: 'tool_use', name: 'web_search' },
      text('Usa **flask-cors**:\n\n```python\nfrom flask_cors import CORS\nCORS(app)\n```', [
        'https://example.com/flask-cors',
        'https://example.com/flask-cors',
      ]),
      { type: 'tool_use', name: 'bash_tool' },
      { type: 'token_budget' },
    ],
    m1.uuid,
    '2026-11-05T10:00:30.000000+00:00',
  )
  return {
    uuid: 'conv-lineal',
    name: 'Configurar CORS en Flask',
    summary: '**Resumen**\n\nEl usuario pregunta por CORS.',
    created_at: '2026-11-05T10:00:00.000000+00:00',
    updated_at: '2026-11-05T10:05:00.000000+00:00',
    chat_messages: [m1, m2],
  }
}

/** Conversación con una edición del usuario (dos ramas). Gana la más reciente. */
export function branchedConversation(): ClaudeConversation {
  const a = msg('human', [text('Pregunta original')], ROOT, '2026-01-01T09:00:00Z')
  const b = msg('assistant', [text('Respuesta original')], a.uuid, '2026-01-01T09:00:10Z')
  const c = msg('human', [text('Seguimiento descartado')], b.uuid, '2026-01-01T09:01:00Z')
  const d = msg('assistant', [text('Respuesta descartada')], c.uuid, '2026-01-01T09:01:10Z')
  const c2 = msg('human', [text('Seguimiento editado')], b.uuid, '2026-01-01T09:02:00Z')
  const d2 = msg('assistant', [text('Respuesta buena')], c2.uuid, '2026-01-01T09:02:10Z')
  return {
    uuid: 'conv-ramas',
    name: '',
    summary: '',
    created_at: '2026-01-01T09:00:00Z',
    updated_at: '2026-01-01T09:02:10Z',
    chat_messages: [a, b, c, d, c2, d2],
  }
}

/** Formato antiguo: todos los padres a null; vale el orden del array. */
export function legacyConversation(): ClaudeConversation {
  return {
    uuid: 'conv-antigua',
    name: 'Conversación antigua',
    created_at: '2024-03-01T12:00:00Z',
    updated_at: '2024-03-01T12:10:00Z',
    chat_messages: [
      msg('human', [text('Hola')], null, '2024-03-01T12:00:00Z'),
      msg('assistant', [text('¡Hola! ¿En qué te ayudo?')], null, '2024-03-01T12:00:05Z'),
      msg('human', [{ type: 'image' }], null, '2024-03-01T12:01:00Z'),
    ],
  }
}

export function emptyConversation(): ClaudeConversation {
  return {
    uuid: 'conv-vacia',
    name: 'Vacía',
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
    chat_messages: [],
  }
}

export function claudeConversationsJson(): ClaudeConversation[] {
  return [linearConversation(), branchedConversation(), legacyConversation(), emptyConversation()]
}

export function claudeProject(): ClaudeProject {
  return {
    uuid: 'proj-1',
    name: 'Tienda online',
    description: 'Proyecto de ejemplo',
    is_starter_project: false,
    prompt_template: 'Responde siempre con ejemplos en TypeScript.',
    created_at: '2026-06-01T10:00:00Z',
    updated_at: '2026-06-10T10:00:00Z',
    docs: [
      {
        uuid: 'doc-1',
        filename: 'esquema.sql',
        content: 'CREATE TABLE productos (id INT);',
        created_at: '2026-06-02T10:00:00Z',
      },
      {
        uuid: 'doc-2',
        filename: 'Notas de diseño',
        content: '# Diseño\n\nColores oscuros.',
        created_at: '2026-06-03T10:00:00Z',
      },
    ],
  }
}

export function claudeStarterProject(): ClaudeProject {
  return {
    uuid: 'proj-starter',
    name: 'Cómo usar Claude',
    is_starter_project: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    docs: [
      {
        uuid: 'doc-s',
        filename: 'guia.md',
        content: 'Guía genérica',
        created_at: '2026-01-01T00:00:00Z',
      },
    ],
  }
}

export function claudeMemories(): ClaudeMemories {
  return {
    conversations_memory: '**Trabajo**\n\nEl usuario desarrolla webs.',
    project_memories: { 'proj-1': 'En este proyecto se usa TypeScript.' },
    memory_files: [
      {
        path: 'perfil/usuario.md',
        content: '---\nname: usuario\n---\n\nPrefiere respuestas cortas.',
        updated_at: '2026-11-20T10:00:00Z',
      },
      {
        path: 'MEMORY.md',
        content: '- [Usuario](perfil/usuario.md)',
        updated_at: '2026-11-20T10:00:00Z',
      },
      {
        path: '/memories/projects/proj-1/decisiones.md',
        content: '---\nname: decisiones\n---\n\nUsar Stripe.',
        updated_at: '2026-11-21T10:00:00Z',
      },
      {
        path: '/memories/projects/proj-1/index.md',
        content: '---\nname: index\n---\n',
        updated_at: '2026-11-21T10:00:00Z',
      },
    ],
  }
}
