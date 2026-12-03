import { basenameWithoutExt, sanitizeFileName } from '../../../lib/filename'
import { splitFrontmatter } from '../../../lib/frontmatter'
import { stableHash } from '../../../lib/hash'
import type { Note } from '../../../types/note'
import type { ParseResult } from '../types'
import { CLAUDE_CHATS_FOLDER } from './conversations'
import type { ClaudeMemories, ClaudeProject } from './types'

export const CLAUDE_MEMORY_FOLDER = `${CLAUDE_CHATS_FOLDER}/Memoria`
export const CLAUDE_PROJECTS_FOLDER = `${CLAUDE_CHATS_FOLDER}/Proyectos`

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function baseNote(
  fields: Pick<Note, 'id' | 'title' | 'path' | 'kind' | 'created' | 'updated' | 'content'> &
    Partial<Note>,
): Note {
  return { group: 'AI Chats', source: 'claude', tags: [], links: [], ...fields }
}

/** Bloque de código con una valla más larga que cualquier ``` del contenido. */
function fenced(content: string, lang: string): string {
  const longest = Math.max(2, ...[...content.matchAll(/`+/g)].map((m) => m[0].length))
  const fence = '`'.repeat(longest + 1)
  return `${fence}${lang}\n${content.replace(/\n$/, '')}\n${fence}`
}

const PROSE_EXTENSIONS = new Set(['md', 'markdown', 'txt', ''])

function extensionOf(filename: string): string {
  const m = /\.([a-z0-9]{1,8})$/i.exec(filename)
  return m ? m[1].toLowerCase() : ''
}

/* ---------------------------------- Proyectos ---------------------------------- */

function isProject(v: unknown): v is ClaudeProject {
  return isObject(v) && typeof v.uuid === 'string' && typeof v.name === 'string'
}

export const claudeProjectId = (uuid: string) => stableHash(`claude:project:${uuid}`)

/**
 * Un proyecto se convierte en una nota índice (descripción, instrucciones,
 * memoria del proyecto y enlaces a sus documentos) más una nota por documento.
 * Los proyectos de ejemplo que crea Claude (is_starter_project) se omiten.
 */
export function projectToNotes(project: ClaudeProject, projectMemory?: string): Note[] {
  const name = sanitizeFileName(project.name, 'Proyecto sin nombre')
  const folder = `${CLAUDE_PROJECTS_FOLDER}/${name}`
  const created = str(project.created_at)
  const updated = str(project.updated_at) || created

  const docs: Note[] = (Array.isArray(project.docs) ? project.docs : [])
    .filter((d) => isObject(d) && typeof d.content === 'string')
    .map((doc) => {
      const filename = str(doc.filename) || 'Documento'
      const ext = extensionOf(filename)
      const title = filename
      const body = PROSE_EXTENSIONS.has(ext) ? doc.content : fenced(doc.content, ext)
      return baseNote({
        id: stableHash(`claude:project-doc:${project.uuid}:${str(doc.uuid) || filename}`),
        title,
        path: `${folder}/${sanitizeFileName(filename, 'Documento')}.md`,
        kind: 'document',
        sourceId: str(doc.uuid) || undefined,
        created: str(doc.created_at) || created,
        updated: str(doc.created_at) || updated,
        content: `${body.trimEnd()}\n`,
      })
    })

  const sections: string[] = []
  if (str(project.description).trim()) sections.push(str(project.description).trim())
  if (str(project.prompt_template).trim()) {
    sections.push(`## Instrucciones del proyecto\n\n${str(project.prompt_template).trim()}`)
  }
  if (projectMemory?.trim()) sections.push(`## Memoria del proyecto\n\n${projectMemory.trim()}`)
  if (docs.length) {
    sections.push(
      // Ruta completa + alias: dos proyectos pueden tener documentos con el mismo nombre.
      `## Documentos\n\n${docs.map((d) => `- [[${d.path.replace(/\.md$/, '')}|${basenameWithoutExt(d.path)}]]`).join('\n')}`,
    )
  }

  const index = baseNote({
    id: claudeProjectId(project.uuid),
    title: project.name.trim() || 'Proyecto sin nombre',
    path: `${folder}/${name}.md`,
    kind: 'project',
    sourceId: project.uuid,
    created,
    updated,
    links: docs.map((d) => d.id),
    content: `${sections.join('\n\n') || '*Proyecto sin descripción.*'}\n`,
  })
  return [index, ...docs]
}

/* ---------------------------------- Memorias ----------------------------------- */

/**
 * Memoria de Claude: la memoria global (texto), las memorias por proyecto
 * (van dentro de la nota de su proyecto si el proyecto está en la
 * exportación) y los ficheros de memoria (.md con carpetas, se respetan).
 */
export function memoriesToNotes(
  memories: ClaudeMemories,
  projectNames: ReadonlyMap<string, string>,
): ParseResult {
  const notes: Note[] = []
  const files = (Array.isArray(memories.memory_files) ? memories.memory_files : []).filter(
    (f) => isObject(f) && typeof f.path === 'string' && typeof f.content === 'string',
  )
  const latest =
    files
      .map((f) => str(f.updated_at))
      .toSorted()
      .at(-1) ?? new Date().toISOString()

  const global = str(memories.conversations_memory).trim()
  if (global) {
    notes.push(
      baseNote({
        id: stableHash('claude:memory:global'),
        title: 'Memoria de Claude',
        path: `${CLAUDE_MEMORY_FOLDER}/Memoria de Claude.md`,
        kind: 'memory',
        created: latest,
        updated: latest,
        content: `${global}\n`,
      }),
    )
  }

  // Memorias de proyectos que no vienen en la exportación de proyectos.
  for (const [projectId, text] of Object.entries(memories.project_memories ?? {})) {
    if (projectNames.has(projectId) || !str(text).trim()) continue
    notes.push(
      baseNote({
        id: stableHash(`claude:project-memory:${projectId}`),
        title: `Memoria de proyecto ${projectId.slice(0, 8)}`,
        path: `${CLAUDE_MEMORY_FOLDER}/Memoria de proyecto ${projectId.slice(0, 8)}.md`,
        kind: 'memory',
        created: latest,
        updated: latest,
        content: `${str(text).trim()}\n`,
      }),
    )
  }

  for (const file of files) {
    // Rutas reales: "/memories/areas/x.md", "/memories/projects/<uuid proyecto>/index.md"…
    const segments = file.path.split('/').filter(Boolean)
    if (segments[0]?.toLowerCase() === 'memories') segments.shift()
    const fileName = segments.pop() ?? 'memoria.md'
    const { data, body } = splitFrontmatter(file.content)
    // Ficheros con solo frontmatter (índices vacíos): no aportan nada como nota.
    if (!body.trim()) continue
    const title = str(data.name) || basenameWithoutExt(fileName)
    const description = str(data.description)
    const dir = segments.map((s) => sanitizeFileName(projectNames.get(s) ?? s, 'carpeta')).join('/')
    const updated = str(file.updated_at) || latest
    notes.push(
      baseNote({
        id: stableHash(`claude:memory-file:${file.path}`),
        title,
        path: `${CLAUDE_MEMORY_FOLDER}/${dir ? `${dir}/` : ''}${sanitizeFileName(basenameWithoutExt(fileName), 'memoria')}.md`,
        kind: 'memory',
        sourceId: file.path,
        created: updated,
        updated,
        summary: description || undefined,
        content: `${body.trimEnd()}\n`,
      }),
    )
  }
  return { notes, warnings: [] }
}

/** Lee todos los proyectos y las memorias a la vez (la memoria de proyecto va dentro del proyecto). */
export function parseClaudeProjectsAndMemories(
  projectsJson: unknown[],
  memoriesJson: unknown[],
): ParseResult {
  const warnings: string[] = []
  const projects = projectsJson.filter(isProject)
  if (projects.length < projectsJson.length) {
    warnings.push('Algún proyecto con formato desconocido se ha ignorado.')
  }
  const memories = memoriesJson.filter(isObject) as ClaudeMemories[]
  const projectMemories = new Map<string, string>()
  for (const m of memories) {
    for (const [id, text] of Object.entries(m.project_memories ?? {})) {
      if (typeof text === 'string') projectMemories.set(id, text)
    }
  }

  const notes: Note[] = []
  const projectNames = new Map<string, string>()
  for (const p of projects) {
    if (p.is_starter_project) continue
    projectNames.set(p.uuid, p.name)
    notes.push(...projectToNotes(p, projectMemories.get(p.uuid)))
  }
  for (const m of memories) {
    const r = memoriesToNotes(m, projectNames)
    notes.push(...r.notes)
    warnings.push(...r.warnings)
  }
  return { notes, warnings }
}
