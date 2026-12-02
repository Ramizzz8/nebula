import { parse, stringify } from 'yaml'

/**
 * Frontmatter YAML compatible con Obsidian (propiedades).
 * Se usa `yaml` en lugar de `gray-matter`: gray-matter lleva años sin
 * mantenimiento, depende de js-yaml 3 y de `Buffer` de Node, que no existe
 * en el navegador.
 */
export type FrontmatterData = Record<string, unknown>

export function withFrontmatter(data: FrontmatterData, body: string): string {
  const clean = Object.fromEntries(
    Object.entries(data).filter(
      ([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0),
    ),
  )
  if (Object.keys(clean).length === 0) return body
  const yaml = stringify(clean, { lineWidth: 0 }).trimEnd()
  return `---\n${yaml}\n---\n\n${body}`
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

export function splitFrontmatter(markdown: string): { data: FrontmatterData; body: string } {
  const match = FRONTMATTER.exec(markdown)
  if (!match) return { data: {}, body: markdown }
  let data: FrontmatterData = {}
  try {
    const parsed: unknown = parse(match[1])
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as FrontmatterData
    }
  } catch {
    // YAML roto: se trata como si no hubiera frontmatter, pero sin perder el texto.
    return { data: {}, body: markdown }
  }
  return { data, body: markdown.slice(match[0].length).replace(/^\r?\n/, '') }
}
