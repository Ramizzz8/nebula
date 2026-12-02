import type { NoteKind } from '../types/note'

const dateFormat = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** "5 nov 2026". Devuelve el texto original si la fecha no es válida. */
export function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d)
}

export const KIND_LABEL: Record<NoteKind, string> = {
  conversation: 'Conversación',
  memory: 'Memoria',
  project: 'Proyecto',
  document: 'Documento',
  note: 'Nota',
}

export const SOURCE_LABEL: Record<string, string> = {
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  manual: 'Manual',
  vault: 'Vault',
}

export const KIND_PLURAL: Record<NoteKind, string> = {
  conversation: 'conversaciones',
  memory: 'memorias',
  project: 'proyectos',
  document: 'documentos',
  note: 'notas',
}

/** "3 conversaciones", "1 memoria". */
export function countKind(kind: NoteKind, n: number): string {
  return `${n.toLocaleString('es-ES')} ${n === 1 ? KIND_LABEL[kind].toLowerCase() : KIND_PLURAL[kind]}`
}
