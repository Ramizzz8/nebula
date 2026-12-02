import { isoDate, sanitizeFileName } from '../../../lib/filename'
import { stableHash } from '../../../lib/hash'
import { plural } from '../../../lib/plural'
import type { Note } from '../../../types/note'
import type { ParseResult } from '../types'
import {
  ROOT_MESSAGE_UUID,
  type ClaudeContentBlock,
  type ClaudeConversation,
  type ClaudeMessage,
} from './types'

export const CLAUDE_CHATS_FOLDER = 'AI Chats/Claude'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Comprueba la forma mínima que necesitamos; lo demás se lee con cuidado. */
function isConversation(v: unknown): v is ClaudeConversation {
  return (
    isObject(v) &&
    typeof v.uuid === 'string' &&
    typeof v.created_at === 'string' &&
    Array.isArray(v.chat_messages)
  )
}

function isMessage(v: unknown): v is ClaudeMessage {
  return isObject(v) && typeof v.uuid === 'string' && Array.isArray(v.content)
}

/**
 * Los mensajes forman un árbol (editar o regenerar crea ramas) y la
 * exportación no marca cuál es la rama activa. Criterio: la rama que acaba
 * en el mensaje más reciente, que es la que el usuario vio por última vez.
 * Conversaciones antiguas sin árbol (todos los padres a null): orden del array.
 */
export function selectMainBranch(messages: ClaudeMessage[]): ClaudeMessage[] {
  if (messages.length === 0) return []
  if (messages.every((m) => m.parent_message_uuid == null)) return messages

  const byId = new Map(messages.map((m) => [m.uuid, m]))
  const hasChildren = new Set(
    messages.map((m) => m.parent_message_uuid).filter((p): p is string => !!p),
  )
  const leaves = messages.filter((m) => !hasChildren.has(m.uuid))
  let leaf = leaves[0] ?? messages[messages.length - 1]
  // >= para que, a igualdad de fecha, gane el último del array.
  for (const m of leaves) if (str(m.created_at) >= str(leaf.created_at)) leaf = m

  const branch: ClaudeMessage[] = []
  const seen = new Set<string>()
  let current: ClaudeMessage | undefined = leaf
  while (current && !seen.has(current.uuid)) {
    branch.push(current)
    seen.add(current.uuid)
    const parent: string | null | undefined = current.parent_message_uuid
    current = parent && parent !== ROOT_MESSAGE_UUID ? byId.get(parent) : undefined
  }
  return branch.toReversed()
}

/** "bash_tool ×3, web_search" a partir de una lista de nombres. */
function summarizeTools(names: string[]): string {
  const counts = new Map<string, number>()
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1)
  return [...counts].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ')
}

/** Convierte texto a una cita/callout de Obsidian (cada línea con "> "). */
function quote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')
}

/**
 * Markdown de un mensaje a partir de sus bloques `content` (nunca de `text`,
 * que trae marcadores de "bloque no soportado" y el razonamiento interno).
 * - text: tal cual, más una lista de fuentes si cita webs.
 * - tool_use: se agrupan en una línea "🔧 Herramientas: …".
 * - thinking, tool_result, injected_prompt_block, token_budget: se omiten.
 * - image / document: marcador, porque la exportación no trae el fichero.
 */
export function messageToMarkdown(message: ClaudeMessage): string {
  const parts: string[] = []
  let pendingTools: string[] = []
  const sources = new Set<string>()

  const flushTools = () => {
    if (pendingTools.length) parts.push(`> 🔧 Herramientas: ${summarizeTools(pendingTools)}`)
    pendingTools = []
  }

  for (const block of message.content as ClaudeContentBlock[]) {
    if (!isObject(block)) continue
    switch (block.type) {
      case 'text': {
        const text = str(block.text).trim()
        if (text) {
          flushTools()
          parts.push(text)
        }
        for (const c of Array.isArray(block.citations) ? block.citations : []) {
          const url = str(c?.details?.url)
          if (/^https?:\/\//i.test(url)) sources.add(url)
        }
        break
      }
      case 'tool_use':
        pendingTools.push(str(block.name) || 'herramienta')
        break
      case 'image':
        flushTools()
        parts.push('*[imagen]*')
        break
      case 'document':
        flushTools()
        parts.push('*[documento]*')
        break
      default:
        // thinking, tool_result, injected_prompt_block, token_budget y tipos nuevos.
        break
    }
  }
  flushTools()

  for (const a of Array.isArray(message.attachments) ? message.attachments : []) {
    const name = str(a?.file_name) || 'adjunto'
    const body = str(a?.extracted_content).trim()
    parts.push(body ? `> [!note]- 📎 ${name}\n${quote(body)}` : `📎 ${name}`)
  }
  const files = (Array.isArray(message.files) ? message.files : [])
    .map((f) => str(f?.file_name))
    .filter(Boolean)
  if (files.length) parts.push(files.map((f) => `📎 ${f}`).join('\n'))

  if (sources.size) {
    parts.push(['**Fuentes:**', ...[...sources].map((u) => `- <${u}>`)].join('\n'))
  }
  return parts.join('\n\n')
}

function firstLine(text: string, max = 60): string {
  const line = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const clean = line.replace(/[#*_`>]/g, '').trim()
  return clean.length > max ? `${clean.slice(0, max).replace(/\s+\S*$/, '')}…` : clean
}

export function claudeConversationId(uuid: string): string {
  return stableHash(`claude:conversation:${uuid}`)
}

/** Convierte una conversación en nota. Devuelve null si no tiene contenido. */
export function conversationToNote(conv: ClaudeConversation): Note | null {
  const messages = selectMainBranch(conv.chat_messages.filter(isMessage))
  const blocks: string[] = []
  let firstHumanText = ''
  for (const m of messages) {
    const body = messageToMarkdown(m)
    if (!body) continue
    const isHuman = m.sender === 'human'
    if (isHuman && !firstHumanText) firstHumanText = body
    blocks.push(`**${isHuman ? 'Tú' : 'Claude'}:**\n\n${body}`)
  }
  if (blocks.length === 0) return null

  const title = str(conv.name).trim() || firstLine(firstHumanText) || 'Sin título'
  const summary = str(conv.summary).trim()
  const header = summary ? [`> [!summary]- Resumen de Claude\n${quote(summary)}`] : []
  const created = conv.created_at
  const updated = str(conv.updated_at) || created

  return {
    id: claudeConversationId(conv.uuid),
    title,
    path: `${CLAUDE_CHATS_FOLDER}/${isoDate(created)} ${sanitizeFileName(title)}.md`,
    group: 'AI Chats',
    source: 'claude',
    kind: 'conversation',
    sourceId: conv.uuid,
    created,
    updated,
    tags: [],
    links: [],
    content: [...header, ...blocks].join('\n\n') + '\n',
  }
}

/** Lee el `conversations.json` de una exportación de Claude. */
export function parseClaudeConversations(json: unknown): ParseResult {
  if (!Array.isArray(json)) {
    return {
      notes: [],
      warnings: ['conversations.json no tiene el formato esperado (no es una lista).'],
    }
  }
  const notes: Note[] = []
  let invalid = 0
  let empty = 0
  for (const item of json) {
    if (!isConversation(item)) {
      invalid++
      continue
    }
    const note = conversationToNote(item)
    if (note) notes.push(note)
    else empty++
  }
  const warnings: string[] = []
  if (invalid)
    warnings.push(
      `${plural(invalid, 'conversación con formato desconocido ignorada', 'conversaciones con formato desconocido ignoradas')}.`,
    )
  if (empty)
    warnings.push(
      `${plural(empty, 'conversación vacía omitida', 'conversaciones vacías omitidas')}.`,
    )
  return { notes, warnings }
}
