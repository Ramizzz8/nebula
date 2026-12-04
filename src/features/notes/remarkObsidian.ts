import type { BlockContent, Link, Paragraph, PhrasingContent, Root, RootContent, Text } from 'mdast'

/**
 * Plugins de remark para la sintaxis de Obsidian que usa Nebula:
 *
 * - `[[destino|alias]]` y `![[destino]]` → enlace con href `#nota:<destino>`, que
 *   el lector convierte en un botón para navegar. Al trabajar sobre el árbol
 *   Markdown, los `[[...]]` dentro de código no se tocan (el código no es texto).
 * - Callouts `> [!tipo]- Título` → `<details>` plegable con su `<summary>`.
 */

export const WIKILINK_PREFIX = '#nota:'

const WIKILINK = /(!?)\[\[([^\]\n]+?)\]\]/g

function splitWikiLinks(node: Text): PhrasingContent[] | null {
  const value = node.value
  if (!value.includes('[[')) return null
  const out: PhrasingContent[] = []
  let last = 0
  for (const m of value.matchAll(WIKILINK)) {
    const [raw, , inner] = m
    const [rawTarget, alias] = inner.split('|', 2)
    const target = rawTarget.trim()
    if (!target) continue
    if (m.index > last) out.push({ type: 'text', value: value.slice(last, m.index) })
    const label = alias?.trim() || target.split(/[#^]/, 1)[0].split('/').at(-1) || target
    const link: Link = {
      type: 'link',
      url: WIKILINK_PREFIX + encodeURIComponent(target),
      children: [{ type: 'text', value: label }],
    }
    out.push(link)
    last = m.index + raw.length
  }
  if (out.length === 0) return null
  if (last < value.length) out.push({ type: 'text', value: value.slice(last) })
  return out
}

type Parent = { children: RootContent[] }

function walk(parent: Parent) {
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i]
    if (child.type === 'text') {
      const parts = splitWikiLinks(child)
      if (parts) {
        parent.children.splice(i, 1, ...(parts as RootContent[]))
        i += parts.length - 1
      }
    } else if (child.type !== 'link' && 'children' in child) {
      walk(child as Parent)
    }
  }
}

export function remarkWikiLinks() {
  return (tree: Root) => walk(tree)
}

const CALLOUT = /^\[!([\w-]+)\]([+-]?)[ \t]*([^\n]*)\n?/

function convertCallouts(parent: Parent) {
  for (const child of parent.children) {
    if ('children' in child) convertCallouts(child as Parent)
    if (child.type !== 'blockquote') continue
    const first = child.children[0]
    if (first?.type !== 'paragraph') continue
    const head = first.children[0]
    if (head?.type !== 'text') continue
    const m = CALLOUT.exec(head.value)
    if (!m) continue
    const [whole, kind, fold, title] = m
    head.value = head.value.slice(whole.length)
    if (!head.value) first.children.shift()
    if (first.children.length === 0) child.children.shift()
    const summary: Paragraph = {
      type: 'paragraph',
      data: { hName: 'summary' },
      children: [{ type: 'text', value: title || kind[0].toUpperCase() + kind.slice(1) }],
    }
    child.children.unshift(summary as BlockContent)
    // "-" = plegado; "+" o sin signo = abierto.
    child.data = { hName: 'details', hProperties: fold === '-' ? {} : { open: true } }
  }
}

export function remarkCallouts() {
  return (tree: Root) => convertCallouts(tree)
}
