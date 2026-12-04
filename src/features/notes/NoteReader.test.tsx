import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNotesStore } from '../../stores/notesStore'
import type { Note } from '../../types/note'
import { NoteReader } from './NoteReader'

const note = (id: string, path: string, content: string): Note => ({
  id,
  title: path.split('/').at(-1)!.replace(/\.md$/, ''),
  path,
  group: 'Vault',
  source: 'vault',
  kind: 'note',
  created: '2026-01-01T00:00:00Z',
  updated: '2026-01-01T00:00:00Z',
  tags: [],
  links: [],
  content,
})

function Reader() {
  const current = useNotesStore((s) => (s.selectedId ? s.notes[s.selectedId] : undefined))
  return current ? <NoteReader note={current} /> : null
}

describe('lector de notas', () => {
  beforeEach(async () => {
    useNotesStore.setState({ notes: {}, selectedId: null, history: [] })
    await useNotesStore
      .getState()
      .importNotes([
        note(
          'a',
          'Ideas/Alfa.md',
          [
            '# Título',
            'Ver [[Beta]] y [[Ideas/Gamma|la gamma]] y [[Inexistente]].',
            '`[[Beta]] en código`',
            '<script>alert(1)</script><img src=x onerror="alert(1)">',
            '[malo](javascript:alert(1)) y [web](https://example.com)',
            '![rastreo](https://tracker.example/p.png)',
            '> [!summary]- Resumen plegado',
            '> dentro del callout',
          ].join('\n\n'),
        ),
        note('b', 'Beta.md', 'Nota beta que enlaza a [[Alfa]].'),
        note('c', 'Ideas/Gamma.md', 'Gamma sin enlaces.'),
      ])
    useNotesStore.getState().selectNote('a')
  })

  it('renderiza el Markdown saneado', () => {
    const { container } = render(<Reader />)
    expect(screen.getByRole('heading', { name: 'Título' })).toBeInTheDocument()
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[onerror]')).toBeNull()
    expect(screen.getByText('malo').closest('a')?.getAttribute('href') ?? '').not.toMatch(
      /javascript/i,
    )
    const web = screen.getByRole('link', { name: 'web' })
    expect(web).toHaveAttribute('target', '_blank')
    expect(web.getAttribute('rel')).toContain('noopener')
    // La imagen remota no se carga: se muestra como enlace.
    expect(screen.getByRole('link', { name: /rastreo/ })).toHaveAttribute(
      'href',
      'https://tracker.example/p.png',
    )
    // El callout es un <details> plegado.
    const summary = screen.getByText('Resumen plegado')
    expect(summary.tagName).toBe('SUMMARY')
    expect(summary.parentElement).not.toHaveAttribute('open')
    // Los [[...]] dentro de código se quedan como texto.
    expect(screen.getByText('[[Beta]] en código').tagName).toBe('CODE')
  })

  it('navega por [[enlaces]], vuelve atrás y muestra backlinks', async () => {
    const user = userEvent.setup()
    const { container } = render(<Reader />)
    const body = container.querySelector<HTMLElement>('.markdown')!
    expect(within(body).getByText('Inexistente').tagName).toBe('SPAN')
    expect(within(body).getByRole('button', { name: 'la gamma' })).toBeInTheDocument()
    // Beta enlaza a Alfa: aparece en "Enlazada desde".
    const incoming = screen.getByRole('region', { name: 'Enlaces entrantes' })
    expect(within(incoming).getByRole('button', { name: 'Beta' })).toBeInTheDocument()

    await user.click(within(body).getByRole('button', { name: 'Beta' }))
    expect(screen.getByRole('article', { name: 'Beta' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Volver a «Alfa»/ }))
    expect(screen.getByRole('article', { name: 'Alfa' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'la gamma' }))
    expect(screen.getByRole('article', { name: 'Gamma' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Volver a «Alfa»/ })).toBeInTheDocument()
  })
})
