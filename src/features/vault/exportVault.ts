import JSZip from 'jszip'
import type { Note } from '../../types/note'
import { buildHomeFile, HOME_PATH } from './home'
import { GENERATED_FLAG, noteToFile, type VaultFile } from './serialize'

/** Todos los ficheros del vault: una nota por fichero más la Home. */
export function buildVaultFiles(notes: Note[]): VaultFile[] {
  return [...notes.map(noteToFile), buildHomeFile(notes)]
}

/** ZIP con una carpeta raíz, para que al descomprimir quede un vault listo para Obsidian. */
export async function vaultToZip(files: VaultFile[], rootFolder = 'Nebula vault'): Promise<Blob> {
  const zip = new JSZip()
  for (const f of files) zip.file(`${rootFolder}/${f.path}`, f.text)
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/* ------------------------- Escribir en una carpeta local ------------------------- */

export type WriteReport = {
  written: number
  unchanged: number
  /** Ficheros que ya existían con otro contenido y NO se han tocado. */
  conflicts: string[]
}

async function dirFor(root: FileSystemDirectoryHandle, path: string) {
  let dir = root
  const parts = path.split('/')
  parts.pop()
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true })
  return dir
}

async function readIfExists(dir: FileSystemDirectoryHandle, name: string): Promise<string | null> {
  try {
    return await (await (await dir.getFileHandle(name)).getFile()).text()
  } catch {
    return null
  }
}

/**
 * Escribe el vault en una carpeta del disco (File System Access API).
 * Es conservador para no perder nada:
 * - nunca borra ficheros (si el usuario tiene otras notas o adjuntos, siguen ahí);
 * - si un fichero ya existe con contenido distinto (p. ej. editado en
 *   Obsidian), no lo sobrescribe salvo que se pida con `overwrite`;
 * - la Home generada por Nebula siempre se reescribe.
 */
export async function writeVaultToDirectory(
  root: FileSystemDirectoryHandle,
  files: VaultFile[],
  overwrite: ReadonlySet<string> = new Set(),
): Promise<WriteReport> {
  const report: WriteReport = { written: 0, unchanged: 0, conflicts: [] }
  for (const f of files) {
    const dir = await dirFor(root, f.path)
    const name = f.path.split('/').at(-1)!
    const current = await readIfExists(dir, name)
    if (current === f.text) {
      report.unchanged++
      continue
    }
    const isGenerated =
      f.path === HOME_PATH && (current === null || current.includes(`${GENERATED_FLAG}: true`))
    if (current !== null && !isGenerated && !overwrite.has(f.path)) {
      report.conflicts.push(f.path)
      continue
    }
    const writable = await (await dir.getFileHandle(name, { create: true })).createWritable()
    await writable.write(f.text)
    await writable.close()
    report.written++
  }
  return report
}
