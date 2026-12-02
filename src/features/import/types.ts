import type { Note } from '../../types/note'

/** Resultado de leer una fuente: notas candidatas + avisos legibles para el usuario. */
export type ParseResult = {
  notes: Note[]
  warnings: string[]
}

/** Detalle que solo se usa en la vista previa (no se guarda en la nota). */
export type PreviewInfo = {
  /** Texto corto para la lista, p. ej. "24 mensajes". */
  detail: string
}
