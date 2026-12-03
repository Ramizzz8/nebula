import { countKind, formatDate } from '../../lib/format'
import { withFrontmatter } from '../../lib/frontmatter'
import { duplicatedBasenames, wikiLinkTo } from '../../lib/wikilinks'
import type { Note, NoteKind } from '../../types/note'
import { GENERATED_FLAG, type VaultFile } from './serialize'

export const HOME_PATH = 'Nebula/index.md'

const KIND_ORDER: NoteKind[] = ['conversation', 'memory', 'project', 'document', 'note']

/**
 * Nota "Home" del vault: estadísticas y enlaces a lo principal. Es el centro
 * del grafo de Obsidian (y de la galaxia en la Fase 5). Se regenera en cada
 * guardado; lleva `nebula_generated: true` para no importarla como nota.
 */
export function buildHomeFile(notes: Note[], now = new Date()): VaultFile {
  const dup = duplicatedBasenames(notes)
  const link = (n: Note) => wikiLinkTo(n, dup, n.title)
  const linkCount = notes.reduce((sum, n) => sum + n.links.length, 0)
  const byKind = KIND_ORDER.map((k) => ({ k, n: notes.filter((x) => x.kind === k).length })).filter(
    (x) => x.n > 0,
  )
  const dates = notes.map((n) => n.created).toSorted()

  const backlinks = new Map<string, number>()
  for (const n of notes) for (const l of n.links) backlinks.set(l, (backlinks.get(l) ?? 0) + 1)
  const connected = notes
    .map((n) => ({ n, score: n.links.length + (backlinks.get(n.id) ?? 0) }))
    .filter((x) => x.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 10)

  const projects = notes
    .filter((n) => n.kind === 'project')
    .toSorted((a, b) => a.title.localeCompare(b.title))
  const memory = notes.find((n) => n.kind === 'memory' && n.path.endsWith('/Memoria de Claude.md'))
  const recent = notes
    .filter((n) => n.kind === 'conversation')
    .toSorted((a, b) => b.updated.localeCompare(a.updated))
    .slice(0, 20)

  const sections: string[] = [
    '# Nebula',
    '> Nota generada por Nebula. Se reescribe cada vez que guardas el vault: no la edites.',
    [
      '## En cifras',
      '',
      `- **${notes.length.toLocaleString('es-ES')}** notas y **${linkCount.toLocaleString('es-ES')}** enlaces`,
      `- ${byKind.map(({ k, n }) => countKind(k, n)).join(' · ')}`,
      dates.length ? `- Del ${formatDate(dates[0])} al ${formatDate(dates.at(-1)!)}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  ]
  if (projects.length)
    sections.push(`## Proyectos\n\n${projects.map((p) => `- ${link(p)}`).join('\n')}`)
  if (memory) sections.push(`## Memoria\n\n- ${link(memory)}`)
  if (recent.length) {
    sections.push(
      `## Conversaciones recientes\n\n${recent.map((n) => `- ${link(n)} · ${formatDate(n.updated)}`).join('\n')}`,
    )
  }
  if (connected.length) {
    sections.push(
      `## Más conectadas\n\n${connected.map(({ n, score }) => `- ${link(n)} (${score})`).join('\n')}`,
    )
  }

  return {
    path: HOME_PATH,
    text: withFrontmatter(
      { title: 'Nebula', [GENERATED_FLAG]: true, updated: now.toISOString().slice(0, 10) },
      `${sections.join('\n\n')}\n`,
    ),
  }
}
