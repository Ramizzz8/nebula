/**
 * Modelo de datos central (sección 4 del plan).
 * Una nota es la unidad de todo: importador, vault, buscador, galaxia y chat
 * trabajan con este tipo y no con los formatos originales de cada proveedor.
 */

export type NoteSource = 'claude' | 'chatgpt' | 'manual' | 'vault'

/** Qué representa la nota dentro de su fuente. */
export type NoteKind = 'conversation' | 'memory' | 'project' | 'document' | 'note'

export type Note = {
  /** Hash estable (p. ej. del id de conversación original), no cambia al reimportar. */
  id: string
  title: string
  /** Ruta dentro del vault, p. ej. "AI Chats/Claude/2026-11-05 Configurar CORS.md". */
  path: string
  /** Carpeta de primer nivel: se convierte en una constelación de la galaxia. */
  group: string
  source: NoteSource
  kind: NoteKind
  /** Id original en la fuente (uuid de conversación, ruta de memoria…). */
  sourceId?: string
  /** Fechas en ISO 8601. */
  created: string
  updated: string
  tags: string[]
  /** Resumen generado por IA (opcional: la app funciona sin IA). */
  summary?: string
  /** Ids de las notas enlazadas con [[...]]. */
  links: string[]
  /** Markdown completo, sin el frontmatter. */
  content: string
  /** Enriquecimiento con IA: con qué y sobre qué contenido (para no repetir). */
  enrichment?: Enrichment
  /** Enlaces sugeridos por la IA pendientes de revisar (ids). No se escriben sin confirmación. */
  suggestedLinks?: string[]
  /** Sugerencias rechazadas: no se vuelven a proponer. */
  rejectedLinks?: string[]
}

export type Enrichment = {
  model: string
  /** Cuándo se generaron resumen y etiquetas. */
  at: string
  /** Hash del contenido enriquecido: si cambia, se vuelve a enriquecer. */
  contentHash: string
  /** Cuándo se buscaron enlaces sugeridos. */
  linksAt?: string
  /** Etiquetas que puso la IA (al rehacer, se sustituyen; las del usuario se quedan). */
  tags?: string[]
}

export type GraphNode = { id: string; title: string; group: string; size: number }
export type GraphLink = { source: string; target: string }
export type GraphGroup = { name: string; count: number; color: string }

export type GraphData = {
  nodes: GraphNode[]
  links: GraphLink[]
  groups: GraphGroup[]
}
