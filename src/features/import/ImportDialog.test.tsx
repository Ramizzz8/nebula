import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import JSZip from 'jszip'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../App'
import { useNotesStore } from '../../stores/notesStore'
import { useUiStore } from '../../stores/uiStore'
import { claudeConversationsJson } from '../../test/fixtures/claude'

async function conversationsZip(): Promise<File> {
  const zip = new JSZip()
  zip.file('conversations.json', JSON.stringify(claudeConversationsJson()))
  return new File([await zip.generateAsync({ type: 'arraybuffer' })], 'conversations-000.zip')
}

describe('flujo de importación', () => {
  beforeEach(() => {
    useNotesStore.setState({ notes: {}, selectedId: null, lastImport: null })
    useUiStore.setState({ sidePanelOpen: false, importOpen: false })
  })

  it('importa un ZIP de Claude, lista las notas y abre una en el lector', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Importar conversaciones' }))
    const dialog = screen.getByRole('dialog', { name: 'Importar conversaciones' })
    await user.upload(
      within(dialog).getByLabelText('Ficheros de exportación'),
      await conversationsZip(),
    )

    expect(
      await within(dialog).findByText(/Conversaciones de Claude \(4 conversaciones\)/),
    ).toBeInTheDocument()
    expect(within(dialog).getByText('1 conversación vacía omitida.')).toBeInTheDocument()
    const list = within(dialog).getByRole('list', { name: 'Notas a importar' })
    expect(within(list).getAllByRole('checkbox')).toHaveLength(3)
    expect(within(list).getAllByText('Nueva')).toHaveLength(3)

    // Desmarcar una y filtrar no rompe la selección
    await user.click(within(list).getByRole('checkbox', { name: /Conversación antigua/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Importar 2 notas' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent(
      'Importación hecha: 2 nuevas, 0 actualizadas.',
    )
    await user.click(screen.getByRole('button', { name: /Configurar CORS en Flask/ }))
    const reader = screen.getByRole('article', { name: 'Configurar CORS en Flask' })
    expect(reader).toHaveTextContent('¿Cómo configuro CORS en Flask?')
  })

  it('al reimportar marca las notas sin cambios y no las selecciona', async () => {
    const user = userEvent.setup()
    render(<App />)
    const importOnce = async () => {
      await user.click(screen.getAllByRole('button', { name: /^Importar/ })[0])
      const dialog = screen.getByRole('dialog')
      await user.upload(
        within(dialog).getByLabelText('Ficheros de exportación'),
        await conversationsZip(),
      )
      await within(dialog).findByRole('list', { name: 'Notas a importar' })
      return dialog
    }
    let dialog = await importOnce()
    await user.click(within(dialog).getByRole('button', { name: 'Importar 3 notas' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    dialog = await importOnce()
    expect(within(dialog).getAllByText('Sin cambios')).toHaveLength(3)
    expect(within(dialog).getByRole('button', { name: 'Importar 0 notas' })).toBeDisabled()
  })
})
