import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { db } from '../../lib/db'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { claudeConversationsJson } from '../../test/fixtures/claude'
import { parseClaudeConversations } from '../import/claude/conversations'
import { buildVaultFiles, vaultToZip } from './exportVault'

describe('diálogo del vault', () => {
  beforeEach(async () => {
    useNotesStore.setState({ notes: {}, hydrated: false, selectedId: null, lastImport: null })
    useUiStore.setState({ sidePanelOpen: false, importOpen: false, vaultOpen: false })
    await useNotesStore
      .getState()
      .importNotes(parseClaudeConversations(claudeConversationsJson()).notes)
  })

  it('descarga el vault en ZIP', async () => {
    const createObjectURL = vi.fn<(obj: Blob) => string>(() => 'blob:vault')
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Vault' }))
    await user.click(screen.getByRole('button', { name: 'Descargar ZIP' }))
    expect(await screen.findByText(/ZIP descargado/)).toBeInTheDocument()
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })

  it('abre un vault en ZIP y no duplica las notas que ya existen', async () => {
    const notes = Object.values(useNotesStore.getState().notes)
    const blob = await vaultToZip(buildVaultFiles(notes))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Vault' }))
    await user.upload(
      screen.getByLabelText('ZIP del vault'),
      new File([await blob.arrayBuffer()], 'vault.zip'),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Abrir vault' })
    expect(await within(dialog).findByText(/Vault de Obsidian \(3 notas\)/)).toBeInTheDocument()
    expect(within(dialog).getAllByText('Sin cambios')).toHaveLength(3)
  })

  it('borra todos los datos tras confirmar', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Vault' }))
    await user.click(screen.getByRole('button', { name: 'Borrar todos mis datos' }))
    const dialog = screen.getByRole('dialog', { name: 'Borrar todos mis datos' })
    expect(dialog).toHaveTextContent('3 notas')
    await user.click(within(dialog).getByRole('button', { name: 'Sí, borrar todo' }))
    expect(await screen.findByText(/Se han borrado todos tus datos/)).toBeInTheDocument()
    await waitFor(async () => expect(await db.notes.count()).toBe(0))
    expect(useNotesStore.getState().notes).toEqual({})
  })
})
