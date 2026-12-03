import JSZip from 'jszip'
import { plural } from '../../lib/plural'
import type { Note } from '../../types/note'
import type { ReadExportResult } from '../import/readExport'
import { fileToNote, isIgnoredVaultPath } from './serialize'

type RawFile = { path: string; text: string; lastModified?: number }

/** Si todos los ficheros cuelgan de una misma carpeta (típico de un ZIP), se quita. */
function stripCommonRoot(files: RawFile[]): RawFile[] {
  const first = files[0]?.path.split('/')[0]
  if (!first || !files.every((f) => f.path.includes('/') && f.path.split('/')[0] === first)) {
    return files
  }
  return files.map((f) => ({ ...f, path: f.path.slice(first.length + 1) }))
}

function toResult(label: string, raw: RawFile[], skipped: number): ReadExportResult {
  const notes: Note[] = []
  for (const f of stripCommonRoot(raw)) {
    const note = fileToNote(f.path, f.text, f.lastModified)
    if (note) notes.push(note)
  }
  const warnings = skipped
    ? [
        `${plural(skipped, 'fichero que no es Markdown se ha ignorado', 'ficheros que no son Markdown se han ignorado')} (imágenes, PDF…): se quedan en el vault pero Nebula no los usa.`,
      ]
    : []
  return {
    notes,
    warnings,
    files: [
      {
        fileName: label,
        label: `Vault de Obsidian (${plural(notes.length, 'nota', 'notas')})`,
        recognized: notes.length > 0,
      },
    ],
  }
}

const isMarkdown = (path: string) => /\.md$/i.test(path)

/** Carpeta elegida con showDirectoryPicker (Chrome, Edge). */
export async function readVaultFromDirectory(
  root: FileSystemDirectoryHandle,
): Promise<ReadExportResult> {
  const raw: RawFile[] = []
  let skipped = 0
  const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
    for await (const handle of dir.values()) {
      const path = prefix + handle.name
      if (isIgnoredVaultPath(path)) continue
      if (handle.kind === 'directory') {
        await walk(handle as FileSystemDirectoryHandle, `${path}/`)
      } else if (isMarkdown(path)) {
        const file = await (handle as FileSystemFileHandle).getFile()
        raw.push({ path, text: await file.text(), lastModified: file.lastModified })
      } else {
        skipped++
      }
    }
  }
  await walk(root, '')
  return toResult(root.name, raw, skipped)
}

/** Carpeta elegida con <input webkitdirectory> (Firefox, Safari): solo lectura. */
export async function readVaultFromFileList(files: File[]): Promise<ReadExportResult> {
  const raw: RawFile[] = []
  let skipped = 0
  for (const file of files) {
    const path = (file.webkitRelativePath || file.name).replaceAll('\\', '/')
    if (isIgnoredVaultPath(path)) continue
    if (!isMarkdown(path)) {
      skipped++
      continue
    }
    raw.push({ path, text: await file.text(), lastModified: file.lastModified })
  }
  const folder = files[0]?.webkitRelativePath.split('/')[0] || 'Carpeta'
  return toResult(folder, raw, skipped)
}

/** Vault comprimido en ZIP. */
export async function readVaultFromZip(file: File): Promise<ReadExportResult> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    return {
      notes: [],
      warnings: [],
      files: [{ fileName: file.name, label: 'No es un ZIP válido', recognized: false }],
    }
  }
  const raw: RawFile[] = []
  let skipped = 0
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || isIgnoredVaultPath(entry.name)) continue
    if (!isMarkdown(entry.name)) {
      skipped++
      continue
    }
    raw.push({
      path: entry.name,
      text: await entry.async('string'),
      lastModified: entry.date.getTime(),
    })
  }
  return toResult(file.name, raw, skipped)
}
