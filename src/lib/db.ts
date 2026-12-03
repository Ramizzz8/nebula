import { Dexie, type EntityTable } from 'dexie'
import type { Note } from '../types/note'

/** Ajustes sueltos (p. ej. la carpeta del vault elegida). */
export type Setting = { key: string; value: unknown }

/**
 * Base de datos local (IndexedDB) con Dexie. Vive solo en el navegador del
 * usuario: es lo que hace que las notas sigan ahí al recargar sin que pasen
 * por ningún servidor.
 *
 * Índices: `id` es la clave; `path` y `updated` se indexan para búsquedas
 * por ruta y orden por fecha en fases posteriores.
 */
class NebulaDb extends Dexie {
  notes!: EntityTable<Note, 'id'>
  settings!: EntityTable<Setting, 'key'>

  constructor() {
    super('nebula')
    this.version(1).stores({
      notes: 'id, path, updated',
      settings: 'key',
    })
  }
}

export const db = new NebulaDb()

export async function loadAllNotes(): Promise<Note[]> {
  return db.notes.toArray()
}

export async function saveNotes(notes: Note[]): Promise<void> {
  if (notes.length) await db.notes.bulkPut(notes)
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await db.settings.get(key))?.value as T | undefined
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value })
}

/** Borra TODO lo guardado por Nebula en este navegador (notas y ajustes). */
export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', db.notes, db.settings, async () => {
    await db.notes.clear()
    await db.settings.clear()
  })
}

/**
 * Pide al navegador que no borre estos datos por falta de espacio. Si el
 * navegador dice que no, se sigue funcionando igual (solo es una petición).
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
