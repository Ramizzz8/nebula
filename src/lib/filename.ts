/**
 * Nombres de fichero válidos a la vez en Windows, macOS, Linux y Obsidian.
 * Obsidian además no admite en enlaces los caracteres # ^ [ ] |, así que se
 * quitan también: un nombre que no se puede enlazar con [[...]] no nos sirve.
 */
// oxlint-disable-next-line no-control-regex -- los caracteres de control están prohibidos en nombres de fichero
const FORBIDDEN = /[\\/:*?"<>|#^[\]\u0000-\u001f]/g
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i
const MAX_LENGTH = 80

export function sanitizeFileName(raw: string, fallback = 'Sin título'): string {
  let name = raw
    .replace(FORBIDDEN, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Windows no admite nombres que acaben en punto o espacio.
    .replace(/[. ]+$/, '')
  if (name.length > MAX_LENGTH) {
    name =
      name
        .slice(0, MAX_LENGTH)
        .replace(/\s+\S*$/, '')
        .trim() || name.slice(0, MAX_LENGTH)
  }
  if (!name || WINDOWS_RESERVED.test(name)) return fallback
  return name
}

/** "2026-11-05T10:32:00.123+00:00" → "2026-11-05" (fecha local de la marca). */
export function isoDate(iso: string): string {
  return iso.slice(0, 10)
}

/**
 * Devuelve una ruta que no esté en `taken`, añadiendo " (2)", " (3)"… antes
 * de la extensión. Compara sin mayúsculas porque Windows y macOS no las
 * distinguen.
 */
export function uniquePath(path: string, taken: ReadonlySet<string>): string {
  const lower = new Set([...taken].map((p) => p.toLowerCase()))
  if (!lower.has(path.toLowerCase())) return path
  const dot = path.lastIndexOf('.')
  const base = dot > path.lastIndexOf('/') ? path.slice(0, dot) : path
  const ext = dot > path.lastIndexOf('/') ? path.slice(dot) : ''
  for (let i = 2; ; i++) {
    const candidate = `${base} (${i})${ext}`
    if (!lower.has(candidate.toLowerCase())) return candidate
  }
}

/** Nombre del fichero sin carpeta ni extensión: lo que Obsidian usa en [[...]]. */
export function basenameWithoutExt(path: string): string {
  const file = path.slice(path.lastIndexOf('/') + 1)
  return file.replace(/\.md$/i, '')
}
