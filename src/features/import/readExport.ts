import JSZip from 'jszip'
import { plural } from '../../lib/plural'
import type { Note } from '../../types/note'
import { parseClaudeConversations } from './claude/conversations'
import { parseClaudeProjectsAndMemories } from './claude/memoriesProjects'
import { isChatGptConversation, parseChatGptConversations } from './chatgpt/conversations'

/** Lo que se ha reconocido en un fichero subido, para enseñárselo al usuario. */
export type DetectedFile = {
  fileName: string
  /** Descripción legible: "Conversaciones de Claude", "No reconocido"… */
  label: string
  recognized: boolean
}

export type ReadExportResult = {
  notes: Note[]
  warnings: string[]
  files: DetectedFile[]
}

/** Contenido JSON relevante encontrado en todos los ficheros. */
type Collected = {
  claudeConversations: unknown[]
  claudeProjects: unknown[]
  claudeMemories: unknown[]
  chatgptConversations: unknown[]
}

// Se reconoce por las rutas internas, no por el nombre del ZIP (el usuario puede renombrarlo).
// Se admite una carpeta contenedora por si el ZIP se ha vuelto a comprimir.
const CONVERSATIONS = /(^|\/)conversations(-\d+)?\.json$/i
const PROJECT = /(^|\/)projects\/[^/]+\.json$/i
const MEMORY = /(^|\/)memories\/[^/]+\.json$/i
// Partes de la exportación de Claude que no usamos. light_metadata (datos de
// cuenta) ni siquiera se descomprime.
const IGNORED_CLAUDE = [
  { re: /(^|\/)(users|login_history)\.json$/i, label: 'Datos de cuenta de Claude (no se leen)' },
  {
    re: /(^|\/)artifacts\/[^/]+\/artifact\.json$/i,
    label: 'Artefactos de Claude (aún no se importan)',
  },
  { re: /(^|\/)claude_code_cloud\//i, label: 'Rutinas de Claude Code (no se importan)' },
  // ChatGPT: user.json y user_settings.json son datos de cuenta y no se leen.
  { re: /(^|\/)user(_settings)?\.json$/i, label: 'Datos de cuenta de ChatGPT (no se leen)' },
]

const isClaudeConversationList = (v: unknown) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every((c) => typeof c === 'object' && c !== null && 'chat_messages' in c)

const isChatGptConversationList = (v: unknown) =>
  Array.isArray(v) && v.length > 0 && v.every(isChatGptConversation)

/** Clasifica una lista de conversaciones y la guarda; devuelve el proveedor o null. */
function collectConversations(json: unknown, out: Collected): 'claude' | 'chatgpt' | null {
  if (isClaudeConversationList(json)) {
    out.claudeConversations.push(...(json as unknown[]))
    return 'claude'
  }
  if (isChatGptConversationList(json)) {
    out.chatgptConversations.push(...(json as unknown[]))
    return 'chatgpt'
  }
  return null
}

const conversationsLabel = (provider: 'claude' | 'chatgpt', n: number) =>
  `Conversaciones de ${provider === 'claude' ? 'Claude' : 'ChatGPT'} (${plural(n, 'conversación', 'conversaciones')})`

async function readJson(zip: JSZip, path: string): Promise<unknown> {
  const text = await zip.file(path)!.async('string')
  return JSON.parse(text)
}

async function collectFromZip(file: File, out: Collected): Promise<DetectedFile> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    return { fileName: file.name, label: 'No es un ZIP válido', recognized: false }
  }
  const paths = Object.keys(zip.files).filter((p) => !zip.files[p].dir)
  const labels: string[] = []

  // ChatGPT reparte las conversaciones en conversations-000.json, -001…: se suman.
  const counts = { claude: 0, chatgpt: 0 }
  let unsupported = false
  for (const path of paths.filter((p) => CONVERSATIONS.test(p))) {
    const json = await readJson(zip, path).catch(() => undefined)
    const provider = collectConversations(json, out)
    if (provider) counts[provider] += (json as unknown[]).length
    else if (!(Array.isArray(json) && json.length === 0)) unsupported = true
  }
  if (counts.claude) labels.push(conversationsLabel('claude', counts.claude))
  if (counts.chatgpt) labels.push(conversationsLabel('chatgpt', counts.chatgpt))
  if (unsupported) labels.push('conversaciones en un formato aún no soportado')
  const projects = paths.filter((p) => PROJECT.test(p))
  for (const path of projects) {
    const json = await readJson(zip, path).catch(() => undefined)
    if (json !== undefined) out.claudeProjects.push(json)
  }
  if (projects.length) labels.push(`Proyectos de Claude (${projects.length})`)
  const memories = paths.filter((p) => MEMORY.test(p))
  for (const path of memories) {
    const json = await readJson(zip, path).catch(() => undefined)
    if (json !== undefined) out.claudeMemories.push(json)
  }
  if (memories.length) labels.push('Memoria de Claude')

  if (labels.length) {
    return { fileName: file.name, label: labels.join(' · '), recognized: true }
  }
  const ignored = IGNORED_CLAUDE.find(({ re }) => paths.some((p) => re.test(p)))
  return {
    fileName: file.name,
    label: ignored?.label ?? 'No se ha reconocido ninguna exportación',
    recognized: false,
  }
}

async function collectFromJson(file: File, out: Collected): Promise<DetectedFile> {
  try {
    const json: unknown = JSON.parse(await file.text())
    const provider = collectConversations(json, out)
    if (provider) {
      return {
        fileName: file.name,
        label: conversationsLabel(provider, (json as unknown[]).length),
        recognized: true,
      }
    }
  } catch {
    // cae al caso "no reconocido"
  }
  return { fileName: file.name, label: 'JSON no reconocido', recognized: false }
}

/**
 * Lee uno o varios ficheros de exportación (ZIP o conversations.json suelto)
 * y devuelve las notas candidatas. Todo ocurre en el navegador: los ficheros
 * no salen del ordenador.
 */
export async function readExportFiles(files: File[]): Promise<ReadExportResult> {
  const collected: Collected = {
    claudeConversations: [],
    claudeProjects: [],
    claudeMemories: [],
    chatgptConversations: [],
  }
  const detected: DetectedFile[] = []
  for (const file of files) {
    detected.push(
      /\.json$/i.test(file.name)
        ? await collectFromJson(file, collected)
        : await collectFromZip(file, collected),
    )
  }

  const conv = parseClaudeConversations(collected.claudeConversations)
  const extra = parseClaudeProjectsAndMemories(collected.claudeProjects, collected.claudeMemories)
  const gpt = parseChatGptConversations(collected.chatgptConversations)
  return {
    notes: dedupeById([...conv.notes, ...extra.notes, ...gpt.notes]),
    warnings: [
      ...(collected.claudeConversations.length ? conv.warnings : []),
      ...extra.warnings,
      ...gpt.warnings,
    ],
    files: detected,
  }
}

/** Si la misma nota llega dos veces (p. ej. dos exportaciones), gana la más reciente. */
export function dedupeById(notes: Note[]): Note[] {
  const byId = new Map<string, Note>()
  for (const n of notes) {
    const prev = byId.get(n.id)
    if (!prev || n.updated >= prev.updated) byId.set(n.id, n)
  }
  return [...byId.values()]
}
