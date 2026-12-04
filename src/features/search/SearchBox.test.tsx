import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../App'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { claudeConversationsJson } from '../../test/fixtures/claude'
import { parseClaudeConversations } from '../import/claude/conversations'

describe('buscador global', () => {
  beforeEach(async () => {
    useNotesStore.setState({ notes: {}, hydrated: false, selectedId: null, history: [] })
    useUiStore.setState({ sidePanelOpen: false, importOpen: false, vaultOpen: false })
    await useNotesStore
      .getState()
      .importNotes(parseClaudeConversations(claudeConversationsJson()).notes)
  })

  it('encuentra notas, resalta y abre la elegida con el teclado', async () => {
    const user = userEvent.setup()
    render(<App />)
    const box = await screen.findByRole('combobox', { name: 'Buscar en tu memoria' })
    await user.click(box)
    await user.type(box, 'flask')
    const list = await screen.findByRole('listbox', { name: 'Resultados' })
    const options = await within(list).findAllByRole('option')
    expect(options.length).toBeGreaterThan(0)
    expect(list.querySelector('mark')?.textContent?.toLowerCase()).toBe('flask')
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('region', { name: 'Enlaces entrantes' })).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('dice cuando no hay resultados', async () => {
    const user = userEvent.setup()
    render(<App />)
    const box = await screen.findByRole('combobox', { name: 'Buscar en tu memoria' })
    await user.click(box)
    await user.type(box, 'zzzzqqq')
    expect(await screen.findByText('Sin resultados.')).toBeInTheDocument()
  })
})
