import { isoDate, sanitizeFileName } from '../../../lib/filename'
import { stableHash } from '../../../lib/hash'
import { plural } from '../../../lib/plural'
import type { Note } from '../../../types/note'
import { firstLine, isObject, sourcesBlock, str } from '../text'
import type { ParseResult } from '../types'

/**
 * Importador de conversaciones de ChatGPT. Formato documentado en
 * docs/formatos/chatgpt.md a partir de una exportación real (2026-12).
 */

export const CHATGPT_CHATS_FOLDER = 'AI Chats/ChatGPT'

type ChatGptMessage = {
  author?: { role?: string }
  create_time?: number | null
  content?: { content_type?: string; parts?: unknown[] }
  metadata?: Record<string, unknown>
}
type ChatGptNode = { id?: string; parent?: string | null; message?: ChatGptMessage | null }
export type ChatGptConversation = {
  conversation_id?: string
  id?: string
  title?: string | null
  create_time?: number | null
  update_time?: number | null
  current_node?: string | null
  mapping: Record<string, ChatGptNode>
}

export function isChatGptConversation(v: unknown): v is ChatGptConversation {
  return (
    isObject(v) &&
    isObject(v.mapping) &&
    (typeof v.conversation_id === 'string' || typeof v.id === 'string')
  )
}

/** Fechas Unix en segundos (con decimales) → ISO. */
function unixToIso(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? new Date(v * 1000).toISOString() : ''
}

/**
 * La rama visible es la que acaba en `current_node`: se sube por `parent`
 * hasta la raíz. Si falta, la hoja más reciente.
 */
export function selectChatGptBranch(conv: ChatGptConversation): ChatGptMessage[] {
  const nodes = conv.mapping
  let leafId = conv.current_node && nodes[conv.current_node] ? conv.current_node : undefined
  if (!leafId) {
    const parents = new Set(Object.values(nodes).map((n) => n.parent))
    let best = -Infinity
    for (const [id, n] of Object.entries(nodes)) {
      const t = n.message?.create_time ?? 0
      if (!parents.has(id) && t >= best) {
        best = t
        leafId = id
      }
    }
  }
  const branch: ChatGptMessage[] = []
  const seen = new Set<string>()
  let id = leafId
  while (id && nodes[id] && !seen.has(id)) {
    seen.add(id)
    const msg = nodes[id].message
    if (msg) branch.push(msg)
    id = nodes[id].parent ?? undefined
  }
  return branch.toReversed()
}

// ChatGPT incrusta citas y entidades en el texto con caracteres de uso privado:
//   U+E200 tipo U+E202 arg U+E202 arg… U+E201
// (algunos, como "map", sin argumentos) y marca el texto citado con
// U+E203 … U+E204 … U+E206. Lo que quede suelto se borra.
const MARKER = /([a-z_]+)(?:([^]*))?/g
const LEFTOVER_MARKS = /[-]/g
// Formato antiguo: 【3†source】
const OLD_CITE = /【[^】]*†[^】]*】/g

function markerText(type: string, args: string[]): string {
  if (type === 'entity' || type === 'entity_metadata' || type === 'product_entity') {
    // ["tipo", "Nombre visible", …]
    try {
      const v: unknown = JSON.parse(args[0])
      if (Array.isArray(v)) return str(v[1]) || str(v[0])
    } catch {
      return ''
    }
    return ''
  }
  // url: [texto visible, referencia]
  if (type === 'url') return args[0] ?? ''
  // cite, filecite, link, navlist, video, image_group, products, genui…: sin texto propio.
  return ''
}

/** Quita los marcadores internos de ChatGPT dejando el texto que se ve en la web. */
export function cleanChatGptText(text: string): string {
  return text
    .replace(MARKER, (_, type: string, rawArgs?: string) =>
      markerText(type, (rawArgs ?? '').split('')),
    )
    .replace(LEFTOVER_MARKS, '')
    .replace(OLD_CITE, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

/** URLs de las webs citadas (`content_references`). */
function sourceUrls(metadata: Record<string, unknown> | undefined): string[] {
  const urls = new Set<string>()
  const refs = metadata?.content_references
  for (const ref of Array.isArray(refs) ? refs : []) {
    if (!isObject(ref)) continue
    const lists = [ref.items, ref.sources].filter(Array.isArray) as unknown[][]
    const candidates = [ref, ...lists.flat()]
    for (const c of candidates) {
      const url = isObject(c) ? str(c.url) : ''
      if (/^https?:\/\//i.test(url)) urls.add(url)
    }
  }
  return [...urls]
}

/**
 * Markdown de un mensaje.
 * - text / multimodal_text: partes de texto limpias; imágenes como marcador;
 *   las notas de voz aportan su transcripción.
 * - thoughts, reasoning_recap (razonamiento interno) y otros tipos: se omiten.
 */
export function chatGptMessageToMarkdown(msg: ChatGptMessage): string {
  const type = msg.content?.content_type
  if (type !== 'text' && type !== 'multimodal_text') return ''
  const parts: string[] = []
  for (const p of msg.content?.parts ?? []) {
    if (typeof p === 'string') {
      const text = cleanChatGptText(p)
      if (text) parts.push(text)
    } else if (isObject(p)) {
      if (p.content_type === 'image_asset_pointer') parts.push('*[imagen]*')
      else if (p.content_type === 'audio_transcription') {
        const text = str(p.text).trim()
        if (text) parts.push(`🎙️ ${text}`)
      }
      // audio_asset_pointer, real_time_user_audio_video_asset_pointer: solo el fichero.
    }
  }
  const attachments = msg.metadata?.attachments
  // Las imágenes subidas (con width) ya salen como *[imagen]*; el resto, por nombre.
  // La exportación no trae el contenido de los adjuntos.
  const names = (Array.isArray(attachments) ? attachments : [])
    .filter((a) => isObject(a) && typeof a.width !== 'number')
    .map((a) => str((a as Record<string, unknown>).name))
    .filter(Boolean)
  if (names.length) parts.push(names.map((n) => `📎 ${n}`).join('\n'))
  if (parts.length === 0) return ''
  const sources = sourcesBlock(sourceUrls(msg.metadata))
  if (sources) parts.push(sources)
  return parts.join('\n\n')
}

export function chatGptConversationId(conversationId: string): string {
  return stableHash(`chatgpt:conversation:${conversationId}`)
}

export function chatGptConversationToNote(conv: ChatGptConversation): Note | null {
  const sourceId = str(conv.conversation_id) || str(conv.id)
  const blocks: string[] = []
  let firstUserText = ''
  let firstTime = ''
  let lastTime = ''
  for (const msg of selectChatGptBranch(conv)) {
    const role = msg.author?.role
    if (role !== 'user' && role !== 'assistant') continue
    const body = chatGptMessageToMarkdown(msg)
    if (!body) continue
    if (role === 'user' && !firstUserText) firstUserText = body
    const t = unixToIso(msg.create_time)
    if (t && !firstTime) firstTime = t
    if (t) lastTime = t
    blocks.push(`**${role === 'user' ? 'Tú' : 'ChatGPT'}:**\n\n${body}`)
  }
  if (blocks.length === 0) return null

  const created = unixToIso(conv.create_time) || firstTime || new Date(0).toISOString()
  const updated = unixToIso(conv.update_time) || lastTime || created
  const title = str(conv.title).trim() || firstLine(firstUserText) || 'Sin título'
  return {
    id: chatGptConversationId(sourceId),
    title,
    path: `${CHATGPT_CHATS_FOLDER}/${isoDate(created)} ${sanitizeFileName(title)}.md`,
    group: 'AI Chats',
    source: 'chatgpt',
    kind: 'conversation',
    sourceId,
    created,
    updated,
    tags: [],
    links: [],
    content: blocks.join('\n\n') + '\n',
  }
}

/** Lee las conversaciones de ChatGPT (de uno o varios `conversations-NNN.json`). */
export function parseChatGptConversations(json: unknown): ParseResult {
  if (!Array.isArray(json)) {
    return { notes: [], warnings: ['Las conversaciones de ChatGPT no tienen el formato esperado.'] }
  }
  const notes: Note[] = []
  let invalid = 0
  let empty = 0
  for (const item of json) {
    if (!isChatGptConversation(item)) {
      invalid++
      continue
    }
    const note = chatGptConversationToNote(item)
    if (note) notes.push(note)
    else empty++
  }
  const warnings: string[] = []
  if (invalid)
    warnings.push(
      `${plural(invalid, 'conversación de ChatGPT con formato desconocido ignorada', 'conversaciones de ChatGPT con formato desconocido ignoradas')}.`,
    )
  if (empty)
    warnings.push(
      `${plural(empty, 'conversación de ChatGPT vacía omitida', 'conversaciones de ChatGPT vacías omitidas')}.`,
    )
  return { notes, warnings }
}
